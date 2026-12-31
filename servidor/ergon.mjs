// Llegeix un resum d'Ergon (la base de dades local, només lectura) i l'envia al hub.
//   npm run ergon             envia el que hagi canviat
//   npm run ergon -- connecta demana la clau del hub, ho envia tot i ofereix fer-ho sol cada hora
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = fileURLToPath(new URL('.', import.meta.url));
const fitxer = join(aqui, 'privado', 'ergon.json');
const cfg = existsSync(fitxer) ? JSON.parse(readFileSync(fitxer, 'utf8')) : {};
const desa = () => { mkdirSync(join(aqui, 'privado'), { recursive: true }); writeFileSync(fitxer, JSON.stringify(cfg, null, 2)); };
const ERGON = process.env.ERGON_RUTA ?? cfg.ruta ?? join(homedir(), 'Downloads', 'ProyectoErgon');
const HUB = process.env.HUB_SERVIDOR ?? readFileSync(join(aqui, '../docs/index.html'), 'utf8').match(/name="servidor" content="([^"]+)"/)[1];

export async function resum(ruta = ERGON) {
  const db = new DatabaseSync(join(ruta, 'prisma', 'dev.db'), { readOnly: true });
  try {
    const tot = (sql, ...a) => db.prepare(sql).all(...a);
    // El compte real, no el de demostració.
    const jo = tot(`SELECT id FROM User WHERE email NOT LIKE 'demo@%'
      ORDER BY (SELECT count(*) FROM BodyMetric b WHERE b.userId = User.id) DESC LIMIT 1`)[0]?.id;
    if (!jo) throw new Error('No trobo el teu compte a Ergon.');

    const dies = new Map();
    const posa = (data, clau, valor) => {
      const d = data.slice(0, 10);
      if (!dies.has(d)) dies.set(d, { data: d });
      dies.get(d)[clau] ??= valor;
    };
    for (const m of tot(`SELECT c.date, m.key, m.value FROM CheckupMeasurement m JOIN NutritionCheckup c ON c.id = m.checkupId
      WHERE c.userId = ? AND m.key IN ('weight','bodyFat','muscleMass','waist')`, jo)) posa(m.date, m.key, m.value);
    for (const m of tot("SELECT measuredAt, type, value FROM BodyMetric WHERE userId = ? AND type IN ('weight','bodyFat','muscleMass','waist') ORDER BY createdAt DESC", jo)) posa(m.measuredAt, m.type, m.value);

    // La força i el rang es calculen amb el mateix codi d'Ergon, perquè sempre diguin el mateix.
    const { buildHistories, computeRank, lastTwoDays, recordEvents } = await import(pathToFileURL(join(ruta, 'src/lib/gym/analytics.ts')));
    const sessions = tot('SELECT id, date, weekStart, title FROM WorkoutSession WHERE userId = ? ORDER BY date', jo).map((s) => {
      const series = tot('SELECT exerciseId, load, reps, rir FROM SetLog WHERE workoutSessionId = ? ORDER BY setNumber', s.id), vist = new Set();
      return { id: s.id, title: s.title, date: new Date(s.date), weekStart: new Date(s.weekStart ?? s.date),
        exercises: tot(`SELECT w.exerciseId, e.name, w.rirText FROM WorkoutExercise w JOIN Exercise e ON e.id = w.exerciseId
          WHERE w.workoutSessionId = ? ORDER BY w."order"`, s.id).map((e) => {
          const primer = !vist.has(e.exerciseId); vist.add(e.exerciseId);
          return { ...e, sets: primer ? series.filter((x) => x.exerciseId === e.exerciseId) : [] };
        }) };
    });
    let forca = null;
    if (sessions.length) {
      const h = buildHistories(sessions), records = recordEvents(h), rang = computeRank(sessions, h, records);
      const progres = h.map((x) => [x.name, lastTwoDays(x.points.filter((p) => p.e1rm !== null))]).filter(([, p]) => p)
        .map(([nom, [a, b]]) => ({ nom, abans: a.e1rm, ara: b.e1rm, des: a.date.slice(0, 10), data: b.date.slice(0, 10), record: b.isE1rmRecord }))
        .sort((a, b) => (b.ara / b.abans) - (a.ara / a.abans)).slice(0, 8);
      forca = { rang: rang.rank, punts: rang.points, max: rang.max, parts: rang.parts.map((p) => [p.points, p.max]), progres,
        dies: new Set(sessions.map((s) => s.date.toISOString().slice(0, 10))).size, ultima: sessions.at(-1).date.toISOString().slice(0, 10) };
    }
    const fotos = tot('SELECT filePath, takenAt, dateApproximate FROM ProgressPhoto WHERE userId = ? ORDER BY takenAt, createdAt', jo)
      .map((f) => ({ id: createHash('sha256').update(f.filePath).digest('hex').slice(0, 32), data: f.takenAt.slice(0, 10), aprox: Boolean(f.dateApproximate), cami: f.filePath }));
    return { mesures: [...dies.values()].sort((a, b) => a.data.localeCompare(b.data)), forca, fotos };
  } finally { db.close(); }
}

async function envia(clau, tot) {
  const r = await resum(), arrel = resolve(ERGON, 'uploads');
  const cos = JSON.stringify({ ...r, fotos: r.fotos.map(({ cami, ...f }) => f) });
  const empremta = createHash('sha256').update(cos).digest('hex');
  if (!tot && cfg.empremta === empremta) return 'Sense canvis.';
  const crida = async (metode, ruta, body, tipus) => {
    const x = await fetch(HUB + ruta, { method: metode, headers: { Authorization: `Bearer ${clau}`, 'Content-Type': tipus }, body, signal: AbortSignal.timeout(60000) });
    if (x.status === 401) throw new Error('El hub no reconeix la clau. Crea’n una de nova a Inici → Connecta Ergon.');
    if (!x.ok) throw new Error(`El hub ha respost ${x.status}.`);
    return x.json();
  };
  const { falten } = await crida('POST', '/ergon/script', cos, 'application/json');
  let pujades = 0;
  for (const f of r.fotos.filter((x) => falten.includes(x.id))) {
    const cami = resolve(arrel, `${f.cami}.jpg`);
    if (!cami.startsWith(arrel + sep) || !existsSync(cami)) { console.log(`Falta la foto del ${f.data}.`); continue; }
    const dades = readFileSync(cami);
    if (dades.length > 1_000_000) { console.log(`La foto del ${f.data} és massa gran i no s’ha enviat.`); continue; }
    await crida('PUT', `/ergon/script/foto/${f.id}`, dades, 'image/jpeg'); pujades++;
  }
  cfg.empremta = empremta; cfg.clau = clau; desa();
  return `Enviat: ${r.mesures.length} revisions, ${r.forca?.dies ?? 0} dies de gimnàs i ${pujades} fotos noves.`;
}

// Tasca de Windows, sense finestra: cada hora mira si Ergon ha canviat.
function programa() {
  const cita = (t) => `'${t.replaceAll("'", "''")}'`;
  const args = `--headless "${process.execPath}" --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON "${fileURLToPath(import.meta.url)}"`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', `
    $ErrorActionPreference = 'Stop'
    $a = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ${cita(args)}
    $t = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(5) -RepetitionInterval (New-TimeSpan -Hours 1)
    $s = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
    Register-ScheduledTask -TaskName 'Hub - Ergon' -Action $a -Trigger $t -Settings $s -Force | Out-Null`], { stdio: 'inherit' });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv[2] === 'connecta') {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const clau = (process.env.ERGON_CLAU ?? await rl.question('Enganxa la clau que t’ha donat el hub: ')).trim();
      if (!/^[0-9a-f]{64}$/.test(clau)) throw new Error('Això no és una clau del hub. Copia-la sencera.');
      console.log('Enviant…'); console.log(await envia(clau, true));
      if (!process.env.ERGON_CLAU && /^(s|y|$)/i.test((await rl.question('Vols que s’actualitzi sol cada hora, amb el PC encès? (S/n) ')).trim())) {
        programa(); console.log('Fet. Per treure-ho: Programador de tasques de Windows → «Hub - Ergon».');
      }
      rl.close();
    } else if (cfg.clau) console.log(await envia(cfg.clau, false));
    else throw new Error('Encara no està connectat. Executa: npm run ergon -- connecta');
  } catch (e) { console.error(e.message); process.exit(1); }
}

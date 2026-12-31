// Genera la versió web de Wild Phone i la deixa a docs/wildphone, a punt per publicar.
//   npm run wildphone                    fa la build i la copia
//   npm run wildphone -- --copia <dir>   només copia una build ja feta
// Surt de la còpia "Wild Phone Web" (el mateix repositori, sense la clau); abans, posa-la al dia amb main:
//   git -C "../../Wild Phone Web" checkout --detach main
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const joc = fileURLToPath(new URL('../../Wild Phone Web', import.meta.url));
const desti = fileURLToPath(new URL('../docs/wildphone', import.meta.url));
const i = process.argv.indexOf('--copia');
let origen = i > 0 ? process.argv[i + 1] : null;

if (!origen) {
  origen = join(mkdtempSync(join(tmpdir(), 'wp-')), 'wildphone'); // el nom de la carpeta és el dels fitxers
  const unity = readFileSync(join(joc, 'ProjectSettings/ProjectVersion.txt'), 'utf8').match(/m_EditorVersion: (\S+)/)[1];
  console.log('Generant la versió web. Pot trigar uns minuts…');
  const r = spawnSync(`C:/Program Files/Unity/Hub/Editor/${unity}/Editor/Unity.exe`, ['-batchmode', '-quit', '-nographics',
    '-projectPath', joc, '-buildTarget', 'WebGL', '-executeMethod', 'WildPhone.EditorTools.WebBuild.Run',
    '-webOutput', origen, '-logFile', join(origen, '../unity.log')]);
  if (r.status !== 0) { console.error(`Unity ha fallat. Mira ${join(origen, '../unity.log')}`); process.exit(1); }
}
if (existsSync(join(origen, 'StreamingAssets/wildphone.key'))) { console.error('La build porta la clau a dins: no la copio.'); process.exit(1); }

const fitxers = ['loader.js', 'framework.js.unityweb', 'data.unityweb', 'wasm.unityweb'].map((f) => `wildphone.${f}`);
const versio = createHash('sha256');
for (const f of fitxers) versio.update(readFileSync(join(origen, 'Build', f)));
rmSync(join(desti, 'Build'), { recursive: true, force: true });
for (const f of fitxers) cpSync(join(origen, 'Build', f), join(desti, 'Build', f));
const js = join(desti, 'joc.js'), v = versio.digest('hex').slice(0, 10);
writeFileSync(js, readFileSync(js, 'utf8').replace(/VERSIO = '[^']*'/, `VERSIO = '${v}'`));
const pagina = join(desti, 'index.html');
writeFileSync(pagina, readFileSync(pagina, 'utf8').replace(/joc\.js\?v=[^"]*/, `joc.js?v=${v}`));
console.log(`Versió ${v} copiada a docs/wildphone.`);

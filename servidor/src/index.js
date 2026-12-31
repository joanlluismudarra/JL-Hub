import { DurableObject } from 'cloudflare:workers';
import { verificar } from './totp.js';
import { llegir } from './full.js';
import { netejaCalendari } from './calendari-net.js';
import { netejaIdea } from './idea.js';
import { netejaErgon } from './ergon-net.js';
import { ErrorTodoist, ID, activitat, arxiu, camps, client, estat, fetesDe } from './todoist.js';

const SESION = 12 * 3600e3;
const MAX_FALLOS = 5;
const BLOQUEO = 15 * 60e3;
const MAX_FULL = 1_000_000;
const MAX_FOTO = 1_000_000;
const MAX_VISIO = 1_900_000; // hi ha de cabre en una fila
const MAX_IDEES = 5000;
const MAX_CALENDARI = 1_500_000; // hi ha de cabre en una fila
const COLORES = ['coral', 'sol', 'espuma', 'arena'];

const hash = async (t) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const iguales = async (a, b) => crypto.subtle.timingSafeEqual(await hash(a), await hash(b));

// Todo lo privado vive aquí. Un solo objeto, así que los intentos no se pisan.
export class Caja extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS sesiones (id TEXT PRIMARY KEY, caduca INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS proyectos (
          id TEXT PRIMARY KEY, nombre TEXT NOT NULL, detalle TEXT NOT NULL,
          enlace TEXT NOT NULL, color TEXT NOT NULL, creado INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS plan (
          id TEXT PRIMARY KEY, texto TEXT NOT NULL DEFAULT '', hecho INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS fotos (
          id TEXT PRIMARY KEY, version TEXT NOT NULL, datos BLOB NOT NULL);
        CREATE TABLE IF NOT EXISTS quotes (id TEXT PRIMARY KEY, nom TEXT NOT NULL, nota TEXT NOT NULL, import REAL NOT NULL, cada TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS llistes (id TEXT PRIMARY KEY, llista TEXT NOT NULL, text TEXT NOT NULL, fet INTEGER NOT NULL, ordre INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS extres (
          id TEXT PRIMARY KEY, mes TEXT NOT NULL, concepte TEXT NOT NULL,
          import REAL NOT NULL, recurrent INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE IF NOT EXISTS fetes (
          id TEXT PRIMARY KEY, quan TEXT NOT NULL, text TEXT NOT NULL, projecte TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS idees (id TEXT PRIMARY KEY, titol TEXT NOT NULL, text TEXT NOT NULL, color TEXT NOT NULL,
          fixada INTEGER NOT NULL, arxivada INTEGER NOT NULL, creada INTEGER NOT NULL, canviada INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS visio (id TEXT PRIMARY KEY, dades BLOB NOT NULL);
        CREATE TABLE IF NOT EXISTS ergon_fotos (id TEXT PRIMARY KEY, dades BLOB NOT NULL);`);
      if (!this.leer('nombre') && env.SEMILLA) {
        const s = JSON.parse(env.SEMILLA);
        (s.proyectos ?? []).forEach((p, i) => this.guardar(crypto.randomUUID(), p, i));
        this.poner('nombre', s.nombre);
      }
    });
  }

  leer(clave) {
    return this.sql.exec('SELECT valor FROM ajustes WHERE clave = ?', clave).toArray()[0]?.valor;
  }
  poner(clave, valor) {
    this.sql.exec('INSERT OR REPLACE INTO ajustes VALUES (?, ?)', clave, String(valor));
  }

  async entrar(intento) {
    // Sin esperas intermedias de red, pero sí de cifrado: se serializa a propósito
    // para que muchos intentos a la vez no esquiven el contador.
    return this.ctx.blockConcurrencyWhile(async () => {
      const ahora = Date.now();
      const hasta = Number(this.leer('bloqueo') ?? 0);
      if (hasta > ahora) return { bloqueado: Math.ceil((hasta - ahora) / 1000) };

      const paso = await verificar(this.env.TOTP_SECRETO, intento, Number(this.leer('paso') ?? 0));
      if (paso === null) {
        const fallos = Number(this.leer('fallos') ?? 0) + 1;
        if (fallos >= MAX_FALLOS) {
          this.poner('fallos', 0);
          this.poner('bloqueo', ahora + BLOQUEO);
          return { bloqueado: BLOQUEO / 1000 };
        }
        this.poner('fallos', fallos);
        return { quedan: MAX_FALLOS - fallos };
      }
      this.poner('paso', paso);
      this.poner('fallos', 0);
      const sesion = hex(crypto.getRandomValues(new Uint8Array(32)));
      this.sql.exec('DELETE FROM sesiones WHERE caduca < ?', ahora);
      this.sql.exec('INSERT INTO sesiones VALUES (?, ?)', hex(await hash(sesion)), ahora + SESION);
      return { sesion };
    });
  }

  async valida(sesion) {
    return this.sql.exec('SELECT 1 FROM sesiones WHERE id = ? AND caduca > ?',
      hex(await hash(sesion)), Date.now()).toArray().length > 0;
  }
  async salir(sesion) {
    this.sql.exec('DELETE FROM sesiones WHERE id = ?', hex(await hash(sesion)));
  }

  hub() {
    return {
      nombre: this.leer('nombre') ?? '',
      proyectos: this.sql.exec(
        'SELECT id, nombre, detalle, enlace, color FROM proyectos ORDER BY creado').toArray(),
    };
  }
  guardar(id, p, creado = Date.now()) {
    this.sql.exec(`INSERT INTO proyectos VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, detalle = excluded.detalle,
      enlace = excluded.enlace, color = excluded.color`,
      id, p.nombre, p.detalle, p.enlace, p.color, creado);
  }
  borrar(id) {
    this.sql.exec('DELETE FROM proyectos WHERE id = ?', id);
  }

  // Economia: només es desa el que cal del full (comptes i saldos).
  economia() {
    return {
      ...JSON.parse(this.leer('economia') ?? '{"comptes":[],"mesos":[]}'),
      extres: this.sql.exec('SELECT id, mes, concepte, import, recurrent FROM extres ORDER BY mes, concepte').toArray(),
      rebut: Number(this.leer('economia_rebut') ?? 0), url: this.leer('economia_url') ?? '',
      connectat: this.leer('economia_script') === '1',
      quotes: this.sql.exec('SELECT id, nom, nota, import, cada FROM quotes ORDER BY nom').toArray(),
      pis: Number(this.leer('economia_pis') ?? 0),
      hipoteca: JSON.parse(this.leer('economia_hipoteca') ?? 'null'),
    };
  }
  rebreFull(dades, url, script) {
    this.poner('economia', JSON.stringify(dades));
    this.poner('economia_rebut', Date.now());
    if (url) this.poner('economia_url', url);
    if (script) this.poner('economia_script', '1');
  }
  // Claus que només permeten enviar dades: una per al full i una per a Ergon.
  async novaClau(qui) {
    const clau = hex(crypto.getRandomValues(new Uint8Array(32)));
    this.poner(`${qui}_clau`, hex(await hash(clau)));
    this.poner(`${qui}_script`, '0');
    return clau;
  }
  async clauValida(qui, clau) {
    const bona = this.leer(`${qui}_clau`);
    return Boolean(bona) && iguales(hex(await hash(clau)), bona);
  }
  desarExtra(id, e) {
    this.sql.exec('INSERT OR REPLACE INTO extres VALUES (?, ?, ?, ?, ?)', id, e.mes, e.concepte, e.import, e.recurrent ? 1 : 0);
  }
  // Valor del pis: s'ensenya a part, no se suma al total.
  posaPis(valor) { this.poner('economia_pis', valor); }
  posaHipoteca(h) { this.poner('economia_hipoteca', JSON.stringify(h)); }
  desarQuota(id, q) { this.sql.exec('INSERT OR REPLACE INTO quotes VALUES (?, ?, ?, ?, ?)', id, q.nom, q.nota, q.import, q.cada); }
  treureQuota(id) { this.sql.exec('DELETE FROM quotes WHERE id = ?', id); }
  treureExtra(id) { this.sql.exec('DELETE FROM extres WHERE id = ?', id); }

  // Propòsits i prioritats: un element nou va al final, i l'ordre es desa a part.
  llistes() {
    const tot = this.sql.exec('SELECT id, llista, text, fet FROM llistes ORDER BY ordre, id').toArray();
    const una = (nom) => tot.filter((x) => x.llista === nom).map(({ id, text, fet }) => ({ id, text, fet: fet === 1 }));
    return { prioritats: una('prioritats'), proposits: una('proposits') };
  }
  desaElement(nom, id, x) {
    if (this.sql.exec('SELECT 1 FROM llistes WHERE id = ?', id).toArray().length) {
      this.sql.exec('UPDATE llistes SET text = ?, fet = ? WHERE id = ? AND llista = ?', x.text, x.fet ? 1 : 0, id, nom);
      return true;
    }
    const { n, dalt } = this.sql.exec('SELECT count(*) AS n, coalesce(max(ordre), -1) AS dalt FROM llistes WHERE llista = ?', nom).one();
    if (n >= 100) return false;
    this.sql.exec('INSERT INTO llistes VALUES (?, ?, ?, ?, ?)', id, nom, x.text, x.fet ? 1 : 0, dalt + 1);
    return true;
  }
  ordena(nom, ids) {
    this.ctx.storage.transactionSync(() => ids.forEach((id, i) => this.sql.exec('UPDATE llistes SET ordre = ? WHERE id = ? AND llista = ?', i, id, nom)));
  }
  treuElement(nom, id) { this.sql.exec('DELETE FROM llistes WHERE id = ? AND llista = ?', id, nom); }

  ergon() {
    const tenim = new Set(this.sql.exec('SELECT id FROM ergon_fotos').toArray().map((f) => f.id));
    const d = JSON.parse(this.leer('ergon') ?? 'null');
    return { connectat: Boolean(d), rebut: Number(this.leer('ergon_rebut') ?? 0), ...d, fotos: (d?.fotos ?? []).filter((f) => tenim.has(f.id)) };
  }
  // Desa el resum, treu les fotos que ja no hi són i diu quines falten.
  rebreErgon(d) {
    this.poner('ergon', JSON.stringify(d)); this.poner('ergon_rebut', Date.now()); this.poner('ergon_script', '1');
    const volem = d.fotos.map((f) => f.id), tenim = this.sql.exec('SELECT id FROM ergon_fotos').toArray().map((f) => f.id);
    for (const id of tenim) if (!volem.includes(id)) this.sql.exec('DELETE FROM ergon_fotos WHERE id = ?', id);
    return volem.filter((id) => !tenim.includes(id));
  }
  posaFotoErgon(id, dades) {
    if (!JSON.parse(this.leer('ergon') ?? 'null')?.fotos.some((f) => f.id === id)) return false;
    this.sql.exec('INSERT OR REPLACE INTO ergon_fotos VALUES (?, ?)', id, dades);
    return true;
  }
  fotoErgon(id) { return this.sql.exec('SELECT dades FROM ergon_fotos WHERE id = ?', id).toArray()[0]?.dades ?? null; }
  oblidaErgon() {
    this.sql.exec("DELETE FROM ajustes WHERE clave IN ('ergon', 'ergon_rebut', 'ergon_script', 'ergon_clau')");
    this.sql.exec('DELETE FROM ergon_fotos');
  }

  // Google Calendar: l'última còpia que n'ha enviat l'script.
  calendari() {
    const d = JSON.parse(this.leer('calendari') ?? 'null');
    return { connectat: Boolean(d), rebut: Number(this.leer('calendari_rebut') ?? 0), ...d };
  }
  rebreCalendari(d) { this.poner('calendari', JSON.stringify(d)); this.poner('calendari_rebut', Date.now()); this.poner('calendari_script', '1'); }
  oblidaCalendari() { this.sql.exec("DELETE FROM ajustes WHERE clave IN ('calendari', 'calendari_rebut', 'calendari_script', 'calendari_clau')"); }

  // Todoist: la clau, i l'historial del que s'ha tancat (Todoist no el conserva per sempre).
  todoist() {
    return { clau: this.leer('todoist_clau') ?? '', jo: this.leer('todoist_jo') ?? '', vist: Number(this.leer('todoist_vist') ?? 0),
      complet: this.leer('todoist_complet') ?? null };
  }
  connectaTodoist(clau, jo) {
    if (this.leer('todoist_jo') !== String(jo)) this.oblidaTodoist();
    this.poner('todoist_clau', clau); this.poner('todoist_jo', jo);
  }
  oblidaTodoist() {
    this.sql.exec("DELETE FROM ajustes WHERE clave IN ('todoist_clau', 'todoist_jo', 'todoist_vist', 'todoist_complet')");
    this.sql.exec('DELETE FROM fetes');
  }
  desarFetes(clau, { fetes, des }, complet) {
    if (this.leer('todoist_clau') !== clau) return; // desconnectat mentrestant
    this.ctx.storage.transactionSync(() => {
      if (des) this.sql.exec('DELETE FROM fetes WHERE quan >= ?', des);
      for (const f of fetes) this.sql.exec('INSERT OR REPLACE INTO fetes VALUES (?, ?, ?, ?)', f.id, f.quan, f.text, f.projecte);
      if (complet) {
        this.poner('todoist_vist', Date.now());
        if (!this.leer('todoist_complet')) this.poner('todoist_complet', complet);
      }
    });
  }
  fetes(des) {
    return this.sql.exec('SELECT quan, text, projecte FROM fetes WHERE quan >= ? ORDER BY quan DESC', des).toArray();
  }

  // Per a les mètriques: només les hores de les antigues, i les tasques que més s'han repetit.
  antigues(des, fins) {
    return {
      antigues: this.sql.exec('SELECT quan FROM fetes WHERE quan >= ? AND quan < ? ORDER BY quan', des, fins).toArray().map((f) => f.quan),
      repetides: this.sql.exec("SELECT text, count(*) AS vegades FROM fetes WHERE quan >= ? AND text <> '' GROUP BY text HAVING vegades > 1 ORDER BY vegades DESC, text LIMIT 3", des).toArray(),
    };
  }

  plan() {
    return {
      casillas: this.sql.exec('SELECT id, texto, hecho FROM plan').toArray(),
      fotos: this.sql.exec('SELECT id, version FROM fotos').toArray(),
    };
  }
  escribir(id, texto, hecho) {
    this.sql.exec('INSERT OR REPLACE INTO plan VALUES (?, ?, ?)', id, texto, hecho ? 1 : 0);
  }
  foto(id) {
    return this.sql.exec('SELECT datos FROM fotos WHERE id = ?', id).toArray()[0]?.datos ?? null;
  }
  ponerFoto(id, datos) {
    this.sql.exec('INSERT OR REPLACE INTO fotos VALUES (?, ?, ?)', id, crypto.randomUUID(), datos);
  }
  // Idees: notes lliures, les més noves primer.
  idees() {
    return { idees: this.sql.exec('SELECT * FROM idees ORDER BY creada DESC, id').toArray()
      .map((i) => ({ ...i, fixada: Boolean(i.fixada), arxivada: Boolean(i.arxivada) })) };
  }
  desaIdea(id, i) {
    const nova = !this.sql.exec('SELECT 1 FROM idees WHERE id = ?', id).toArray().length, ara = Date.now();
    if (nova && this.sql.exec('SELECT count(*) AS n FROM idees').one().n >= MAX_IDEES) return false;
    this.sql.exec(`INSERT INTO idees VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET titol = excluded.titol,
      text = excluded.text, color = excluded.color, fixada = excluded.fixada, arxivada = excluded.arxivada, canviada = excluded.canviada`,
    id, i.titol, i.text, i.color, i.fixada ? 1 : 0, i.arxivada ? 1 : 0, Math.min(i.creada ?? ara, ara), Math.min(i.canviada ?? ara, ara));
    return true;
  }
  treuIdea(id) { this.sql.exec('DELETE FROM idees WHERE id = ?', id); }
  visio(id) { return this.sql.exec('SELECT dades FROM visio WHERE id = ?', id).toArray()[0]?.dades ?? null; }
  posaVisio(id, dades) { this.sql.exec('INSERT OR REPLACE INTO visio VALUES (?, ?)', id, dades); }
  quitarFoto(id) {
    this.sql.exec('DELETE FROM fotos WHERE id = ?', id);
  }
}

function limpiar(p) {
  const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const nombre = texto(p?.nombre, 60);
  const enlace = texto(p?.enlace, 500);
  if (!nombre) return null;
  if (enlace) {
    // Solo webs: un enlace "javascript:" podría ejecutar código en el hub.
    try { if (!/^https?:$/.test(new URL(enlace).protocol)) return null; } catch { return null; }
  }
  return { nombre, detalle: texto(p.detalle, 140), enlace,
    color: COLORES.includes(p.color) ? p.color : COLORES[0] };
}

// Rep el full sencer, en treu el que cal i, si no l'entén, conserva el que hi havia.
async function rebre(peticion, caja, script) {
  if (Number(peticion.headers.get('Content-Length') ?? 0) > MAX_FULL) return [{ error: 'gran' }, 413];
  let d;
  try {
    const text = await peticion.text();
    if (text.length > MAX_FULL) return [{ error: 'gran' }, 413];
    d = JSON.parse(text);
  } catch { return [{ error: 'format' }, 400]; }
  if (!Array.isArray(d?.files) || !d.files.every(Array.isArray)) return [{ error: 'format' }, 400];
  const dades = llegir(d.files);
  if (!dades) return [{ error: 'full' }, 422];
  const url = typeof d.url === 'string' && d.url.startsWith('https://docs.google.com/spreadsheets/') ? d.url.slice(0, 300) : '';
  await caja.rebreFull(dades, url, script);
  return [{ ok: true, mesos: dades.mesos.length }, 200];
}

const DIA = 864e5;
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+/, '');
// La primera vegada mira 90 dies enrere; després, només des de l'última visita (amb marge).
// L'activitat té un límit de dies segons el pla: si la rebutja, en demana menys.
async function posaAlDia(caja, t, c) {
  const ara = Date.now(), prova = [c.vist ? c.vist - 3 * DIA : ara - 90 * DIA, ara - 28 * DIA, ara - 6 * DIA, null];
  let events = null, error = null;
  for (const des of prova) {
    try { events = await activitat(t, des && iso(des)); break; }
    catch (e) { error = e; if (e.status !== 400 && e.status !== 403) break; }
  }
  const r = events ? fetesDe(events, c.jo) : { fetes: [], des: null };
  const complet = r.des;
  // El que l'activitat no abasta es recupera de l'arxiu, que no inclou les tasques que es repeteixen.
  if (!c.vist || !events) {
    const abans = await arxiu(t, iso(ara - 88 * DIA), complet ?? iso(ara + 6e4)).catch((e) => { error ??= e; return []; });
    r.fetes.push(...abans);
    r.des = [r.des, ...abans.map((f) => f.quan)].filter(Boolean).sort()[0] ?? null;
  }
  await caja.desarFetes(c.clau, r, complet);
  if (!events) throw error;
}

async function todoist(ruta, cuerpo, caja, env) {
  const c = await caja.todoist();
  if (ruta === 'PUT /todoist/clau') {
    const clau = String((await cuerpo())?.clau ?? '').trim();
    if (!/^[A-Za-z0-9_-]{20,200}$/.test(clau)) return [{ error: 'clau' }, 400];
    let jo;
    try { jo = (await client(clau, env.TODOIST_API).demana('GET', '/user')).id; }
    catch (e) { if ([401, 403].includes(e.status)) return [{ error: 'clau' }, 400]; throw e; }
    await caja.connectaTodoist(clau, String(jo));
    return [{ ok: true }, 200];
  }
  if (ruta === 'DELETE /todoist/clau') { await caja.oblidaTodoist(); return [{ connectat: false }, 200]; }
  if (!c.clau) return ruta === 'GET /todoist' ? [{ connectat: false }, 200] : [{ error: 'desconnectat' }, 409];

  const t = client(c.clau, env.TODOIST_API);
  if (ruta === 'GET /todoist') {
    let historial = null;
    // Si l'activitat falla (el pla gratuït la limita), la resta funciona igual.
    const [dades] = await Promise.all([estat(t), posaAlDia(caja, t, c).catch((e) => { historial = e instanceof ErrorTodoist ? e.status : 500; })]);
    return [{ connectat: true, historial, complet: (await caja.todoist()).complet, ...dades, fetes: await caja.fetes(iso(Date.now() - 35 * DIA)),
      ...await caja.antigues(iso(Date.now() - 365 * DIA), iso(Date.now() - 35 * DIA)) }, 200];
  }
  if (ruta === 'POST /todoist/tasques') {
    const cos = camps(await cuerpo(), true);
    if (!cos) return [{ error: 'tasca' }, 400];
    await t.demana('POST', '/tasks', cos);
    return [{ ok: true }, 200];
  }
  const [, metode, id, accio] = ruta.match(new RegExp(`^(PUT|DELETE|POST) /todoist/tasques/(${ID})(?:/(tanca|obre))?$`)) ?? [];
  if (metode === 'POST' && accio) await t.demana('POST', `/tasks/${id}/${accio === 'tanca' ? 'close' : 'reopen'}`);
  else if (metode === 'DELETE' && !accio) await t.demana('DELETE', `/tasks/${id}`);
  else if (metode === 'PUT' && !accio) {
    const d = await cuerpo(), cos = camps(d, false);
    if (!cos) return [{ error: 'tasca' }, 400];
    await t.demana('POST', `/tasks/${id}`, cos);
    if (d.projecte) await t.demana('POST', `/tasks/${id}/move`, { project_id: d.projecte });
  } else return [{ error: 'ruta' }, 404];
  return [{ ok: true }, 200];
}

export default {
  // Cada nit desa el que s'ha tancat, encara que no s'obri el hub.
  async scheduled(_, env) {
    const caja = env.CAJA.get(env.CAJA.idFromName('jl')), c = await caja.todoist();
    if (c.clau) await posaAlDia(caja, client(c.clau, env.TODOIST_API), c);
  },
  async fetch(peticion, env) {
    const cabeceras = {
      'Access-Control-Allow-Origin': env.ORIGEN,
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
    };
    const responder = (datos, status = 200) => Response.json(datos, { status, headers: cabeceras });

    if (peticion.method === 'OPTIONS') return new Response(null, { status: 204, headers: cabeceras });
    // L'script de Google no és un navegador: entra amb una clau que només permet enviar el full.
    if (peticion.method === 'POST' && new URL(peticion.url).pathname === '/economia/script') {
      const clau = (peticion.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
      const caja = env.CAJA.get(env.CAJA.idFromName('jl'));
      if (!/^[0-9a-f]{64}$/.test(clau) || !(await caja.clauValida('economia', clau))) return responder({ error: 'clau' }, 401);
      return responder(...await rebre(peticion, caja, true));
    }
    // Els xats de Claude apunten idees amb una clau pròpia, que no deixa llegir ni esborrar res.
    if (peticion.method === 'POST' && new URL(peticion.url).pathname === '/idees/script') {
      const clau = (peticion.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
      if (!env.IDEES_CLAU || !(await iguales(clau, env.IDEES_CLAU))) return responder({ error: 'clau' }, 401);
      if (Number(peticion.headers.get('Content-Length') ?? 0) > MAX_FULL) return responder({ error: 'gran' }, 413);
      const i = netejaIdea(await peticion.json().catch(() => null));
      if (!i) return responder({ error: 'datos' }, 400);
      const id = crypto.randomUUID();
      const caja = env.CAJA.get(env.CAJA.idFromName('jl'));
      return await caja.desaIdea(id, { ...i, arxivada: false, creada: undefined, canviada: undefined }) ? responder({ ok: true, id }) : responder({ error: 'ple' }, 409);
    }
    if (peticion.method === 'POST' && new URL(peticion.url).pathname === '/calendari/script') {
      const clau = (peticion.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
      const caja = env.CAJA.get(env.CAJA.idFromName('jl'));
      if (!/^[0-9a-f]{64}$/.test(clau) || !(await caja.clauValida('calendari', clau))) return responder({ error: 'clau' }, 401);
      if (Number(peticion.headers.get('Content-Length') ?? 0) > MAX_CALENDARI) return responder({ error: 'gran' }, 413);
      const dades = await peticion.arrayBuffer();
      if (dades.byteLength > MAX_CALENDARI) return responder({ error: 'gran' }, 413);
      let d = null;
      try { d = netejaCalendari(JSON.parse(new TextDecoder().decode(dades))); } catch { /* no és JSON */ }
      if (!d) return responder({ error: 'format' }, 400);
      await caja.rebreCalendari(d);
      return responder({ actes: d.actes.length });
    }
    // El programa del PC que llegeix Ergon: igual, amb la seva pròpia clau.
    const [, fotoErgon] = new URL(peticion.url).pathname.match(/^\/ergon\/script(?:\/foto\/([0-9a-f]{32}))?$/) ?? [null, null];
    if ((peticion.method === 'PUT' && fotoErgon) || (peticion.method === 'POST' && new URL(peticion.url).pathname === '/ergon/script')) {
      const clau = (peticion.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
      const caja = env.CAJA.get(env.CAJA.idFromName('jl'));
      if (!/^[0-9a-f]{64}$/.test(clau) || !(await caja.clauValida('ergon', clau))) return responder({ error: 'clau' }, 401);
      if (Number(peticion.headers.get('Content-Length') ?? 0) > MAX_FOTO) return responder({ error: 'gran' }, 413);
      const dades = await peticion.arrayBuffer();
      if (dades.byteLength > MAX_FOTO) return responder({ error: 'gran' }, 413);
      if (fotoErgon) {
        const [a, b, c] = new Uint8Array(dades);
        if (a !== 0xff || b !== 0xd8 || c !== 0xff) return responder({ error: 'foto' }, 400);
        return await caja.posaFotoErgon(fotoErgon, dades) ? responder({ ok: true }) : responder({ error: 'foto' }, 404);
      }
      let d = null;
      try { d = netejaErgon(JSON.parse(new TextDecoder().decode(dades))); } catch { /* no és JSON */ }
      return d ? responder({ falten: await caja.rebreErgon(d) }) : responder({ error: 'format' }, 400);
    }
    if (peticion.headers.get('Origin') !== env.ORIGEN) return responder({ error: 'origen' }, 403);
    // Si falta alguna clave, se cierra todo en vez de abrirse.
    if (!env.TOTP_SECRETO || !env.CLAVE_DISPOSITIVO) return responder({ error: 'sin-configurar' }, 503);

    const ruta = `${peticion.method} ${new URL(peticion.url).pathname}`;
    const caja = env.CAJA.get(env.CAJA.idFromName('jl'));
    const cuerpo = async () => { try { return await peticion.json(); } catch { return null; } };

    if (ruta === 'POST /entrar') {
      const d = await cuerpo();
      // Primero el dispositivo: un desconocido ni gasta intentos ni puede bloquearte.
      if (typeof d?.dispositivo !== 'string' || !(await iguales(d.dispositivo, env.CLAVE_DISPOSITIVO)))
        return responder({ error: 'dispositivo' }, 403);
      if (typeof d.codigo !== 'string' || !/^\d{6}$/.test(d.codigo))
        return responder({ error: 'formato' }, 400);
      const r = await caja.entrar(d.codigo);
      return responder(r, r.sesion ? 200 : r.bloqueado ? 429 : 401);
    }

    const sesion = (peticion.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    if (!sesion || !(await caja.valida(sesion))) return responder({ error: 'sesion' }, 401);

    if (ruta === 'GET /hub') return responder(await caja.hub());
    // La pantalla de Wild Phone (docs/wildphone) necessita la clau de màquina per obrir sales.
    if (ruta === 'GET /wildphone') {
      if (!env.WILDPHONE_CLAU) return responder({ error: 'sin-configurar' }, 503);
      return responder({ clau: env.WILDPHONE_CLAU, servidor: env.WILDPHONE_SERVIDOR });
    }
    if (ruta === 'POST /salir') { await caja.salir(sesion); return responder({ ok: true }); }

    const [, metodo, id] = ruta.match(/^(PUT|DELETE) \/proyectos\/([0-9a-f-]{36})$/) ?? [];
    if (metodo === 'DELETE') { await caja.borrar(id); return responder(await caja.hub()); }
    if (metodo === 'PUT') {
      const p = limpiar(await cuerpo());
      if (!p) return responder({ error: 'proyecto' }, 400);
      await caja.guardar(id, p);
      return responder(await caja.hub());
    }

    if (ruta === 'GET /economia') return responder(await caja.economia());
    if (ruta === 'PUT /economia/pis') {
      const valor = (await cuerpo())?.valor;
      if (typeof valor !== 'number' || !(valor >= 0 && valor <= 1e8)) return responder({ error: 'datos' }, 400);
      await caja.posaPis(valor);
      return responder(await caja.economia());
    }
    if (ruta === 'PUT /economia/hipoteca') {
      const h = await cuerpo(), n = (v, max) => typeof v === 'number' && v > 0 && v <= max;
      // La quota ha de cobrir el capital; si no, no es podria acabar de pagar.
      if (!n(h?.capital, 1e8) || !n(h.quota, 1e6) || !n(h.anys, 50) || !Number.isInteger(h.anys)
        || !/^20\d\d-(0[1-9]|1[0-2])$/.test(h.primera) || h.quota * h.anys * 12 < h.capital || h.quota > h.capital * .05) return responder({ error: 'datos' }, 400);
      await caja.posaHipoteca({ capital: h.capital, quota: h.quota, anys: h.anys, primera: h.primera });
      return responder(await caja.economia());
    }
    if (ruta === 'POST /economia/clau') return responder({ clau: await caja.novaClau('economia') });
    if (ruta === 'POST /economia/full') return responder(...await rebre(peticion, caja, false));
    const [, accioQuota, quota] = ruta.match(/^(PUT|DELETE) \/economia\/quotes\/([0-9a-f-]{36})$/) ?? [];
    if (accioQuota === 'DELETE') { await caja.treureQuota(quota); return responder(await caja.economia()); }
    if (accioQuota === 'PUT') {
      const q = await cuerpo(), text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
      if (!text(q?.nom, 60) || typeof q.import !== 'number' || !(q.import > 0 && q.import <= 1e6) || !['mes', 'any'].includes(q.cada)) return responder({ error: 'datos' }, 400);
      await caja.desarQuota(quota, { nom: text(q.nom, 60), nota: text(q.nota, 80), import: q.import, cada: q.cada });
      return responder(await caja.economia());
    }
    const [, accio, extra] = ruta.match(/^(PUT|DELETE) \/economia\/extres\/([0-9a-f-]{36})$/) ?? [];
    if (accio === 'DELETE') { await caja.treureExtra(extra); return responder(await caja.economia()); }
    if (accio === 'PUT') {
      const d = await cuerpo();
      const concepte = typeof d?.concepte === 'string' ? d.concepte.trim().slice(0, 60) : '';
      if (!concepte || !/^20\d\d-(0[1-9]|1[0-2])$/.test(d.mes) || !Number.isFinite(d.import) || Math.abs(d.import) > 1e7)
        return responder({ error: 'extra' }, 400);
      await caja.desarExtra(extra, { mes: d.mes, concepte, import: d.import, recurrent: d.recurrent === true });
      return responder(await caja.economia());
    }

    if (ruta === 'GET /llistes') return responder(await caja.llistes());
    const [, llista, element] = ruta.match(/^(?:PUT|DELETE) \/llistes\/(prioritats|proposits)\/(ordre|[0-9a-f-]{36})$/) ?? [];
    if (llista) {
      if (peticion.method === 'DELETE') { if (element !== 'ordre') await caja.treuElement(llista, element); return responder({ ok: true }); }
      const d = await cuerpo();
      if (element === 'ordre') {
        if (!Array.isArray(d?.ids) || d.ids.length > 200 || !d.ids.every((x) => typeof x === 'string')) return responder({ error: 'ordre' }, 400);
        await caja.ordena(llista, d.ids);
        return responder({ ok: true });
      }
      const text = typeof d?.text === 'string' ? d.text.trim() : '';
      if (!text || text.length > 200) return responder({ error: 'text' }, 400);
      return await caja.desaElement(llista, element, { text, fet: d.fet === true }) ? responder({ ok: true }) : responder({ error: 'plena' }, 400);
    }
    if (ruta === 'GET /calendari') return responder(await caja.calendari());
    if (ruta === 'POST /calendari/clau') return responder({ clau: await caja.novaClau('calendari') });
    if (ruta === 'DELETE /calendari') { await caja.oblidaCalendari(); return responder(await caja.calendari()); }
    if (ruta === 'GET /ergon') return responder(await caja.ergon());
    if (ruta === 'POST /ergon/clau') return responder({ clau: await caja.novaClau('ergon') });
    if (ruta === 'DELETE /ergon') { await caja.oblidaErgon(); return responder(await caja.ergon()); }
    const [, fotoE] = ruta.match(/^GET \/ergon\/foto\/([0-9a-f]{32})$/) ?? [];
    if (fotoE) {
      const dades = await caja.fotoErgon(fotoE);
      return dades ? new Response(dades, { headers: { ...cabeceras, 'Content-Type': 'image/jpeg' } }) : responder({ error: 'foto' }, 404);
    }

    if (/ \/todoist(\/|$)/.test(ruta)) {
      try { return responder(...await todoist(ruta, cuerpo, caja, env)); }
      catch (e) {
        if (!(e instanceof ErrorTodoist)) throw e;
        // Mai un 401: el navegador es pensaria que ha caducat la sessió del hub.
        return responder({ error: [401, 403].includes(e.status) ? 'todoist-clau' : e.status === 404 ? 'todoist-no-hi-es' : e.status === 429 ? 'todoist-massa' : 'todoist' }, 502);
      }
    }

    if (ruta === 'GET /idees') return responder(await caja.idees());
    const [, verbI, idea] = ruta.match(/^(PUT|DELETE) \/idees\/([0-9a-f-]{36})$/) ?? [];
    if (verbI === 'DELETE') { await caja.treuIdea(idea); return responder({ ok: true }); }
    if (verbI === 'PUT') {
      const i = netejaIdea(await cuerpo());
      if (!i) return responder({ error: 'datos' }, 400);
      return await caja.desaIdea(idea, i) ? responder({ ok: true }) : responder({ error: 'ple' }, 409);
    }
    const [, verbV, quinaV] = ruta.match(/^(GET|PUT) \/visio\/(escriptori|mobil)$/) ?? [];
    if (verbV === 'GET') {
      const dades = await caja.visio(quinaV);
      return dades ? new Response(dades, { headers: { ...cabeceras, 'Content-Type': 'image/jpeg' } }) : responder({ error: 'foto' }, 404);
    }
    if (verbV === 'PUT') {
      if (Number(peticion.headers.get('Content-Length') ?? 0) > MAX_VISIO) return responder({ error: 'grande' }, 413);
      const dades = await peticion.arrayBuffer();
      if (dades.byteLength > MAX_VISIO) return responder({ error: 'grande' }, 413);
      const [a, b, c] = new Uint8Array(dades);
      if (a !== 0xff || b !== 0xd8 || c !== 0xff) return responder({ error: 'foto' }, 400);
      await caja.posaVisio(quinaV, dades);
      return responder({ ok: true });
    }

    // Plan: "centro", o área 0-7 y casilla 0-8 (la 0 es el nombre del área).
    if (ruta === 'GET /plan') return responder(await caja.plan());
    const [, verbo, casilla, foto] = ruta.match(/^(GET|PUT|DELETE) \/plan\/(centro|[0-7]-[0-8])(\/foto)?$/) ?? [];
    if (foto && verbo === 'GET') {
      const datos = await caja.foto(casilla);
      return datos
        ? new Response(datos, { headers: { ...cabeceras, 'Content-Type': 'image/jpeg' } })
        : responder({ error: 'foto' }, 404);
    }
    if (foto && verbo === 'PUT') {
      if (Number(peticion.headers.get('Content-Length') ?? 0) > MAX_FOTO) return responder({ error: 'grande' }, 413);
      const datos = await peticion.arrayBuffer();
      if (datos.byteLength > MAX_FOTO) return responder({ error: 'grande' }, 413);
      const [a, b, c] = new Uint8Array(datos);
      if (a !== 0xff || b !== 0xd8 || c !== 0xff) return responder({ error: 'foto' }, 400);
      await caja.ponerFoto(casilla, datos);
      return responder(await caja.plan());
    }
    if (foto && verbo === 'DELETE') { await caja.quitarFoto(casilla); return responder(await caja.plan()); }
    if (casilla && verbo === 'PUT') {
      const d = await cuerpo();
      if (typeof d?.texto !== 'string') return responder({ error: 'texto' }, 400);
      await caja.escribir(casilla, d.texto.trim().slice(0, 80), d.hecho === true);
      return responder(await caja.plan());
    }
    return responder({ error: 'ruta' }, 404);
  },
};

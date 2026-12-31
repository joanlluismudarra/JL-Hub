import { DurableObject } from 'cloudflare:workers';
import { verificar } from './totp.js';

const SESION = 12 * 3600e3;
const MAX_FALLOS = 5;
const BLOQUEO = 15 * 60e3;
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
          enlace TEXT NOT NULL, color TEXT NOT NULL, creado INTEGER NOT NULL);`);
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

export default {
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
    if (ruta === 'POST /salir') { await caja.salir(sesion); return responder({ ok: true }); }

    const [, metodo, id] = ruta.match(/^(PUT|DELETE) \/proyectos\/([0-9a-f-]{36})$/) ?? [];
    if (metodo === 'DELETE') { await caja.borrar(id); return responder(await caja.hub()); }
    if (metodo === 'PUT') {
      const p = limpiar(await cuerpo());
      if (!p) return responder({ error: 'proyecto' }, 400);
      await caja.guardar(id, p);
      return responder(await caja.hub());
    }
    return responder({ error: 'ruta' }, 404);
  },
};

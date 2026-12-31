// Comprueba el servidor local (npm run dev) con las claves de prueba de .dev.vars.
import assert from 'node:assert/strict';
import { codigo } from './src/totp.js';
const S = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', B = 'http://localhost:8787';
const p = async (m, r, { cuerpo, sesion, origen = 'http://localhost:4173' } = {}) => {
  const x = await fetch(B + r, { method: m, headers: { Origin: origen, ...(sesion && { Authorization: `Bearer ${sesion}` }) }, body: cuerpo && JSON.stringify(cuerpo) });
  return { s: x.status, d: await x.json().catch(() => null) };
};
const entra = (c, d = 'prueba-local') => p('POST', '/entrar', { cuerpo: { codigo: c, dispositivo: d } });
const ok = (t) => console.log('ok  ' + t);
const paso = Math.floor(Date.now() / 30000);
const bueno = await codigo(S, paso);
const malo = String((Number(bueno) + 1) % 1e6).padStart(6, '0');

assert.equal((await p('GET', '/hub')).s, 401); ok('sin sesión no hay datos');
assert.equal((await p('GET', '/hub', { sesion: 'x'.repeat(64) })).s, 401); ok('sesión inventada, rechazada');
assert.equal((await p('GET', '/hub', { origen: 'https://otra.example' })).s, 403); ok('otra web, rechazada');
assert.equal((await entra(bueno, 'otro')).s, 403); ok('código bueno sin dispositivo autorizado, rechazado');
const r = await entra(bueno); assert.equal(r.s, 200); ok('código bueno, entra');
assert.equal((await entra(bueno)).s, 401); ok('el mismo código no sirve dos veces');
const sesion = r.d.sesion;
const h = await p('GET', '/hub', { sesion }); assert.equal(h.d.nombre, 'JL'); ok('lee el hub');
const id = crypto.randomUUID();
assert.equal((await p('PUT', `/proyectos/${id}`, { sesion, cuerpo: { nombre: 'x', enlace: 'javascript:alert(1)' } })).s, 400); ok('enlace peligroso, rechazado');
assert.equal((await p('PUT', `/proyectos/${id}`, { sesion, cuerpo: { nombre: '<b>x</b>', enlace: 'https://example.com' } })).s, 200);
assert.ok(!(await p('DELETE', `/proyectos/${id}`, { sesion })).d.proyectos.some((q) => q.id === id)); ok('añade y borra proyectos');
assert.equal((await p('POST', '/salir', { sesion })).s, 200);
assert.equal((await p('GET', '/hub', { sesion })).s, 401); ok('al salir, la sesión deja de valer');
const rs = await Promise.all(Array.from({ length: 12 }, () => entra(malo)));
assert.ok(rs.filter((x) => x.s === 401).length <= 4 && rs.some((x) => x.s === 429)); ok('12 intentos a la vez: bloqueado tras 5');
assert.equal((await entra(await codigo(S, paso + 1))).s, 429); ok('durante el bloqueo no entra ni un código bueno');

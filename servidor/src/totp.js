// TOTP (RFC 6238): SHA-1, 6 dígitos, 30 segundos. Lo que usa Google Authenticator.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function desdeBase32(texto) {
  let bits = 0, valor = 0;
  const bytes = [];
  for (const c of texto.replace(/[\s=]/g, '').toUpperCase()) {
    const n = ABC.indexOf(c);
    if (n < 0) throw new Error('Base32 no válido');
    valor = ((valor << 5) | n) & 0xffff;
    bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((valor >> bits) & 255); }
  }
  return new Uint8Array(bytes);
}

export function aBase32(bytes) {
  let bits = 0, valor = 0, texto = '';
  for (const b of bytes) {
    valor = ((valor << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 5) { bits -= 5; texto += ABC[(valor >> bits) & 31]; }
  }
  if (bits) texto += ABC[(valor << (5 - bits)) & 31];
  return texto;
}

export async function codigo(secreto, paso) {
  const clave = await crypto.subtle.importKey(
    'raw', desdeBase32(secreto), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mensaje = new DataView(new ArrayBuffer(8));
  mensaje.setBigUint64(0, BigInt(paso));
  const h = new DataView(await crypto.subtle.sign('HMAC', clave, mensaje.buffer));
  const i = h.getUint8(19) & 15;
  return String((h.getUint32(i) & 0x7fffffff) % 1e6).padStart(6, '0');
}

// Devuelve el paso de 30 s que coincide, o null. Tolera un paso de desfase del
// reloj y rechaza cualquier paso ya usado, para que un código sirva una sola vez.
export async function verificar(secreto, intento, ultimoPaso = 0, ahora = Date.now()) {
  const actual = Math.floor(ahora / 30000);
  let valido = null;
  for (const paso of [actual - 1, actual, actual + 1]) {
    if (await codigo(secreto, paso) === intento && paso > ultimoPaso) valido = paso;
  }
  return valido;
}

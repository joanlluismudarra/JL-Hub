// Publica el servidor en Cloudflare. La primera vez crea también tus claves.
//   npm run publicar                     publica cambios
//   npm run publicar -- --nuevas-claves  cambia las claves (si pierdes un móvil)
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { aBase32 } from './src/totp.js';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
mkdirSync('privado', { recursive: true });
const WEB = 'https://joanlluismudarra.github.io/JL-Hub/';
const PAGINA = '../docs/index.html';
const CLAVES = 'privado/secretos.json';
const SALIDA = 'privado/despliegue.ndjson';
const wrangler = (args, env = {}) => {
  const r = spawnSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args],
    { stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) { console.error('\nNo se ha completado. Revisa el mensaje de arriba.'); process.exit(1); }
};

const html = readFileSync(PAGINA, 'utf8');
const primera = html.includes('content="PENDIENTE"');
const rotar = process.argv.includes('--nuevas-claves');

rmSync(SALIDA, { force: true });
wrangler(['deploy'], { WRANGLER_OUTPUT_FILE_PATH: SALIDA });
const url = readFileSync(SALIDA, 'utf8').match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
rmSync(SALIDA, { force: true });
if (!url) { console.error('No encuentro la dirección del servidor.'); process.exit(1); }

if (primera || rotar) {
  if (rotar || !existsSync(CLAVES)) {
    writeFileSync(CLAVES, JSON.stringify({
      TOTP_SECRETO: aBase32(randomBytes(20)),
      CLAVE_DISPOSITIVO: randomBytes(32).toString('base64url'),
      SEMILLA: existsSync('privado/semilla.json') ? readFileSync('privado/semilla.json', 'utf8') : '{"nombre":"Hola"}',
    }));
  }
  wrangler(['secret', 'bulk', CLAVES]);
  const c = JSON.parse(readFileSync(CLAVES, 'utf8'));
  const enlace = `${WEB}#dispositivo=${c.CLAVE_DISPOSITIVO}`;
  const svg = (t) => QRCode.toString(t, { type: 'svg', margin: 1 });
  writeFileSync('privado/acceso.html', `<!doctype html><html lang="es"><meta charset="utf-8"><title>Tus claves</title>
<style>body{font:17px/1.5 system-ui;max-width:860px;margin:40px auto;padding:0 20px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:40px}svg{max-width:260px;display:block}code{overflow-wrap:anywhere;font-size:14px}</style>
<h1>Tus claves del hub</h1><p>No compartas esta página ni hagas capturas de ella.</p><main>
<section><h2>1. Google Authenticator</h2><p>Pulsa + y escanea este QR desde la app.</p>${await svg(`otpauth://totp/Hub:JL?secret=${c.TOTP_SECRETO}&issuer=Hub`)}<p>A mano: <code>${c.TOTP_SECRETO}</code></p></section>
<section><h2>2. Autorizar un dispositivo</h2><p>Escanéalo con la cámara del móvil, o abre el enlace en este PC. Solo una vez por dispositivo.</p>${await svg(enlace)}<p><a href="${enlace}">Autorizar este PC</a></p></section></main>
<p>Guarda el segundo enlace en tu gestor de contraseñas. Cuando todo funcione, borra este archivo y <code>secretos.json</code>.</p></html>`);
}
writeFileSync(PAGINA, html
  .replace(/(<meta name="servidor" content=")[^"]*/, `$1${url}`)
  .replace(/(connect-src )[^;]*/, `$1'self' ${url} http://localhost:8787`));
console.log(`\nServidor listo: ${url}`);
if (primera || rotar) {
  const f = fileURLToPath(new URL('privado/acceso.html', import.meta.url));
  console.log(`Tus claves: ${f}`);
  if (process.platform === 'win32') spawnSync('explorer.exe', [f]);
}

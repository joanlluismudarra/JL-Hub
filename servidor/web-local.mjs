// Sirve la web en http://localhost:4173 para probarla junto a "npm run dev".
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = fileURLToPath(new URL('../docs/', import.meta.url));
const tipos = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
createServer(async (q, r) => {
  const ruta = new URL(q.url, 'http://x').pathname;
  const f = join(raiz, normalize(ruta.endsWith('/') ? `${ruta}index.html` : ruta));
  try { const d = await readFile(f); r.writeHead(200, { 'Content-Type': tipos[extname(f)] ?? 'application/octet-stream' }); r.end(d); }
  catch { r.writeHead(404); r.end(); }
}).listen(4173, '127.0.0.1');

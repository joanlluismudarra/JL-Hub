# Hub

- `docs/`: la web, publicada con GitHub Pages. Es pública y no contiene datos personales ni claves.
- `servidor/`: Cloudflare Worker que verifica el código y guarda los datos.

Probar en local, desde `servidor/`: `npm run dev`, `node web-local.mjs` y `node prueba-local.mjs`.
Publicar el servidor: `npm run publicar`. Cambiar las claves: `npm run publicar -- --nuevas-claves`.

// Apunta una idea al hub. El text entra per stdin, en UTF-8:
//   node idea.mjs [--titol "Títol"] [--color groc] [--fixa] <<'FI'
//   el text
//   FI
// La clau de privado/idees.json només serveix per afegir-ne: no deixa llegir ni esborrar res.
import { existsSync, readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { COLORS, netejaIdea } from './src/idea.js';

const surt = (t) => { console.error(t); process.exit(1); };
const { values: v } = parseArgs({ options: { titol: { type: 'string' }, color: { type: 'string' }, fixa: { type: 'boolean' } } });
if (v.color && !COLORS.includes(v.color)) surt(`Color desconegut. N'hi ha: ${COLORS.join(', ')}`);
const text = process.stdin.isTTY ? '' : readFileSync(0, 'utf8').replace(/^\uFEFF/, '');
if (text.includes('\uFFFD')) surt('El text no ha arribat en UTF-8: no he desat res.');
if (text.trim().length > 20_000) surt('El text passa de 20.000 caràcters: parteix-lo en dues idees.');
const idea = netejaIdea({ titol: v.titol, text, color: v.color, fixada: v.fixa });
if (!idea) surt('La idea és buida.');

const cfg = new URL('privado/idees.json', import.meta.url);
if (!existsSync(cfg)) surt('Falta privado/idees.json.');
const { servidor, clau } = JSON.parse(readFileSync(cfg, 'utf8'));
try {
  const r = await fetch(`${servidor}/idees/script`, { method: 'POST', headers: { Authorization: `Bearer ${clau}`, 'Content-Type': 'application/json' }, body: JSON.stringify(idea) });
  if (!r.ok) surt(`El hub no l'ha desat (${r.status}).`);
} catch { surt('No he pogut connectar amb el hub: la idea NO s’ha desat.'); }
console.log(`Desada al hub: ${idea.titol || idea.text.split('\n')[0].slice(0, 80)}`);

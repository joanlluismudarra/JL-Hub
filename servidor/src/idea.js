// Deixa una nota en el format que es desa, o null si és buida.
export const COLORS = ['blanc', 'vermell', 'taronja', 'groc', 'verd', 'aigua', 'blau', 'lila', 'rosa', 'gris'];
const net = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
const hora = (v) => (Number.isSafeInteger(v) && v > 0 ? v : undefined);

export function netejaIdea(d) {
  const titol = net(d?.titol, 200).replace(/\n+/g, ' '), text = net(d?.text, 20_000);
  if (!titol && !text) return null;
  return { titol, text, color: COLORS.includes(d.color) ? d.color : 'blanc', fixada: d.fixada === true, arxivada: d.arxivada === true,
    creada: hora(d.creada), canviada: hora(d.canviada) };
}

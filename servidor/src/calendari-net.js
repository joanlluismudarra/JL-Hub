// Només deixa passar els camps del calendari que el hub fa servir.
const DIA = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, HORA = /^20\d\d-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function netejaCalendari(d) {
  if (!Array.isArray(d?.calendaris) || !Array.isArray(d.actes) || !DIA.test(d.des) || !DIA.test(d.fins)) return null;
  const calendaris = d.calendaris.slice(0, 40).map((c) => ({ nom: text(c?.nom, 80) || 'Calendari', color: /^#[0-9a-f]{6}$/i.test(c?.color) ? c.color.toLowerCase() : '#2563ff' }));
  const actes = d.actes.slice(0, 5000).filter((a) => Number.isInteger(a?.c) && a.c >= 0 && a.c < calendaris.length
    && ((DIA.test(a.i) && DIA.test(a.f)) || (HORA.test(a.i) && HORA.test(a.f))) && a.f >= a.i)
    .map((a) => ({ c: a.c, t: text(a.t, 200) || 'Sense títol', i: a.i, f: a.f, ...(text(a.l, 200) && { l: text(a.l, 200) }) }));
  return { calendaris, actes, des: d.des, fins: d.fins };
}

// Entén el full de comptabilitat: una columna per mes ("December/2026"), i entre
// la fila "RESUM" i la fila "Total", una fila per compte amb el seu saldo.
const MESOS = ['jan|gen|ene', 'feb', 'mar', 'apr|abr', 'may|mai', 'jun', 'jul', 'aug|ago', 'sep|set', 'oct', 'nov', 'dec|des|dic'];

export function numero(text) {
  if (typeof text !== 'string' || !/\d/.test(text)) return null;
  let t = text.replace(/[^\d.,-]/g, '');
  const coma = t.lastIndexOf(','), punt = t.lastIndexOf('.');
  const decimal = coma > punt ? ',' : '.';
  // Un sol separador amb tres xifres al darrere és de milers: "1,793" o "1.793".
  const milers = (coma < 0 || punt < 0) && /^-?\d{1,3}([.,]\d{3})+$/.test(t);
  t = milers ? t.replace(/[.,]/g, '') : t.split(decimal === ',' ? '.' : ',').join('').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
export function mes(text) {
  const [, nom, any] = String(text ?? '').trim().toLowerCase().match(/^([\p{L}]+)\D*(\d{4})$/u) ?? [];
  const i = nom ? MESOS.findIndex((m) => new RegExp(`^(${m})`).test(nom)) : -1;
  return i < 0 ? null : `${any}-${String(i + 1).padStart(2, '0')}`;
}

export function llegir(files) {
  const net = (v) => String(v ?? '').trim();
  const cap = files.findIndex((f) => f.filter((c) => mes(c)).length >= 2);
  const resum = files.findIndex((f, i) => i > cap && f.some((c) => net(c).toUpperCase() === 'RESUM'));
  const fi = files.findIndex((f, i) => i > resum && /^total$/i.test(net(f[0])));
  if (cap < 0 || resum < 0 || fi < 0) return null;

  const comptes = files.slice(resum + 1, fi).filter((f) => net(f[0]));
  const mesos = [];
  files[cap].forEach((c, col) => {
    const m = mes(c);
    if (!m) return;
    const saldos = comptes.map((f) => numero(f[col]));
    if (!saldos.some((v) => v)) return; // mes sense omplir
    mesos.push({ mes: m, saldos, total: Math.round(saldos.reduce((a, v) => a + (v ?? 0), 0) * 100) / 100 });
  });
  mesos.sort((a, b) => a.mes.localeCompare(b.mes));
  return mesos.length ? { comptes: comptes.map((f) => net(f[0]).slice(0, 60)), mesos } : null;
}

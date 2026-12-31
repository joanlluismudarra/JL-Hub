// Només deixa passar els camps que el hub fa servir, amb el tipus que toca.
const DIA = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5 ? v : null);
const MESURES = ['weight', 'bodyFat', 'muscleMass', 'waist'];

export function netejaErgon(d) {
  if (!Array.isArray(d?.mesures) || !Array.isArray(d.fotos)) return null;
  const f = d.forca;
  return {
    mesures: d.mesures.filter((m) => DIA.test(m?.data)).slice(-500)
      .map((m) => ({ data: m.data, ...Object.fromEntries(MESURES.filter((k) => num(m[k]) !== null).map((k) => [k, m[k]])) })),
    forca: f && /^[EDCBAS]$/.test(f.rang) && Array.isArray(f.parts) && Array.isArray(f.progres) ? {
      rang: f.rang, punts: num(f.punts) ?? 0, max: num(f.max) ?? 0, dies: num(f.dies) ?? 0, ultima: DIA.test(f.ultima) ? f.ultima : null,
      parts: f.parts.slice(0, 3).map((p) => [num(p?.[0]) ?? 0, num(p?.[1]) ?? 0]),
      progres: f.progres.filter((p) => num(p?.abans) && num(p.ara) && DIA.test(p.data) && DIA.test(p.des)).slice(0, 8)
        .map((p) => ({ nom: String(p.nom).slice(0, 80), abans: p.abans, ara: p.ara, des: p.des, data: p.data, record: p.record === true })),
    } : null,
    fotos: d.fotos.filter((x) => /^[0-9a-f]{32}$/.test(x?.id) && DIA.test(x.data)).slice(0, 200).map((x) => ({ id: x.id, data: x.data, aprox: x.aprox === true })),
  };
}

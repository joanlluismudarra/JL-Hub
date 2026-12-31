// Càlculs d'economia, separats de la pantalla per poder-los provar.
function calculaEconomia({ comptes, mesos, extres }) {
  const num = (m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1;
  // El titular és la paraula en majúscules del nom del compte: "Banc JL" -> JL.
  const titular = (c) => c.match(/(?<![\p{L}])\p{Lu}{2,}(?![\p{L}])/u)?.[0] ?? null;
  const de = comptes.map(titular);
  const presents = (m) => new Set(m.saldos.map((v, i) => (v ? de[i] : null)).filter(Boolean));
  const arrodonir = (n) => Math.round(n * 100) / 100;
  const llista = mesos.map((m, i) => {
    const abans = mesos[i - 1];
    if (!abans) return { ...m, comparable: false, canvi: null, sense: null, durada: 0 };
    const eren = presents(abans), n = num(m.mes), p = num(abans.mes);
    // Si apareix un titular nou, el salt són diners que ja existien, no estalvi.
    const comparable = [...presents(m)].every((t) => eren.has(t));
    const canvi = arrodonir(m.total - abans.total);
    let extra = 0;
    for (const e of extres) {
      const x = num(e.mes);
      if (e.recurrent) extra += e.import * Math.max(0, n - Math.max(p, x - 1)); else if (x > p && x <= n) extra += e.import;
    }
    return { ...m, comparable, canvi, sense: arrodonir(canvi + extra), durada: n - p };
  });
  const anys = [];
  for (const m of llista) {
    if (m.canvi === null) continue;
    const any = m.mes.slice(0, 4);
    let a = anys.find((x) => x.any === any);
    if (!a) anys.push(a = { any, real: 0, sense: 0, mesos: 0, fora: [] });
    if (!m.comparable) { a.fora.push(m.mes); a.abans = [...presents(mesos[mesos.findIndex((x) => x.mes === m.mes) - 1])]; continue; }
    a.real = arrodonir(a.real + m.canvi); a.sense = arrodonir(a.sense + m.sense); a.mesos += m.durada;
  }
  return { mesos: llista, anys, titulars: de };
}

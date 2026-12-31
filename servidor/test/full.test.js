import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { llegir, mes, numero } from '../src/full.js';

test('imports en format anglès i europeu', () => {
  for (const [t, n] of [['€1,793.00', 1793], ['1.793,50 €', 1793.5], ['€94.62', 94.62], ['-€45.00', -45], ['€284,000.000', 284000],
    ['1.793', 1793], ['€100,890.490', 100890.49], ['---', null], ['', null], ['0', 0]]) assert.equal(numero(t), n, t);
});
test('mesos en anglès, català i castellà', () => {
  assert.equal(mes('December/2026'), '2026-12'); assert.equal(mes('Gener/2027'), '2027-01');
  assert.equal(mes('agosto 2026'), '2026-08'); assert.equal(mes('Data'), null);
});
test('salta els mesos sense omplir', () => {
  const d = llegir([['Data', 'August/2026', '', 'September/2026', '', 'October/2026'], ['', 'RESUM'], ['A JL', '€10', '', '---', '', '€30'], ['Total', '€10', '', '€10', '', '€30']]);
  assert.deepEqual(d.mesos.map((m) => m.mes), ['2026-08', '2026-10']);
});

const ctx = {}; runInNewContext(readFileSync(new URL('../../docs/calcul.js', import.meta.url), 'utf8') + ';this.f = calculaEconomia', ctx);
const calcula = (d) => JSON.parse(JSON.stringify(ctx.f(d)));
test('un titular nou no compta com a estalvi, i les extres recurrents cobreixen els mesos saltats', () => {
  const r = calcula({ comptes: ['Banc JL', 'Banc PARELLA', 'Efectiu'],
    mesos: [{ mes: '2026-07', saldos: [100, null, null], total: 100 }, { mes: '2026-08', saldos: [80, 500, null], total: 580 },
      { mes: '2026-10', saldos: [70, 500, 5], total: 575 }],
    extres: [{ mes: '2026-09', import: 10, recurrent: 1 }, { mes: '2026-10', import: 3, recurrent: 0 }] });
  assert.equal(r.mesos[1].comparable, false);
  assert.equal(r.mesos[2].canvi, -5); assert.equal(r.mesos[2].sense, 18); assert.equal(r.mesos[2].durada, 2);
  assert.deepEqual(r.anys, [{ any: '2026', real: -5, sense: 18, mesos: 2, fora: ['2026-08'], abans: ['JL'] }]);
});

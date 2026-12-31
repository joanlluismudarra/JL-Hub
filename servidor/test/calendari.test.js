import test from 'node:test';
import assert from 'node:assert/strict';
import { netejaCalendari as f } from '../src/calendari-net.js';

const base = { calendaris: [{ nom: 'Meu', color: '#AABBCC' }], des: '2026-09-01', fins: '2028-01-01' };
test('deixa passar actes bons i descarta els estranys', () => {
  const bo = { c: 0, t: 'Dinar', i: '2026-12-31T12:00:00.000Z', f: '2026-12-31T13:00:00.000Z', l: 'Casa' }, dia = { c: 0, t: '', i: '2026-12-31', f: '2027-01-01' };
  const d = f({ ...base, actes: [bo, { ...dia, altre: 'x' }, { ...bo, c: 3 }, { ...bo, i: 'avui' }, { ...bo, f: '2027-01-01' }, { ...bo, f: '2026-12-31T11:00:00.000Z' }, null] });
  assert.deepEqual(d.actes, [bo, { c: 0, t: 'Sense títol', i: '2026-12-31', f: '2027-01-01' }]);
  assert.equal(d.calendaris[0].color, '#aabbcc');
});
test('rebutja el que no és un calendari', () => {
  for (const x of [null, {}, { ...base, actes: 1 }, { ...base, actes: [], des: 'x' }]) assert.equal(f(x), null);
  assert.equal(f({ ...base, calendaris: [{ nom: 'a', color: 'red;' }], actes: [] }).calendaris[0].color, '#2563ff');
});

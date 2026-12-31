import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = {}; runInNewContext(readFileSync(new URL('../../docs/calcul.js', import.meta.url), 'utf8') + ';this.f = calculaHipoteca', ctx);
// 100.000 € al 3 % en 20 anys: quota de 554,60 € segons la fórmula habitual.
const h = { capital: 100000, quota: 554.6, anys: 20, primera: '2026-05' };
test('quotes, interès i deute', () => {
  const x = ctx.f(h, '2027-04');
  assert.deepEqual([x.quotes, x.pagades, x.falten, x.ultima], [240, 12, 228, '2046-04']);
  assert.ok(Math.abs(x.interes - 3) < .01);
  let deute = h.capital; for (let i = 0; i < 12; i++) deute = deute * (1 + x.interes / 1200) - h.quota;
  assert.ok(Math.abs(x.deute - deute) < .01); assert.ok(Math.abs(x.tornat + x.interessos - 12 * h.quota) < .01);
});
test('abans de començar, al final i sense interès', () => {
  assert.equal(ctx.f(h, '2026-04').pagades, 0); assert.equal(Math.round(ctx.f(h, '2026-04').deute), 100000);
  assert.equal(ctx.f(h, '2060-01').falten, 0); assert.equal(ctx.f(h, '2060-01').deute, 0);
  assert.equal(ctx.f({ capital: 12000, quota: 100, anys: 10, primera: '2026-01' }, '2026-12').deute, 10800);
});

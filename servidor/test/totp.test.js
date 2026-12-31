import test from 'node:test';
import assert from 'node:assert/strict';
import { aBase32, codigo, desdeBase32, verificar } from '../src/totp.js';

const S = aBase32(new TextEncoder().encode('12345678901234567890'));

test('vectores oficiales del RFC 6238', async () => {
  for (const [t, c] of [[59, '287082'], [1111111109, '081804'], [1234567890, '005924'],
    [2000000000, '279037'], [20000000000, '353130']])
    assert.equal(await codigo(S, Math.floor(t / 30)), c);
});
test('base32 ida y vuelta', () => {
  const b = crypto.getRandomValues(new Uint8Array(20));
  assert.deepEqual(desdeBase32(aBase32(b)), b);
});
test('tolera 30 s, no 60, y no acepta repetidos', async () => {
  const ahora = 2e12, paso = Math.floor(ahora / 30000);
  assert.equal(await verificar(S, await codigo(S, paso - 1), 0, ahora), paso - 1);
  assert.equal(await verificar(S, await codigo(S, paso - 2), 0, ahora), null);
  assert.equal(await verificar(S, await codigo(S, paso), paso, ahora), null);
});

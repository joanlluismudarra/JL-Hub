import test from 'node:test';
import assert from 'node:assert/strict';
import { netejaIdea } from '../src/idea.js';
test('neteja una idea', () => {
  assert.equal(netejaIdea(null), null);
  assert.equal(netejaIdea({ titol: ' ', text: '\n' }), null);
  assert.deepEqual(netejaIdea({ titol: ' a\nb ', text: 'x\r\ny ', color: 'fúcsia', fixada: 1, creada: 'z' }),
    { titol: 'a b', text: 'x\ny', color: 'blanc', fixada: false, arxivada: false, creada: undefined, canviada: undefined });
  assert.equal(netejaIdea({ text: 'x'.repeat(30_000) }).text.length, 20_000);
});

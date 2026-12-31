import test from 'node:test';
import assert from 'node:assert/strict';
import { camps, fetesDe } from '../src/todoist.js';
const e = (id, event_type, object_id, h, initiator_id = null) => ({ id, event_type, object_id, event_date: `2026-12-30T${h}:00:00Z`, initiator_id, extra_data: { content: object_id } });
test('una tasca reoberta no compta, i la d’una altra persona tampoc', () => {
  const r = fetesDe([e(4, 'completed', 'c', '13', 'altre'), e(3, 'uncompleted', 'a', '12'), e(2, 'completed', 'b', '11'), e(1, 'completed', 'a', '10')], 'jo');
  assert.deepEqual(r.fetes.map((f) => f.id), ['2']); assert.equal(r.des, '2026-12-30T10:00:00Z');
});
test('tradueix dates i repeticions', () => {
  const b = { text: 'x', prioritat: 1 };
  assert.ok(!('due_date' in camps(b, false)));
  assert.equal(camps({ ...b, data: null }, false).due_string, 'no date');
  assert.equal(camps({ ...b, data: '2027-01-05' }, true).due_date, '2027-01-05');
  assert.equal(camps({ ...b, data: '2027-01-05', hora: '09:00', repeteix: 'dia' }, true).due_string, 'every day at 09:00 starting 2027-01-05');
  assert.equal(camps({ ...b, data: '5/1' }, true), null); assert.equal(camps({ ...b, projecte: '../x' }, true), null);
});

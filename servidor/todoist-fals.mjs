// Un Todoist de mentida a http://localhost:9099 per provar el hub sense tocar cap compte real.
import { createServer } from 'node:http';
const CLAU = 'clau-de-prova-'.repeat(3), DIA = 864e5;
const dia = (n) => { const d = new Date(Date.now() + n * DIA); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const projectes = ['Entrada', 'Personal', 'Feina', 'Compres i regals', 'Idees'].map((name, i) => ({ id: `p${i}`, name, inbox_project: i === 0 }));
let n = 100;
const tasca = (content, project_id, date, priority = 1, string = null, parent_id = null) => ({ id: `t${n++}`, content, description: '', project_id, parent_id, priority, child_order: n, due: date && { date, string: string ?? date, is_recurring: Boolean(string) } });
let tasques = [
  tasca('Trucar al dentista', 'p1', dia(-2), 4), tasca('Tornar el paquet', 'p3', dia(-1)),
  tasca('Entrenar 45 minuts', 'p1', `${dia(0)}T19:00:00`, 3, 'every day at 19:00'), tasca('Llegir 20 pàgines', 'p1', dia(0), 1, 'every day'),
  tasca('Revisar el [pressupost](https://example.com) de la reunió amb un títol força llarg per veure com es parteix en un mòbil', 'p2', `${dia(0)}T10:30:00`, 4),
  tasca('Comprar fruita', 'p3', dia(0), 2), tasca('Preparar la setmana', 'p0', dia(1)), tasca('Sopar amb la família', 'p1', `${dia(3)}T21:00:00`),
  tasca('Enviar factures', 'p2', dia(5), 3), tasca('Idea per a un joc de dards', 'p4', null), tasca('Pensar el regal', 'p3', null),
];
tasques.push(tasca('Mirar preus', 'p3', null, 1, null, tasques.at(-1).id));
const events = [];
const fet = (t, quan, event_type = 'completed') => events.push({ id: n++, object_type: 'item', object_id: t.id, event_type, event_date: new Date(quan).toISOString().replace(/\d{3}Z/, '000Z'), parent_project_id: t.project_id, initiator_id: null, extra_data: { content: t.content } });
const noms = ['Entrenar 45 minuts', 'Llegir 20 pàgines', 'Fer la compra', 'Respondre correus', 'Endreçar l’escriptori', 'Preparar el dinar'];
for (let d = 1; d <= 40; d++) for (let k = 0; k < [4, 6, 2, 0, 7, 5, 3][d % 7]; k++) fet({ id: `v${d}-${k}`, content: noms[k % 6], project_id: `p${k % 4}` }, Date.now() - d * DIA - k * 6e5);
const oberta = {};
createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'), ruta = u.pathname.replace('/api/v1', '');
  let cos = ''; for await (const c of q) cos += c;
  const d = cos ? JSON.parse(cos) : {};
  const diu = (x, s = 200) => { r.writeHead(s, { 'Content-Type': 'application/json' }); r.end(s === 204 ? undefined : JSON.stringify(x)); };
  if (q.headers.authorization !== `Bearer ${CLAU}`) return diu({}, 401);
  const due = () => (d.due_date ? { date: d.due_date, is_recurring: false, string: d.due_date }
    : d.due_string === 'no date' ? null : d.due_string ? { date: `${d.due_string.match(/\d{4}-\d\d-\d\d/)[0]}${d.due_string.match(/at (\d\d:\d\d)/) ? `T${d.due_string.match(/at (\d\d:\d\d)/)[1]}:00` : ''}`, is_recurring: d.due_string.startsWith('every'), string: d.due_string } : undefined);
  if (ruta === '/user') return diu({ id: '1' });
  if (ruta === '/projects') return diu({ results: projectes, next_cursor: null });
  if (ruta === '/tasks/completed/by_completion_date') { const [a, b] = ['since', 'until'].map((k) => u.searchParams.get(k)); return diu({ items: events.filter((e) => e.event_type === 'completed' && e.event_date >= a && e.event_date < b && !/Entrenar|Llegir/.test(e.extra_data.content)).map((e) => ({ id: String(e.id), content: e.extra_data.content, project_id: e.parent_project_id, completed_at: e.event_date })), next_cursor: null }); }
  // Com un pla amb límit: no deixa mirar més de 7 dies enrere.
  if (ruta === '/activities' && u.searchParams.get('date_from') < new Date(Date.now() - 7 * DIA).toISOString()) return diu({}, 403);
  if (ruta === '/activities') { const l = events.filter((e) => e.event_date >= u.searchParams.get('date_from')).sort((a, b) => b.event_date.localeCompare(a.event_date)); const i = Number(u.searchParams.get('cursor') ?? 0); return diu({ results: l.slice(i, i + 50), next_cursor: i + 50 < l.length ? String(i + 50) : null }); }
  if (ruta === '/tasks/completed/stats') return diu({ completed_count: 412, karma: 5120, week_items: [{ total_completed: 17 }], goals: { daily_goal: 5, weekly_goal: 30, current_daily_streak: { count: 3 }, current_weekly_streak: { count: 6 } } });
  if (ruta === '/tasks' && q.method === 'GET') return diu({ results: tasques, next_cursor: null });
  if (ruta === '/tasks') { const t = { ...tasca(d.content, d.project_id ?? 'p0', null, d.priority), description: d.description ?? '', due: due() ?? null }; tasques.push(t); return diu(t); }
  const [, id, accio] = ruta.match(/^\/tasks\/(\w+)(?:\/(\w+))?$/) ?? [];
  if (accio === 'reopen' && oberta[id]) { tasques.push(oberta[id]); fet(oberta[id], Date.now(), 'uncompleted'); return diu(null, 204); }
  const t = tasques.find((x) => x.id === id);
  if (!t) return diu({}, 404);
  if (accio === 'close') { fet(t, Date.now()); if (t.due?.is_recurring) t.due.date = t.due.date.replace(/^.{10}/, dia(1)); else { oberta[id] = t; tasques = tasques.filter((x) => x !== t); } return diu(null, 204); }
  if (accio === 'move') { t.project_id = d.project_id; return diu(t); }
  if (q.method === 'DELETE') { tasques = tasques.filter((x) => x !== t); return diu(null, 204); }
  Object.assign(t, { content: d.content, priority: d.priority, description: d.description ?? t.description }); if (due() !== undefined) t.due = due();
  return diu(t);
}).listen(9099, '127.0.0.1');

// Parla amb Todoist en nom del hub. La clau es queda al servidor i no torna mai al navegador.
export class ErrorTodoist extends Error {
  constructor(status) { super('todoist'); this.status = status; }
}
export const ID = '[A-Za-z0-9_-]{1,40}';
const esId = (v) => typeof v === 'string' && new RegExp(`^${ID}$`).test(v);
const DATA = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const REPETEIX = { dia: 'every day', feiners: 'every weekday', setmana: 'every week', mes: 'every month' };

export function client(clau, base = 'https://api.todoist.com') {
  const demana = async (metode, ruta, cos) => {
    let r;
    try {
      r = await fetch(`${base}/api/v1${ruta}`, {
        method: metode, signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${clau}`, ...(cos && { 'Content-Type': 'application/json' }) },
        body: cos && JSON.stringify(cos),
      });
    } catch { throw new ErrorTodoist(0); }
    if (!r.ok) { await r.body?.cancel(); throw new ErrorTodoist(r.status); }
    return r.status === 204 ? null : r.json();
  };
  const totes = async (ruta, pagines) => {
    const llista = [];
    let cursor = null;
    for (let i = 0; i < pagines; i++) {
      const d = await demana('GET', `${ruta}${ruta.includes('?') ? '&' : '?'}limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      llista.push(...(d.results ?? d.items ?? []));
      cursor = d.next_cursor;
      if (!cursor) break;
    }
    return llista;
  };
  return { demana, totes };
}

// De l'activitat en treu el que continua fet: si una tasca s'ha tornat a obrir, aquella vegada no compta.
export function fetesDe(events, jo) {
  const meus = events.filter((e) => !e.initiator_id || !jo || String(e.initiator_id) === String(jo))
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || Number(a.id) - Number(b.id));
  const fetes = [];
  for (const e of meus) {
    if (e.event_type === 'completed') {
      fetes.push({ id: String(e.id), tasca: e.object_id, quan: e.event_date, text: String(e.extra_data?.content ?? '').slice(0, 300), projecte: e.parent_project_id ?? '' });
    } else {
      const i = fetes.findLastIndex((f) => f.tasca === e.object_id);
      if (i >= 0) fetes.splice(i, 1);
    }
  }
  return { fetes, des: meus[0]?.event_date ?? null };
}

export async function activitat(t, des) {
  const tipus = encodeURIComponent('["item:completed","item:uncompleted"]');
  return t.totes(`/activities?object_event_types=${tipus}${des ? `&date_from=${encodeURIComponent(des)}` : ''}`, 6);
}

export async function arxiu(t, des, fins) {
  const llista = await t.totes(`/tasks/completed/by_completion_date?since=${encodeURIComponent(des)}&until=${encodeURIComponent(fins)}`, 6);
  return llista.filter((x) => x.completed_at).map((x) => ({
    id: `arxiu-${x.id}`, quan: x.completed_at, text: String(x.content ?? '').slice(0, 300), projecte: x.project_id ?? '',
  }));
}

export async function estat(t) {
  const [tasques, projectes, s] = await Promise.all([t.totes('/tasks', 5), t.totes('/projects', 2), t.demana('GET', '/tasks/completed/stats')]);
  return {
    tasques: tasques.filter((x) => !x.checked && !x.is_deleted).map((x) => ({
      id: x.id, text: x.content, nota: x.description ?? '', projecte: x.project_id, mare: x.parent_id ?? null, prioritat: x.priority,
      data: x.due?.date ?? null, repeteix: x.due?.is_recurring ? x.due.string : null, limit: x.deadline?.date ?? null, ordre: x.child_order ?? 0,
    })),
    projectes: projectes.filter((p) => !p.is_archived && !p.is_deleted).map((p) => ({ id: p.id, nom: p.name, entrada: Boolean(p.inbox_project) })),
    marques: {
      dia: s.goals?.daily_goal ?? 0, setmana: s.goals?.weekly_goal ?? 0, feta: s.week_items?.[0]?.total_completed ?? 0,
      ratxaDies: s.goals?.current_daily_streak?.count ?? 0, ratxaSetmanes: s.goals?.current_weekly_streak?.count ?? 0,
      total: s.completed_count ?? 0, karma: s.karma ?? 0,
    },
  };
}

// Valida el que arriba del formulari i ho tradueix a camps de Todoist. Retorna null si no és vàlid.
export function camps(d, nova) {
  const text = typeof d?.text === 'string' ? d.text.trim().slice(0, 500) : '';
  if (!text || ![1, 2, 3, 4].includes(d.prioritat)) return null;
  if (d.projecte != null && !esId(d.projecte)) return null;
  const cos = { content: text, priority: d.prioritat };
  if (typeof d.nota === 'string') cos.description = d.nota.trim().slice(0, 4000);
  if (nova && d.projecte) cos.project_id = d.projecte;
  if (d.data === undefined) return cos; // la data no s'ha tocat
  if (d.data === null) return nova ? cos : { ...cos, due_string: 'no date', due_lang: 'en' };
  if (!DATA.test(d.data) || (d.hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.hora)) || (d.repeteix && !REPETEIX[d.repeteix])) return null;
  if (!d.hora && !d.repeteix) return { ...cos, due_date: d.data };
  const hora = d.hora ? ` at ${d.hora}` : '';
  return { ...cos, due_lang: 'en', due_string: d.repeteix ? `${REPETEIX[d.repeteix]}${hora} starting ${d.data}` : `${d.data}${hora}` };
}

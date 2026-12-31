// Secció Calendari i l'agenda d'avui a l'inici. Els actes venen de Google Calendar i les tasques, de Todoist.
function crearCalendari({ pedir, caducada, nota, servidor, tasques, canvia }) {
  const $ = (id) => document.getElementById(id);
  const el = (tag, classe, text) => { const n = document.createElement(tag); if (classe) n.className = classe; if (text !== undefined) n.textContent = text; return n; };
  const clau = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const deClau = (c) => new Date(`${c}T12:00:00`);
  const mou = (c, n) => { const d = deClau(c); d.setDate(d.getDate() + n); return clau(d); };
  const avui = () => clau(new Date());
  const hora = (d) => d.toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' });
  const maj = (t) => t[0].toUpperCase() + t.slice(1);
  const nomDia = (c) => maj(deClau(c).toLocaleDateString('ca-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
  const actesN = (n) => `${n} ${n === 1 ? 'acte' : 'actes'}`, tasquesN = (n) => `${n} ${n === 1 ? 'tasca' : 'tasques'}`;
  const AMAGATS = 'hub.calendaris-amagats', TODOIST = '#e0662a';
  let d = null, per = new Map(), dia = avui(), mes = avui().slice(0, 7), viu = false, torn = 0, carregat = 0;

  // Un calendari que ja ve de Todoist repetiria les tasques: d'entrada, amagat.
  const amagats = () => { try { return new Set(JSON.parse(localStorage.getItem(AMAGATS))); } catch { return new Set(); } };
  const desats = () => localStorage.getItem(AMAGATS) !== null;
  const amagat = (nom) => (desats() ? amagats().has(nom) : nom === 'Todoist');
  const veuTasques = () => !amagat('\u0000tasques');

  function index() {
    per = new Map();
    if (!d?.connectat) return;
    for (const a of d.actes) {
      const c = d.calendaris[a.c];
      if (amagat(c.nom)) continue;
      const tot = a.i.length === 10, i = tot ? null : new Date(a.i), f = tot ? null : new Date(a.f);
      const primer = tot ? a.i : clau(i), ultim = tot ? (a.f > a.i ? mou(a.f, -1) : a.i) : clau(new Date(Math.max(+i, f - 1)));
      const x = { ...a, tot, color: c.color, calendari: c.nom, inici: i, fi: f, primer, ultim };
      for (let q = primer, k = 0; q <= ultim && k < 400; q = mou(q, 1), k++) { if (!per.has(q)) per.set(q, []); per.get(q).push(x); }
    }
    const ordre = (a, q) => (a.tot || a.primer < q ? 0 : +a.inici);
    for (const [q, l] of per) l.sort((a, b) => ordre(a, q) - ordre(b, q));
  }
  const actes = (c) => per.get(c) ?? [];
  const pendents = (c) => (veuTasques() ? tasques.pendents().filter((t) => t.dia === c) : []);
  const quan = (a, c) => {
    if (a.tot) return a.primer === a.ultim ? 'Tot el dia' : `Tot el dia, fins ${[1, 11].includes(deClau(a.ultim).getDate()) ? 'a l’' : 'al '}${deClau(a.ultim).toLocaleDateString('ca-ES', { day: 'numeric', month: 'long' })}`;
    if (a.primer === a.ultim) return +a.inici === +a.fi ? hora(a.inici) : `${hora(a.inici)}–${hora(a.fi)}`;
    return c === a.primer ? `Des de les ${hora(a.inici)}` : c === a.ultim ? `Fins a les ${hora(a.fi)}` : 'Tot el dia';
  };
  function filaActe(a, c) {
    const li = el('li', 'acte'), t = el('span');
    if (c === avui() && !a.tot && a.fi < new Date()) li.classList.add('passat');
    li.style.setProperty('--c', a.color);
    t.append(el('b', '', a.t), el('small', '', [quan(a, c), a.l, a.calendari].filter(Boolean).join(' · ')));
    li.append(t); return li;
  }

  function graella() {
    const [y, m] = mes.split('-').map(Number), inici = new Date(y, m - 1, 1, 12);
    $('ca-mes').textContent = maj(inici.toLocaleDateString('ca-ES', { month: 'long', year: 'numeric' }).replace(/ del? /, ' '));
    inici.setDate(1 - (inici.getDay() + 6) % 7);
    const cel = ['dl', 'dt', 'dc', 'dj', 'dv', 'ds', 'dg'].map((l) => el('span', 'letra', l)), fi = new Date(y, m, 0).getDate();
    const setmanes = Math.ceil(((new Date(y, m - 1, 1).getDay() + 6) % 7 + fi) / 7);
    for (let k = 0; k < setmanes * 7; k++) {
      const q = clau(new Date(inici.getFullYear(), inici.getMonth(), inici.getDate() + k, 12)), a = actes(q), t = pendents(q);
      const b = el('button', [q.slice(0, 7) !== mes && 'altre', q === avui() && 'avui'].filter(Boolean).join(' '));
      b.setAttribute('aria-pressed', q === dia);
      b.setAttribute('aria-label', [nomDia(q), a.length && actesN(a.length), t.length && tasquesN(t.length)].filter(Boolean).join(', '));
      const l = el('span', 'marques'), tots = [...a.map((x) => [x.color, x.tot || x.primer < q ? '' : hora(x.inici), x.t, x.tot]), ...t.map((x) => [TODOIST, x.hora, x.net, false])];
      const n = tots.length > 3 ? 2 : 3;
      tots.slice(0, 4).forEach(([color, h, nom, ple], i) => {
        const s = el('span', `${ple ? 'ple' : ''}${i >= n ? ' sobra' : ''}`); s.style.setProperty('--c', color);
        if (h) s.append(el('em', '', h)); s.append(nom); l.append(s);
      });
      if (tots.length > n) l.append(el('small', '', `+${tots.length - n} més`));
      b.append(el('b', '', String(Number(q.slice(8)))), l);
      b.addEventListener('click', () => { dia = q; if (q.slice(0, 7) !== mes) mes = q.slice(0, 7); graella(); detall(); if (innerWidth <= 1240) $('ca-detall').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
      cel.push(b);
    }
    $('ca-dies').replaceChildren(...cel);
    const fora = d?.connectat && (mes < d.des.slice(0, 7) || mes >= d.fins.slice(0, 7));
    $('ca-fora').textContent = fora ? 'Aquest mes queda fora del que Google envia al hub: de 3 mesos enrere a un any vista.' : '';
  }
  function detall() {
    const a = actes(dia), t = pendents(dia);
    $('ca-dia').textContent = dia === avui() ? `Avui, ${nomDia(dia).toLowerCase()}` : nomDia(dia);
    const parts = [];
    if (a.length) { const ul = el('ul'); ul.append(...a.map((x) => filaActe(x, dia))); parts.push(ul); }
    if (t.length) { const ul = el('ul', 'ca-tasques'); ul.append(...t.map((x) => x.fila())); parts.push(el('h3', '', 'Tasques'), ul); }
    if (!parts.length) parts.push(el('p', 'gris', 'No hi ha res aquest dia.'));
    $('ca-llista').replaceChildren(...parts);
    $('ca-google').href = `https://calendar.google.com/calendar/r/day/${dia.split('-').map(Number).join('/')}`;
  }
  function filtres() {
    const boto = (id, nom, color) => {
      const b = el('button', '', nom); b.style.setProperty('--c', color); b.setAttribute('aria-pressed', !amagat(id));
      b.addEventListener('click', () => {
        const s = desats() ? amagats() : new Set(['Todoist']);
        if (!s.delete(id)) s.add(id);
        localStorage.setItem(AMAGATS, JSON.stringify([...s])); index(); tot();
      });
      return b;
    };
    $('ca-filtres').replaceChildren(...(d?.connectat ? d.calendaris.map((c) => boto(c.nom, c.nom, c.color)) : []), ...(tasques.connectat() ? [boto('\u0000tasques', 'Tasques de Todoist', TODOIST)] : []));
  }
  function inici() {
    const c = $('ra-cos'), q = avui();
    if (!d) return;
    if (!d.connectat) { c.replaceChildren(el('p', 'gris', 'Connecta el teu Google Calendar per veure aquí què tens avui.')); return; }
    const l = actes(q), ul = el('ul'); ul.append(...l.map((a) => filaActe(a, q)));
    // I el pròxim dia que comença alguna cosa.
    const nous = (k) => actes(k).filter((a) => a.primer === k), dema = [...per.keys()].filter((k) => k > q && nous(k).length).sort()[0], peu = el('p', 'gris');
    if (dema) { const x = nous(dema); peu.textContent = `${dema === mou(q, 1) ? 'Demà' : nomDia(dema)}: ${x.slice(0, 2).map((a) => a.t).join(', ')}${x.length > 2 ? ` i ${x.length - 2} més` : ''}.`; }
    c.replaceChildren(l.length ? ul : el('p', '', 'Avui no tens res al calendari.'), peu);
  }
  function tot() {
    if (!viu) return;
    filtres(); graella(); detall(); inici(); canvia();
  }
  function pinta() {
    dibuixa();
    if (d.connectat) $('ca-estat').textContent = `Última còpia de Google: ${new Date(d.rebut).toLocaleString('ca-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.`;
    index(); tot();
  }
  // En canviar de secció, el quadre de connectar i el peu només surten si toca.
  function dibuixa() {
    const fora = $('ca-detall').hidden;
    $('ca-connecta').hidden = fora || !d || d.connectat; $('ca-peu').hidden = fora || !d?.connectat;
  }
  async function carrega() {
    const meu = ++torn;
    try {
      const r = await pedir('GET', '/calendari');
      if (meu !== torn || !viu) return;
      d = r; carregat = Date.now(); pinta();
    } catch (e) {
      if (meu !== torn || !viu || caducada(e)) return;
      if (!d) $('ra-cos').replaceChildren(el('p', 'gris', 'No he pogut carregar el calendari. Recarrega la pàgina per tornar-ho a provar.'));
    }
  }

  const passa = (n) => { const [y, m] = mes.split('-').map(Number); mes = clau(new Date(y, m - 1 + n, 1, 12)).slice(0, 7); dia = mes === avui().slice(0, 7) ? avui() : `${mes}-01`; graella(); detall(); };
  $('ca-abans').addEventListener('click', () => passa(-1));
  $('ca-despres').addEventListener('click', () => passa(1));
  $('ca-avui').addEventListener('click', () => { dia = avui(); mes = dia.slice(0, 7); graella(); detall(); });

  const script = (c) => `// Envia el teu Google Calendar al hub. Només el llegeix: no hi canvia res.
const SERVIDOR = '${servidor}';
const CLAU = '${c}';

function connecta() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('envia').timeBased().everyHours(1).create();
  CalendarApp.getAllOwnedCalendars().slice(0, 15).forEach((c) => {
    try { ScriptApp.newTrigger('envia').forUserCalendar(c.getId()).onEventUpdated().create(); }
    catch (e) { console.log('Aquest calendari només s’actualitzarà cada hora: ' + c.getName()); }
  });
  envia();
}

function envia() {
  const ara = new Date(), zona = Session.getScriptTimeZone();
  const dia = (d) => Utilities.formatDate(d, zona, 'yyyy-MM-dd');
  const des = new Date(ara.getFullYear(), ara.getMonth() - 3, 1), fins = new Date(ara.getFullYear(), ara.getMonth() + 13, 1);
  const calendaris = CalendarApp.getAllCalendars().filter((c) => c.isSelected());
  const actes = [];
  calendaris.forEach((c, n) => c.getEvents(des, fins).forEach((e) => {
    if (e.getMyStatus() === CalendarApp.GuestStatus.NO) return;
    const tot = e.isAllDayEvent();
    actes.push({
      c: n, t: e.getTitle(), l: e.getLocation(),
      i: tot ? dia(e.getAllDayStartDate()) : e.getStartTime().toISOString(),
      f: tot ? dia(e.getAllDayEndDate()) : e.getEndTime().toISOString(),
    });
  }));
  const r = UrlFetchApp.fetch(SERVIDOR + '/calendari/script', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + CLAU },
    payload: JSON.stringify({ calendaris: calendaris.map((c) => ({ nom: c.getName(), color: c.getColor() })), actes: actes, des: dia(des), fins: dia(fins) }),
  });
  console.log('Enviat al hub: ' + r.getContentText());
}
`;
  $('ca-clau').addEventListener('click', async () => {
    try { $('gcal-script').value = script((await pedir('POST', '/calendari/clau')).clau); $('gcal').showModal(); }
    catch (e) { if (!caducada(e)) nota('No s’ha pogut crear la clau. Torna-ho a provar.'); }
  });
  $('gcal-copia').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('gcal-script').value); $('gcal-copia').textContent = 'Copiat'; }
    catch { $('gcal-script').select(); $('gcal-copia').textContent = 'Copia’l amb Ctrl+C'; }
  });
  $('gcal-tanca').addEventListener('click', () => $('gcal').close());
  $('gcal').addEventListener('close', () => { $('gcal-script').value = ''; $('gcal-copia').textContent = 'Copia l’script'; if (viu) carrega(); });
  $('ca-desconnecta').addEventListener('click', async () => {
    const b = $('ca-desconnecta');
    if (b.textContent === 'Desconnecta') { b.textContent = 'Sí, esborra’l del hub'; return; }
    b.textContent = 'Desconnecta';
    try { d = await pedir('DELETE', '/calendari'); pinta(); } catch (e) { if (!caducada(e)) nota('No s’ha pogut desconnectar. Torna-ho a provar.'); }
  });
  const refresca = () => { if (viu && !document.hidden && Date.now() - carregat > 60e3 && !$('gcal').open) carrega(); };
  document.addEventListener('visibilitychange', refresca);
  setInterval(refresca, 5 * 60e3);

  return {
    obre() { viu = true; dia = avui(); mes = dia.slice(0, 7); $('ra-cos').replaceChildren(el('p', 'gris', 'Carregant el calendari…')); graella(); detall(); carrega(); },
    dibuixa,
    tasques: () => { if (viu) tot(); },
    mostra(c) { dia = c; mes = c.slice(0, 7); graella(); detall(); },
    colors: (c) => [...new Set(actes(c).map((a) => a.color))].slice(0, 3),
    buida() {
      viu = false; torn++; d = null; per = new Map(); carregat = 0;
      if ($('gcal').open) $('gcal').close();
      for (const id of ['ca-dies', 'ca-llista', 'ca-filtres', 'ra-cos']) $(id).replaceChildren();
      for (const id of ['ca-mes', 'ca-dia', 'ca-estat', 'ca-fora']) $(id).textContent = '';
      $('ca-connecta').hidden = $('ca-peu').hidden = true;
    },
  };
}

// Secció Tasques i el resum de l'inici. Tot passa pel servidor del hub, que és qui parla amb Todoist.
function crearTasques({ pedir, caducada, nota, canvia }) {
  const $ = (id) => document.getElementById(id);
  const el = (tag, classe, text) => {
    const n = document.createElement(tag);
    if (classe) n.className = classe;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const svg = (tag, a = {}, text) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in a) n.setAttribute(k, a[k]);
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const icona = (nom) => { const s = svg('svg', { class: 'i', 'aria-hidden': 'true' }); s.append(svg('use', { href: `#i-${nom}` })); return s; };
  const clau = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const mes = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return clau(d); };
  const deClau = (c) => new Date(`${c}T12:00:00`);
  // Todoist dona "2027-01-05", una hora local, o una hora UTC acabada en Z.
  const quan = (t) => {
    if (!t.data) return { dia: null, hora: '' };
    if (t.data.length === 10) return { dia: t.data, hora: '' };
    const d = new Date(t.data);
    return { dia: clau(d), hora: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
  };
  const net = (text) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/(\*\*|__|`)(.+?)\1/g, '$2');
  const nomDia = (c) => {
    if (c === mes(0)) return 'Avui';
    if (c === mes(1)) return 'Demà';
    if (c === mes(-1)) return 'Ahir';
    const d = deClau(c), t = d.toLocaleDateString('ca-ES', { weekday: 'long', day: 'numeric', month: 'long', ...(c.slice(0, 4) !== mes(0).slice(0, 4) && { year: 'numeric' }) });
    return t[0].toUpperCase() + t.slice(1);
  };
  const ERRORS = {
    'todoist-clau': 'Todoist ja no accepta la clau. Torna-la a posar a la secció Tasques.',
    'todoist-no-hi-es': 'Aquesta tasca ja no és a Todoist.',
    'todoist-massa': 'Todoist demana esperar una mica. Torna-ho a provar d’aquí a uns minuts.',
    tasca: 'Revisa la data i l’hora.',
  };
  const motiu = (e) => ERRORS[e.datos?.error] ?? 'No he pogut parlar amb Todoist. Torna-ho a provar.';

  let d = null, vista = 'avui', editant = null, carregat = 0, torn = 0, tocada = false, viu = false;
  const enCurs = new Set(); // tasques que s'estan tancant: no han de reaparèixer

  async function carrega() {
    const meu = ++torn;
    try {
      const r = await pedir('GET', '/todoist');
      if (meu !== torn || !viu) return;
      d = r; carregat = Date.now(); pinta();
    } catch (e) {
      if (meu !== torn || !viu || caducada(e)) return;
      if (e.datos?.error === 'todoist-clau') { d = { connectat: false, avis: motiu(e) }; pinta(); return; }
      $('tq-estat').textContent = d?.connectat ? 'Sense connexió amb Todoist. El que veus pot no estar al dia.' : motiu(e);
      if (!d) { $('rt-cos').replaceChildren(el('p', 'gris', motiu(e))); document.body.classList.add('sense-tq'); $('tq-connecta').hidden = true; }
    }
  }

  const projecte = (id) => d.projectes.find((p) => p.id === id);
  const nomProjecte = (id) => { const p = projecte(id); return !p ? 'Altres' : p.entrada ? 'Entrada' : p.nom; };
  const ordena = (a, b) => (a.dia ?? '9').localeCompare(b.dia ?? '9') || (a.hora || '99').localeCompare(b.hora || '99') || b.prioritat - a.prioritat || a.ordre - b.ordre;
  const obertes = () => d.tasques.filter((t) => !enCurs.has(t.id)).map((t) => ({ ...t, ...quan(t) })).sort(ordena);
  const fetesPerDia = () => {
    const m = new Map();
    for (const f of d.fetes) { const c = clau(new Date(f.quan)); m.set(c, [...(m.get(c) ?? []), f]); }
    return m;
  };

  function fila(t, ambDia) {
    const li = el('li', `tasca p${t.prioritat}`), avui = mes(0);
    const fet = el('button', 'cercle'); fet.append(icona('hecho'));
    fet.setAttribute('aria-label', `Tanca: ${net(t.text)}`);
    fet.addEventListener('click', () => tanca(t, li));
    const obre = el('button', 'cos'), peu = el('small');
    const mare = t.mare && d.tasques.find((x) => x.id === t.mare);
    const tard = t.dia && t.dia < avui;
    const trossos = [ambDia && t.dia ? nomDia(t.dia) : '', t.hora, t.repeteix ? 'es repeteix' : '', nomProjecte(t.projecte), mare ? `dins de ${net(mare.text)}` : '', t.limit ? `límit: ${nomDia(t.limit).toLowerCase()}` : ''].filter(Boolean);
    peu.textContent = trossos.join(' · ');
    if (tard) peu.classList.add('baixa');
    obre.append(el('b', '', net(t.text)), peu);
    obre.addEventListener('click', () => obreFitxa(t));
    li.append(fet, obre);
    return li;
  }
  function grup(titol, llista, ambDia) {
    const g = el('div', 'tq-grup'), h = el('h3', '', titol), ul = el('ul');
    h.append(el('span', '', String(llista.length)));
    ul.append(...llista.map((t) => fila(t, ambDia))); g.append(h, ul);
    return g;
  }

  async function tanca(t, li) {
    if (enCurs.has(t.id)) return;
    enCurs.add(t.id); li.classList.add('feta');
    try {
      await pedir('POST', `/todoist/tasques/${t.id}/tanca`);
      if (t.repeteix) nota('Feta. Ja està programada per a la pròxima vegada.');
      else nota('Tasca feta.', { text: 'Desfés', fes: () => torna(t) });
    } catch (e) { if (!caducada(e)) nota(motiu(e)); else return; }
    await carrega(); enCurs.delete(t.id); if (viu && d) pinta();
  }
  async function torna(t) {
    try { await pedir('POST', `/todoist/tasques/${t.id}/obre`); nota('L’he tornat a obrir.'); }
    catch (e) { if (caducada(e)) return; nota(motiu(e)); }
    carrega();
  }

  function llista() {
    const o = obertes(), avui = mes(0), caixa = $('tq-llista'), grups = [];
    const buit = (text) => caixa.replaceChildren(el('p', 'gris tq-buit', text));
    if (vista === 'avui') {
      const tard = o.filter((t) => t.dia && t.dia < avui), ara = o.filter((t) => t.dia === avui);
      if (tard.length) grups.push(grup('Endarrerides', tard, true));
      if (ara.length) grups.push(grup('Avui', ara));
      if (!grups.length) return buit('No tens res pendent per avui.');
    } else if (vista === 'proximes') {
      const dies = new Map();
      for (const t of o) if (t.dia > avui) dies.set(t.dia, [...(dies.get(t.dia) ?? []), t]);
      for (const [c, l] of dies) grups.push(grup(nomDia(c), l));
      if (!grups.length) return buit('No hi ha tasques amb data a partir de demà.');
    } else {
      for (const p of d.projectes) { const l = o.filter((t) => t.projecte === p.id); if (l.length) grups.push(grup(nomProjecte(p.id), l, true)); }
      if (!grups.length) return buit('No tens cap tasca oberta.');
    }
    caixa.replaceChildren(...grups);
  }

  function grafic() {
    const caixa = $('tq-grafic'); caixa.replaceChildren();
    const w = caixa.clientWidth, h = 210, n = w < 480 ? 14 : 28;
    if (!w || !d?.connectat) return;
    const per = fetesPerDia(), dies = Array.from({ length: n }, (_, i) => mes(i - n + 1)), v = dies.map((c) => per.get(c)?.length ?? 0);
    const max = Math.max(5, d.marques.dia, ...v), pasY = [1, 2, 5, 10, 20, 50].find((p) => max / p <= 4) ?? 100, dalt = Math.ceil(max / pasY) * pasY;
    const e = 28, sup = 12, baix = 26, pas = (w - e) / n, Y = (x) => sup + (1 - x / dalt) * (h - sup - baix), ample = Math.min(22, pas - 4);
    const g = svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'group', 'aria-label': `Tasques tancades cada dia, últims ${n} dies` });
    for (let y = 0; y <= dalt; y += pasY) g.append(svg('line', { x1: e, x2: w, y1: Y(y), y2: Y(y), class: y ? 'reixa' : 'zero' }), svg('text', { x: e - 8, y: Y(y) + 4, 'text-anchor': 'end' }, y));
    const t = el('div', 'etiqueta'); t.hidden = true;
    dies.forEach((c, i) => {
      const cx = e + pas * (i + .5), dl = deClau(c).getDay() === 1;
      if (dl && cx > e + 14 && cx < w - 14) g.append(svg('text', { x: cx, y: h - 6, 'text-anchor': 'middle' }, deClau(c).toLocaleDateString('ca-ES', { day: 'numeric', month: 'numeric' })));
      const alt = Y(0) - Y(v[i]), q = Math.min(4, alt), a = cx - ample / 2, b = cx + ample / 2, y = Y(v[i]);
      const barra = v[i] ? svg('path', { class: 'barra-alta', d: `M${a} ${Y(0)}V${y + q}Q${a} ${y} ${a + q} ${y}H${b - q}Q${b} ${y} ${b} ${y + q}V${Y(0)}Z` }) : null;
      const zona = svg('rect', { x: cx - pas / 2, y: sup, width: pas, height: h - sup - baix, class: 'toc', tabindex: 0, role: 'img', 'aria-label': `${nomDia(c)}: ${v[i]}` });
      const mostra = () => {
        barra?.classList.add('viva'); t.replaceChildren(el('b', '', `${v[i]} ${v[i] === 1 ? 'feta' : 'fetes'}`), el('span', '', nomDia(c))); t.hidden = false;
        t.style.left = `${Math.max(0, Math.min(w - t.offsetWidth, cx - t.offsetWidth / 2))}px`; t.style.top = `${Math.max(0, y - t.offsetHeight - 8)}px`;
      };
      const treu = () => { barra?.classList.remove('viva'); t.hidden = true; };
      zona.addEventListener('pointerenter', mostra); zona.addEventListener('pointerleave', treu); zona.addEventListener('focus', mostra); zona.addEventListener('blur', treu);
      if (barra) g.append(barra);
      g.append(zona);
    });
    if (d.marques.dia && d.marques.dia <= dalt) g.append(svg('line', { x1: e, x2: w, y1: Y(d.marques.dia), y2: Y(d.marques.dia), class: 'meta' }));
    caixa.append(g, t);
  }

  function resum() {
    const per = fetesPerDia(), avui = per.get(mes(0))?.length ?? 0, m = d.marques;
    $('tq-avui').textContent = m.dia ? `${avui} de ${m.dia}` : String(avui);
    $('tq-avui-text').textContent = !m.dia ? 'tasques fetes avui' : avui >= m.dia ? 'Objectiu del dia aconseguit' : `Et ${m.dia - avui === 1 ? 'falta 1' : `falten ${m.dia - avui}`} per a l’objectiu del dia`;
    $('tq-barra').style.setProperty('--p', `${m.dia ? Math.min(100, avui / m.dia * 100) : 0}%`);
    const dada = (t, v) => { const x = el('div'); x.append(el('dt', '', t), el('dd', '', v)); return x; };
    const plural = (n, un, molts) => `${n} ${n === 1 ? un : molts}`;
    $('tq-dades').replaceChildren(
      dada('Aquesta setmana', m.setmana ? `${m.feta} de ${m.setmana}` : String(m.feta)),
      dada('Ratxa diària', plural(m.ratxaDies, 'dia', 'dies')), dada('Ratxa setmanal', plural(m.ratxaSetmanes, 'setmana', 'setmanes')),
      dada('Total tancades', m.total.toLocaleString('ca-ES')), dada('Karma', m.karma.toLocaleString('ca-ES')));

    const quatre = d.fetes.filter((f) => clau(new Date(f.quan)) > mes(-28)), pr = new Map();
    for (const f of quatre) pr.set(nomProjecte(f.projecte), (pr.get(nomProjecte(f.projecte)) ?? 0) + 1);
    const top = Math.max(1, ...pr.values());
    $('tq-grafic-text').textContent = !quatre.length && d.historial !== null ? 'Todoist no m’ha deixat llegir l’historial.'
      : `${quatre.length} en les últimes 4 setmanes. La línia marca l’objectiu del dia.${d.complet && clau(new Date(d.complet)) > mes(-27) ? ` Abans del ${deClau(clau(new Date(d.complet))).toLocaleDateString('ca-ES', { day: 'numeric', month: 'long' })} no hi surten les tasques que es repeteixen.` : ''}`;
    $('tq-projectes').replaceChildren(...[...pr].sort((a, b) => b[1] - a[1]).map(([nom, n]) => {
      const li = el('li'), b = el('i'); b.style.width = `${n / top * 100}%`;
      li.append(el('span', '', nom), el('b', 'num', String(n)), b); return li;
    }));
    const dies = [...per].slice(0, 10);
    $('tq-fetes').replaceChildren(...dies.map(([c, l]) => {
      const x = el('details'), s = el('summary'), ul = el('ul');
      s.append(el('span', '', nomDia(c)), el('b', 'num', String(l.length)));
      ul.append(...l.map((f) => { const li = el('li'); li.append(el('span', '', net(f.text) || 'Sense títol'), el('small', '', nomProjecte(f.projecte))); return li; }));
      x.append(s, ul); if (c === dies[0][0]) x.open = true; return x;
    }));
    if (!dies.length) $('tq-fetes').append(el('p', 'gris', 'Encara no n’hi ha cap.'));
  }

  function inici() {
    const c = $('rt-cos');
    if (!d.connectat) { c.replaceChildren(el('p', 'gris', 'Connecta Todoist per veure aquí el que et toca avui.')); return; }
    const avui = mes(0), l = obertes().filter((t) => t.dia && t.dia <= avui), per = fetesPerDia().get(avui)?.length ?? 0, ul = el('ul');
    ul.append(...l.slice(0, 5).map((t) => fila(t, t.dia < avui)));
    const peu = el('p', 'gris', [l.length > 5 ? `I ${l.length - 5} més.` : '', `Avui n’has tancat ${per}${d.marques.dia ? ` de ${d.marques.dia}` : ''}.`].filter(Boolean).join(' '));
    c.replaceChildren(l.length ? ul : el('p', '', 'No tens res pendent per avui.'), peu);
  }

  // Cada tasca tancada és experiència. Per passar del nivell n al següent en calen 5·n.
  const nivellDe = (xp) => { const n = Math.floor((1 + Math.sqrt(1 + 1.6 * xp)) / 2), base = 5 * n * (n - 1) / 2; return { n, dins: xp - base, cal: 5 * n }; };
  let nivellVist = null;
  function nivell() {
    $('nivell').hidden = !d.connectat || $('nivell').parentElement.querySelector('.saludo').hidden;
    if (!d.connectat) return;
    const v = nivellDe(d.marques.total), falta = v.cal - v.dins;
    if (nivellVist !== null && v.n > nivellVist) nota(`Has pujat al nivell ${v.n}!`);
    nivellVist = v.n;
    $('ni-titol').textContent = v.n; $('ni-barra').style.setProperty('--p', `${v.dins / v.cal * 100}%`);
    $('ni-falta').textContent = `${falta === 1 ? 'Falta 1 tasca' : `Falten ${falta} tasques`} per al nivell ${v.n + 1}. En portes ${d.marques.total.toLocaleString('ca-ES')}.`;

    const quans = [...d.antigues, ...d.fetes.map((f) => f.quan)].map((q) => new Date(q)), per = new Map(), setm = Array(7).fill(0), hores = Array(24).fill(0);
    for (const q of quans) { const c = clau(q); per.set(c, (per.get(c) ?? 0) + 1); setm[(q.getDay() + 6) % 7]++; hores[q.getHours()]++; }
    const fites = [];
    if (per.size) {
      const [millor, n] = [...per].reduce((a, b) => (b[1] > a[1] ? b : a));
      const sm = setm.indexOf(Math.max(...setm)), franja = hores.map((_, h) => hores[h] + hores[(h + 1) % 24]), h = franja.indexOf(Math.max(...franja));
      fites.push(['Dia rècord', `${n} tasques`, nomDia(millor)],
        ['El teu dia fort', ['Dilluns', 'Dimarts', 'Dimecres', 'Dijous', 'Divendres', 'Dissabte', 'Diumenge'][sm], `${Math.round(setm[sm] / quans.length * 100)} % del que tanques`],
        ['Hora punta', `De ${h} a ${(h + 2) % 24} h`, `${franja[h]} tasques tancades`]);
    }
    if (d.repetides[0]) fites.push(['La que més repeteixes', net(d.repetides[0].text), `${d.repetides[0].vegades} vegades`]);
    $('ni-fites').replaceChildren(...fites.map(([t, a, b]) => { const x = el('div'); x.append(el('dt', '', t), el('dd', '', a), el('dd', '', b)); return x; }));
    $('ni-nota').textContent = d.complet ? `Des del ${deClau(clau(new Date(d.complet))).toLocaleDateString('ca-ES', { day: 'numeric', month: 'long' })} hi surt tot. Abans, només les que no es repeteixen.` : '';
    mapa(per);
  }
  function mapa(per) {
    const caixa = $('ni-mapa'); caixa.replaceChildren();
    const w = caixa.clientWidth;
    if (!w || !per.size) return;
    const avui = deClau(mes(0)), primer = deClau([...per.keys()].sort()[0]), dl = (x) => { const y = new Date(x); y.setDate(y.getDate() - (y.getDay() + 6) % 7); return y; };
    const e = 28, totes = Math.round((dl(avui) - dl(primer)) / 6048e5) + 1, caben = Math.floor((w - e) / 20), n = Math.max(8, Math.min(totes, caben)), pas = Math.min(34, (w - e) / n), c = pas - 4, dalt = 20;
    const max = Math.max(...per.values()), g = svg('svg', { width: w, height: dalt + pas * 7, viewBox: `0 0 ${w} ${dalt + pas * 7}`, role: 'group', 'aria-label': 'Tasques tancades cada dia' });
    const t = el('div', 'etiqueta'); t.hidden = true;
    ['dl', 'dc', 'dv', 'dg'].forEach((x, k) => g.append(svg('text', { x: 0, y: dalt + pas * (k * 2 + .5) + 4 }, x)));
    const ini = dl(avui); ini.setDate(ini.getDate() - 7 * (n - 1));
    let mesVist = -1, ultim = -99;
    for (let k = 0; k < n * 7; k++) {
      const x = new Date(ini); x.setDate(ini.getDate() + k);
      if (x > avui) break;
      const q = clau(x), v = per.get(q) ?? 0, col = Math.floor(k / 7), px = e + col * pas, py = dalt + (k % 7) * pas;
      if (k % 7 === 0 && x.getMonth() !== mesVist) { mesVist = x.getMonth(); if (px - ultim > 34 && px < w - 24) { g.append(svg('text', { x: px, y: 11 }, x.toLocaleDateString('ca-ES', { month: 'short' }).replace('.', ''))); ultim = px; } }
      const cel = svg('rect', { x: px, y: py, width: c, height: c, rx: Math.min(6, c / 4), class: `q${v ? Math.min(4, Math.ceil(v / max * 4)) : 0}`, role: 'img', 'aria-label': `${nomDia(q)}: ${v}` });
      cel.addEventListener('pointerenter', () => {
        t.replaceChildren(el('b', '', `${v} ${v === 1 ? 'tasca' : 'tasques'}`), el('span', '', nomDia(q))); t.hidden = false;
        t.style.left = `${Math.max(0, Math.min(w - t.offsetWidth, px + c / 2 - t.offsetWidth / 2))}px`; t.style.top = `${py - t.offsetHeight - 6}px`;
      });
      cel.addEventListener('pointerleave', () => { t.hidden = true; });
      g.append(cel);
    }
    caixa.append(g, t);
  }

  function pinta() {
    document.body.classList.toggle('sense-tq', !d.connectat);
    $('tq-connecta').hidden = d.connectat;
    if (!d.connectat) { $('tq-clau-avis').textContent = d.avis ?? ''; inici(); nivell(); canvia(); return; }
    $('tq-estat').textContent = `Sincronitzat a les ${new Date(carregat).toLocaleTimeString('ca-ES', { hour: '2-digit', minute: '2-digit' })}.`;
    document.querySelectorAll('#tq-vistes button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.vista === vista));
    llista(); resum(); inici(); grafic(); nivell(); canvia();
  }

  // Fitxa per afegir i editar
  function obreFitxa(t, text = '') {
    editant = t ?? null; tocada = !t;
    const p = t?.projecte ?? d.projectes.find((x) => x.entrada)?.id;
    $('tasca-titol').textContent = t ? 'Edita la tasca' : 'Tasca nova';
    $('t-text').value = t?.text ?? text; $('t-nota').value = t?.nota ?? '';
    $('t-projecte').replaceChildren(...d.projectes.map((x) => { const o = el('option', '', nomProjecte(x.id)); o.value = x.id; o.selected = x.id === p; return o; }));
    $('t-prioritat').value = String(t?.prioritat ?? 1);
    $('t-dia').value = t ? t.dia ?? '' : mes(0); $('t-hora').value = t?.hora ?? ''; $('t-repeteix').value = '';
    // Canviar la data d'una tasca repetida en trencaria la repetició: això es fa a Todoist.
    $('t-quan').hidden = Boolean(t?.repeteix); $('t-fixa').hidden = !t?.repeteix;
    if (t?.repeteix) $('t-fixa-text').textContent = `Es repeteix (${t.repeteix}). La data es canvia a Todoist.`;
    $('t-obre').hidden = !t; if (t) $('t-obre').href = `https://app.todoist.com/app/task/${encodeURIComponent(t.id)}`;
    $('t-esborra').hidden = !t; $('t-esborra').textContent = 'Esborra'; $('tasca-avis').textContent = '';
    $('tasca').showModal(); $('t-text').focus();
  }
  async function envia(metode, ruta, cos) {
    const botons = $('tasca').querySelectorAll('button'); botons.forEach((b) => { b.disabled = true; });
    try { await pedir(metode, ruta, cos); $('tasca').close(); carrega(); return true; }
    catch (e) { if (!caducada(e)) { $('tasca-avis').textContent = motiu(e); if (e.datos?.error === 'todoist-no-hi-es') carrega(); } }
    finally { botons.forEach((b) => { b.disabled = false; }); }
  }
  for (const id of ['t-dia', 't-hora', 't-repeteix']) $(id).addEventListener('input', () => { tocada = true; });
  $('tasca-cancela').addEventListener('click', () => $('tasca').close());
  $('t-esborra').addEventListener('click', () => {
    if ($('t-esborra').textContent === 'Esborra') { $('t-esborra').textContent = 'Sí, esborra'; return; }
    envia('DELETE', `/todoist/tasques/${editant.id}`);
  });
  $('tasca-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('t-text').value.trim(), dia = $('t-dia').value, hora = $('t-hora').value, rep = $('t-repeteix').value;
    if (!text) { $('tasca-avis').textContent = 'Escriu la tasca.'; return; }
    if ((hora || rep) && !dia && tocada) { $('tasca-avis').textContent = 'Tria també el dia.'; return; }
    const cos = { text, nota: $('t-nota').value, prioritat: Number($('t-prioritat').value) };
    if (!editant || $('t-projecte').value !== editant.projecte) cos.projecte = $('t-projecte').value;
    if (tocada && !editant?.repeteix) { cos.data = dia || null; if (dia && hora) cos.hora = hora; if (dia && rep) cos.repeteix = rep; }
    if (await envia(editant ? 'PUT' : 'POST', `/todoist/tasques${editant ? `/${editant.id}` : ''}`, cos) && !editant) $('tq-nova').value = '';
  });

  $('tq-afegeix').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = $('tq-nova').value.trim(), b = $('tq-afegeix').querySelector('.fuerte');
    if (!text || b.disabled) { $('tq-nova').focus(); return; }
    const q = $('tq-quan').value; b.disabled = true;
    try {
      await pedir('POST', '/todoist/tasques', { text, prioritat: 1, data: q === '' ? null : mes(Number(q)) });
      $('tq-nova').value = ''; nota('Tasca afegida.'); carrega();
    } catch (x) { if (!caducada(x)) nota(motiu(x)); }
    b.disabled = false; $('tq-nova').focus();
  });
  $('tq-mes').addEventListener('click', () => obreFitxa(null, $('tq-nova').value.trim()));
  document.querySelectorAll('#tq-vistes button').forEach((b) => b.addEventListener('click', () => { vista = b.dataset.vista; if (d?.connectat) pinta(); }));

  // Connexió
  $('tq-clau-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const c = $('tq-clau').value.trim(), b = $('tq-clau-form').querySelector('button');
    if (!c) { $('tq-clau-avis').textContent = 'Enganxa la clau de Todoist.'; return; }
    b.disabled = true; $('tq-clau-avis').textContent = 'Connectant…';
    try { await pedir('PUT', '/todoist/clau', { clau: c }); $('tq-clau').value = ''; $('tq-clau-avis').textContent = ''; await carrega(); }
    catch (x) { if (!caducada(x)) $('tq-clau-avis').textContent = x.datos?.error === 'clau' ? 'Todoist no reconeix aquesta clau. Copia-la sencera i torna-ho a provar.' : motiu(x); }
    b.disabled = false;
  });
  $('tq-desconnecta').addEventListener('click', async () => {
    const b = $('tq-desconnecta');
    if (b.textContent === 'Desconnecta') { b.textContent = 'Sí, desconnecta i esborra l’historial del hub'; return; }
    b.textContent = 'Desconnecta';
    try { d = await pedir('DELETE', '/todoist/clau'); pinta(); } catch (e) { if (!caducada(e)) nota(motiu(e)); }
  });

  function dibuixa() { if (d) { grafic(); nivell(); } else $('nivell').hidden = true; }
  let amplada = 0;
  addEventListener('resize', () => { if (innerWidth !== amplada) { amplada = innerWidth; dibuixa(); } });
  const refresca = () => { if (viu && !document.hidden && Date.now() - carregat > 60e3 && !$('tasca').open) carrega(); };
  document.addEventListener('visibilitychange', refresca);
  setInterval(refresca, 5 * 60e3);

  return {
    obre() { viu = true; $('rt-cos').replaceChildren(el('p', 'gris', 'Carregant les tasques…')); carrega(); },
    dibuixa,
    connectat: () => Boolean(d?.connectat),
    // Per al calendari: les obertes amb data, i com pintar-ne la fila.
    pendents: () => (d?.connectat ? obertes().filter((t) => t.dia).map((t) => ({ dia: t.dia, hora: t.hora, net: net(t.text), fila: () => fila(t) })) : []),
    buida() {
      viu = false; torn++; d = null; carregat = 0; enCurs.clear(); nivellVist = null;
      if ($('tasca').open) $('tasca').close();
      for (const id of ['tq-llista', 'tq-dades', 'tq-projectes', 'tq-fetes', 'tq-grafic', 'ni-mapa', 'ni-fites', 'rt-cos', 't-projecte']) $(id).replaceChildren();
      for (const id of ['tq-avui', 'tq-avui-text', 'tq-grafic-text', 'tq-estat', 'ni-titol', 'ni-falta', 'ni-nota']) $(id).textContent = '';
      for (const id of ['tq-nova', 'tq-clau', 't-text', 't-nota']) $(id).value = '';
    },
  };
}

// Idees: notes lliures en targetes, com a Google Keep. Es desen soles al servidor privat.
function crearIdees({ pedir, caducada, nota }) {
  const $ = (id) => document.getElementById(id);
  const el = (tag, classe, text) => { const n = document.createElement(tag); if (classe) n.className = classe; if (text !== undefined) n.textContent = text; return n; };
  const icona = (nom) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', `#i-${nom}`); s.append(u); return s; };
  const COLORS = { blanc: 'Blanc', vermell: 'Vermell', taronja: 'Taronja', groc: 'Groc', verd: 'Verd', aigua: 'Aigua', blau: 'Blau', lila: 'Lila', rosa: 'Rosa', gris: 'Gris' };
  const VISTA = 'hub.idees-vista', SENSE_DESAR = 'hub.idees-sense-desar';
  let d = null, viu = false, vista = false, torn = 0, carregat = 0, pendents = 0, cua = Promise.resolve();
  let arxiu = false, ed = null, abans = null, espera = 0, columnes = 0;
  const buida = (x) => !x.titol.trim() && !x.text.trim();

  // Si una idea no es pot desar, es queda en aquest dispositiu fins que hi hagi connexió.
  const llegeix = () => { try { return JSON.parse(localStorage.getItem(SENSE_DESAR)) ?? {}; } catch { return {}; } };
  function recorda(x, cal) {
    const m = llegeix();
    if (cal) m[x.id] = { ...x }; else delete m[x.id];
    if (Object.keys(m).length) localStorage.setItem(SENSE_DESAR, JSON.stringify(m)); else localStorage.removeItem(SENSE_DESAR);
  }
  function envia(metode, x) {
    const copia = { ...x };
    pendents++;
    if (metode === 'PUT') recorda(copia, true); else recorda(copia, false);
    cua = cua.then(async () => {
      if (!viu) return;
      try {
        await pedir(metode, `/idees/${copia.id}`, metode === 'PUT' ? copia : undefined);
        const m = llegeix()[copia.id];
        if (metode === 'PUT' && m && m.canviada === copia.canviada) recorda(copia, false);
      } catch (e) {
        if (caducada(e)) return;
        if (metode === 'DELETE') { nota('No s’ha esborrat. Comprova la connexió.'); carregat = 0; return; }
        nota(e.status === 409 ? 'Ja hi ha 5.000 idees. Esborra’n alguna abans.' : 'Sense connexió amb el hub. La idea es queda en aquest dispositiu.', { text: 'Torna-ho a provar', fes: reenvia });
      }
    }).finally(() => { pendents--; if (!pendents) estat(); });
    estat();
  }
  const reenvia = () => Object.values(llegeix()).forEach((x) => envia('PUT', x));
  const desa = (x) => { x.canviada = Math.max(Date.now(), (x.canviada ?? 0) + 1); envia('PUT', x); };

  async function carrega() {
    const meu = ++torn;
    try {
      const r = await pedir('GET', '/idees');
      if (meu !== torn || !viu || pendents || ed) return;
      const locals = llegeix();
      d = r.idees.map((x) => locals[x.id] ?? x);
      for (const x of Object.values(locals)) if (!d.some((y) => y.id === x.id)) d.push(x);
      carregat = Date.now(); pinta();
    } catch (e) {
      if (meu !== torn || !viu || caducada(e)) return;
      if (!d) $('id-estat').textContent = 'No he pogut carregar les idees. Recarrega la pàgina per tornar-ho a provar.';
    }
  }
  const refresca = () => { if (viu && vista && !document.hidden && !pendents && !ed && Date.now() - carregat > 5e3) carrega(); };

  // Text amb els enllaços clicables.
  function ambEnllacos(text) {
    const p = el('p', 'id-text');
    let fi = 0;
    for (const m of text.matchAll(/https?:\/\/[^\s<>"]+/g)) {
      const url = m[0].replace(/[.,;:!?)\]»”’']+$/, '');
      p.append(text.slice(fi, m.index));
      const a = el('a', '', url); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      p.append(a); fi = m.index + url.length;
    }
    p.append(text.slice(fi));
    return p;
  }
  function boto(nom, text, fes, classe) {
    const b = el('button', classe); b.type = 'button'; b.title = text; b.setAttribute('aria-label', text); b.append(icona(nom));
    b.addEventListener('click', fes); return b;
  }
  function targeta(x) {
    const li = el('li', `c-${x.color}`), nom = x.titol || x.text.split('\n')[0].slice(0, 60);
    const obre = el('button', 'id-obre'); obre.type = 'button'; obre.setAttribute('aria-label', `Obre la idea: ${nom}`); obre.addEventListener('click', () => edita(x));
    li.append(obre);
    if (x.titol) li.append(el('h3', '', x.titol));
    if (x.text) li.append(ambEnllacos(x.text));
    const eines = el('div', 'id-eines');
    eines.append(boto('paperera', 'Esborra', () => esborra(x)), boto('arxiva', x.arxivada ? 'Treu de l’arxiu' : 'Arxiva', () => arxiva(x)),
      boto('fixa', x.fixada ? 'Deixa de fixar' : 'Fixa a dalt', () => fixa(x), x.fixada ? 'si' : ''));
    li.append(eines);
    return li;
  }

  const net = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function visibles() {
    const q = net($('id-cerca').value.trim());
    // En cercar, també surt el que és a l'arxiu.
    return d.filter((x) => (q ? net(`${x.titol}\n${x.text}`).includes(q) : x.arxivada === arxiu)).sort((a, b) => (b.creada ?? 0) - (a.creada ?? 0));
  }
  const quantes = () => (localStorage.getItem(VISTA) === 'llista' ? 1 : Math.max(innerWidth > 340 ? 2 : 1, Math.floor(($('id-graella').clientWidth + 12) / 252)));
  // Cada targeta va a la columna més curta, d'esquerra a dreta.
  function graella(titol, llista) {
    const s = el('section');
    if (titol) s.append(el('h3', 'id-grup', titol));
    const files = el('div', 'id-columnes'), cols = Array.from({ length: columnes }, () => el('ul'));
    files.append(...cols); s.append(files); $('id-graella').append(s);
    const alts = cols.map(() => 0);
    for (const x of llista) {
      const i = alts.indexOf(Math.min(...alts)), t = targeta(x);
      cols[i].append(t); alts[i] += t.offsetHeight + 12;
    }
  }
  function pinta() {
    if (!d || !vista) return;
    columnes = quantes();
    const v = visibles(), q = $('id-cerca').value.trim(), fixes = v.filter((x) => x.fixada && !x.arxivada), altres = v.filter((x) => !fixes.includes(x));
    $('id-graella').replaceChildren(); $('id-graella').classList.toggle('una', localStorage.getItem(VISTA) === 'llista');
    if (fixes.length) graella('Fixades', fixes);
    if (altres.length) graella(fixes.length ? 'Altres' : '', altres);
    $('id-buit').hidden = v.length > 0;
    $('id-buit').textContent = q ? `No hi ha cap idea amb «${q}».` : arxiu ? 'L’arxiu és buit. Aquí hi van les idees que no vols esborrar però tampoc tenir al davant.' : 'Encara no hi ha cap idea. Escriu-ne una aquí o digues-la a Claude en un xat.';
    $('id-arxiu').setAttribute('aria-pressed', arxiu); $('id-nova').hidden = arxiu;
    const una = localStorage.getItem(VISTA) === 'llista';
    $('id-vista').setAttribute('aria-label', una ? 'Mostra-les en graella' : 'Mostra-les en llista'); $('id-vista').title = $('id-vista').getAttribute('aria-label');
    $('id-vista').replaceChildren(icona(una ? 'inicio' : 'files'));
    estat();
  }
  function estat() {
    if (!d) return;
    const n = d.filter((x) => !x.arxivada).length;
    $('id-estat').textContent = Object.keys(llegeix()).length && !pendents ? 'Hi ha idees que encara no són al servidor.' : n === 1 ? '1 idea' : `${n} idees`;
    if (ed) $('id-desat').textContent = pendents ? 'Desant…' : ed.canviada ? `Editada ${new Date(ed.canviada).toLocaleString('ca-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Es desa sola.';
  }

  function fixa(x) { x.fixada = !x.fixada; if (x.fixada) x.arxivada = false; desa(x); pinta(); }
  function arxiva(x) {
    const era = { fixada: x.fixada, arxivada: x.arxivada };
    x.arxivada = !x.arxivada; x.fixada = false; desa(x); pinta();
    nota(x.arxivada ? 'Idea arxivada.' : 'Idea treta de l’arxiu.', { text: 'Desfés', fes: () => { const y = d?.find((z) => z.id === x.id); if (y) { Object.assign(y, era); desa(y); pinta(); } } });
  }
  function esborra(x, copia = { ...x }) {
    d.splice(d.indexOf(x), 1); envia('DELETE', x); pinta();
    nota('Idea esborrada.', { text: 'Desfés', fes: () => { if (d && !d.some((y) => y.id === copia.id)) { d.push(copia); desa(copia); pinta(); } } });
  }

  // Editor, per a idees noves i per canviar les que hi ha.
  const alt = () => { const t = $('ie-text'); t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
  function edita(x) {
    const nova = !x;
    ed = x ?? { id: crypto.randomUUID(), titol: '', text: '', color: 'blanc', fixada: false, arxivada: false, creada: Date.now() };
    abans = nova ? null : { ...ed };
    $('ie-titol').value = ed.titol; $('ie-text').value = ed.text;
    pintaEditor(); estat();
    $('idea').showModal(); alt();
    if (nova) $('ie-text').focus(); else $('ie-tanca').focus();
    $('idea').scrollTop = 0;
  }
  function pintaEditor() {
    $('idea').className = `c-${ed.color}`;
    $('ie-fixa').classList.toggle('si', ed.fixada); $('ie-fixa').setAttribute('aria-pressed', ed.fixada);
    const a = ed.arxivada ? 'Treu de l’arxiu' : 'Arxiva'; $('ie-arxiva').title = a; $('ie-arxiva').setAttribute('aria-label', a);
    $('ie-colors').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.color === ed.color));
  }
  function guarda() {
    clearTimeout(espera); espera = 0;
    if (!ed || buida(ed)) return;
    if (!d.includes(ed)) d.push(ed);
    desa(ed);
  }
  const canvia = () => { ed.titol = $('ie-titol').value.replace(/\n+/g, ' '); ed.text = $('ie-text').value; clearTimeout(espera); espera = setTimeout(guarda, 700); };
  $('ie-titol').addEventListener('input', canvia);
  $('ie-text').addEventListener('input', () => { canvia(); alt(); });
  $('ie-titol').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('ie-text').focus(); } });
  $('ie-fixa').addEventListener('click', () => { ed.fixada = !ed.fixada; if (ed.fixada) ed.arxivada = false; pintaEditor(); guarda(); });
  $('ie-colors').append(...Object.entries(COLORS).map(([c, nom]) => {
    const b = el('button', `c-${c}`); b.type = 'button'; b.dataset.color = c; b.title = nom; b.setAttribute('aria-label', nom);
    b.addEventListener('click', () => { ed.color = c; pintaEditor(); guarda(); }); return b;
  }));
  $('ie-arxiva').addEventListener('click', () => {
    const x = ed; tanca();
    if (d?.includes(x)) arxiva(x);
  });
  $('ie-esborra').addEventListener('click', () => {
    const x = ed; clearTimeout(espera); espera = 0; ed = null; $('idea').close();
    if (d?.includes(x)) esborra(x);
  });
  $('ie-tanca').addEventListener('click', () => tanca());
  $('idea').addEventListener('pointerdown', (e) => { if (e.target === $('idea')) { const m = $('idea').getBoundingClientRect(); if (e.clientX < m.left || e.clientX > m.right || e.clientY < m.top || e.clientY > m.bottom) tanca(); } });
  // No n'hi ha prou amb l'avís «close»: si la pàgina no es veu, el navegador el pot endarrerir.
  function tanca() {
    if ($('idea').open) $('idea').close();
    const x = ed, era = abans;
    if (!x || !d) { ed = null; return; }
    if (espera) guarda();
    ed = null;
    // Una idea que s'ha deixat en blanc no es guarda; es pot recuperar com era.
    if (buida(x) && d.includes(x)) { esborra(x, era && !buida(era) ? era : undefined); return; }
    pinta();
  }
  $('idea').addEventListener('close', () => { if (!$('idea').open) tanca(); });
  // En sortir de la pàgina, l'últim que has escrit no s'ha de perdre.
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (espera) guarda(); } else refresca(); });
  addEventListener('focus', refresca);
  addEventListener('online', () => { if (viu) reenvia(); });

  $('id-nova').addEventListener('click', () => { if (d) edita(null); });
  $('id-cerca').addEventListener('input', pinta);
  $('id-arxiu').addEventListener('click', () => { arxiu = !arxiu; $('id-cerca').value = ''; pinta(); });
  $('id-vista').addEventListener('click', () => { localStorage.setItem(VISTA, localStorage.getItem(VISTA) === 'llista' ? 'graella' : 'llista'); pinta(); });
  addEventListener('resize', () => { if (vista && d && !ed && quantes() !== columnes) pinta(); });

  return {
    obre() { viu = true; carrega(); reenvia(); },
    dibuixa(v) {
      vista = v === 'idees';
      if (!vista) return;
      if (d) { pinta(); refresca(); } else $('id-estat').textContent = 'Carregant…';
    },
    buida() {
      if (espera && ed && !buida(ed)) recorda({ ...ed, canviada: Date.now() }, true);
      clearTimeout(espera); espera = 0; ed = null; viu = false; vista = false; torn++; d = null; carregat = 0; arxiu = false;
      if ($('idea').open) $('idea').close();
      $('id-graella').replaceChildren(); $('id-buit').hidden = true;
      $('id-cerca').value = $('ie-titol').value = $('ie-text').value = $('id-estat').textContent = '';
    },
  };
}

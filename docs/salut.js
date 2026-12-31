// «Com estic» a l'inici: pes, greix, múscul, força i fotos que arriben d'Ergon.
function crearSalut({ pedir, caducada, nota }) {
  const $ = (id) => document.getElementById(id);
  const el = (tag, classe, text) => { const n = document.createElement(tag); if (classe) n.className = classe; if (text !== undefined) n.textContent = text; return n; };
  const svg = (tag, a = {}, text) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) n.setAttribute(k, a[k]); if (text !== undefined) n.textContent = text; return n; };
  const num = (v, d = 1) => v.toLocaleString('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
  const signe = (v) => { const r = Math.round(v * 10) / 10; return r === 0 ? 'igual' : `${r > 0 ? '+' : '−'}${num(Math.abs(r))}`; };
  const data = (d) => new Date(`${d}T12:00:00`);
  const dia = (d, any) => data(d).toLocaleDateString('ca-ES', { day: 'numeric', month: 'long', ...(any && { year: 'numeric' }) });
  const mesAny = (d) => data(d).toLocaleDateString('ca-ES', { month: 'long', year: 'numeric' });
  const MESURES = { weight: ['Pes', 'kg', 'rojo'], bodyFat: ['Greix', '%', 'groc'], muscleMass: ['Múscul', 'kg', 'lila'], waist: ['Cintura', 'cm', 'cel'] };
  const AMAGA = 'hub.fotos-amagades';
  let d = null, tria = 'weight', viu = false, torn = 0, urls = new Map(), index = 0;

  const serie = (k) => d.mesures.filter((m) => m[k] !== undefined).map((m) => ({ data: m.data, v: m[k] }));

  function targetes() {
    $('sa-mesures').replaceChildren(...Object.entries(MESURES).filter(([k]) => serie(k).length).map(([k, [nom, unitat, color]]) => {
      const s = serie(k), u = s.at(-1), a = s.at(-2), b = el('button', color);
      b.setAttribute('aria-pressed', k === tria);
      const v = el('strong', '', num(u.v)); v.append(el('span', '', ` ${unitat}`));
      const c = a ? signe(u.v - a.v) : '';
      b.append(el('span', '', nom), v, el('small', '', a ? (c === 'igual' ? 'Igual que abans' : `${c} des ${/^[ao]/.test(mes(a.data)) ? 'd’' : 'de '}${mes(a.data)}`) : 'Primera mesura'));
      b.addEventListener('click', () => { tria = k; targetes(); grafic(); });
      return b;
    }));
  }
  const mes = (x) => data(x).toLocaleDateString('ca-ES', { month: 'long' });

  function grafic() {
    const caixa = $('sa-grafic'); caixa.replaceChildren();
    if (!d?.connectat) return;
    const s = serie(tria), w = caixa.clientWidth, h = 200, unitat = MESURES[tria][1];
    if (!w || s.length < 2) return;
    const t0 = data(s[0].data), t1 = data(s.at(-1).data), vs = s.map((x) => x.v), brut = (Math.max(...vs) - Math.min(...vs) || 1) / 3;
    const p = 10 ** Math.floor(Math.log10(brut)), pas = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= brut);
    const min = Math.floor(Math.min(...vs) / pas) * pas, max = Math.ceil(Math.max(...vs) / pas) * pas;
    const e = 40, dr = 10, dalt = 12, baix = 26, X = (x) => e + (data(x.data) - t0) / (t1 - t0) * (w - e - dr), Y = (v) => dalt + (max - v) / (max - min) * (h - dalt - baix);
    const g = svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': `${MESURES[tria][0]}: de ${num(s[0].v)} ${unitat} el ${dia(s[0].data, true)} a ${num(s.at(-1).v)} ${unitat} el ${dia(s.at(-1).data, true)}` });
    for (let v = min; v <= max + pas / 2; v += pas) g.append(svg('line', { x1: e, x2: w - dr, y1: Y(v), y2: Y(v), class: 'reixa' }), svg('text', { x: e - 8, y: Y(v) + 4, 'text-anchor': 'end' }, num(v, pas < 1 ? 1 : 0)));
    const curt = (x) => `${data(x).toLocaleDateString('ca-ES', { month: 'short' }).replace('.', '')} ${x.slice(2, 4)}`;
    let ultim = -99;
    for (const x of s) if (X(x) - ultim > 70 && X(x) < w - 24) { g.append(svg('text', { x: X(x), y: h - 5, 'text-anchor': X(x) < e + 20 ? 'start' : 'middle' }, curt(x.data))); ultim = X(x); }
    g.append(svg('path', { class: 'linia', d: s.map((x, i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(x.v).toFixed(1)}`).join('') }));
    for (const x of s) g.append(svg('circle', { cx: X(x), cy: Y(x.v), r: 4, class: 'punt' }));
    const fil = svg('line', { y1: dalt, y2: h - baix, class: 'fil' }); fil.style.display = 'none'; g.append(fil);
    const t = el('div', 'etiqueta'); t.hidden = true; caixa.append(g, t);
    g.addEventListener('pointermove', (ev) => {
      const px = ev.clientX - g.getBoundingClientRect().left, x = s.reduce((a, b) => (Math.abs(X(b) - px) < Math.abs(X(a) - px) ? b : a));
      fil.setAttribute('x1', X(x)); fil.setAttribute('x2', X(x)); fil.style.display = '';
      t.replaceChildren(el('b', '', `${num(x.v)} ${unitat}`), el('span', '', dia(x.data, true))); t.hidden = false;
      t.style.left = `${Math.max(0, Math.min(w - t.offsetWidth, X(x) - t.offsetWidth / 2))}px`; t.style.top = `${Math.max(0, Y(x.v) - t.offsetHeight - 12)}px`;
    });
    g.addEventListener('pointerleave', () => { t.hidden = true; fil.style.display = 'none'; });
  }

  function forca() {
    const f = d.forca; $('sa-forca').hidden = !f;
    if (!f) return;
    $('sa-rang').textContent = f.rang;
    $('sa-punts').textContent = `${f.punts} de ${f.max} punts`;
    $('sa-parts').replaceChildren(...['Constància', 'Progressió', 'Rècords'].map((n, i) => {
      const [v, m] = f.parts[i] ?? [0, 0], li = el('li'), b = el('span', 'pips');
      b.setAttribute('role', 'img'); b.setAttribute('aria-label', `${v} de ${m}`);
      for (let k = 0; k < m; k++) b.append(el('i', k < v ? 'si' : ''));
      li.append(el('span', '', n), b); return li;
    }));
    $('sa-progres').replaceChildren(...f.progres.slice(0, 4).map((x) => {
      const li = el('li'), t = el('span', '', x.nom);
      if (x.record) t.append(el('em', '', 'Rècord'));
      li.append(t, el('b', 'num', `${num(x.ara, x.ara % 1 ? 1 : 0)} kg`), el('small', 'num', signe(x.ara - x.abans))); return li;
    }));
    $('sa-gimnas').textContent = `Pes màxim estimat per a una repetició, comparat amb l’última vegada.${f.ultima ? ` Últim entrenament apuntat: ${dia(f.ultima)}.` : ''}`;
  }

  const amagades = () => localStorage.getItem(AMAGA) === '1';
  async function url(id) {
    if (!urls.has(id)) urls.set(id, pedir('GET', `/ergon/foto/${id}`).then((b) => URL.createObjectURL(b)));
    try { return await urls.get(id); } catch (e) { urls.delete(id); throw e; }
  }
  async function foto() {
    const f = d.fotos[index], meu = ++torn;
    if (!f || amagades()) return;
    const prop = serie('weight').reduce((a, b) => (a && Math.abs(data(a.data) - data(f.data)) <= Math.abs(data(b.data) - data(f.data)) ? a : b), null);
    const aPop = prop && Math.abs(data(prop.data) - data(f.data)) < 31 * 864e5;
    const quan = f.aprox ? `Cap al ${mesAny(f.data)}`.replace(/^Cap al (a|o)/, 'Cap a l’$1') : dia(f.data, true);
    $('sa-data').textContent = quan; $('sa-pes').textContent = aPop ? `${num(prop.v)} kg` : '';
    $('sa-tira').setAttribute('aria-valuetext', quan);
    $('sa-abans').disabled = index === 0; $('sa-despres').disabled = index === d.fotos.length - 1;
    try {
      const u = await url(f.id);
      if (meu !== torn || !viu) return;
      $('sa-foto').src = u; $('sa-foto').alt = `Foto teva, ${quan}`;
      for (const k of [index - 1, index + 1]) if (d.fotos[k]) url(d.fotos[k].id).catch(() => {});
    } catch (e) { if (meu === torn && !caducada(e)) $('sa-data').textContent = 'No he pogut carregar la foto.'; }
  }
  function fotos() {
    const hi = d.fotos.length > 0;
    $('sa-fotos').hidden = !hi; $('sa-cos').classList.toggle('sense-fotos', !hi);
    if (!hi) return;
    $('sa-marc').hidden = amagades(); $('sa-amaga').textContent = amagades() ? 'Mostra les fotos' : 'Amaga les fotos';
    $('sa-tira').max = d.fotos.length - 1; $('sa-tira').value = index; foto();
  }
  function mou(i) { index = Math.max(0, Math.min(d.fotos.length - 1, i)); $('sa-tira').value = index; foto(); }
  $('sa-tira').addEventListener('input', () => mou(Number($('sa-tira').value)));
  $('sa-abans').addEventListener('click', () => mou(index - 1));
  $('sa-despres').addEventListener('click', () => mou(index + 1));
  $('sa-amaga').addEventListener('click', () => { localStorage.setItem(AMAGA, amagades() ? '0' : '1'); fotos(); });

  function pinta() {
    $('sa-cos').hidden = !d.connectat; $('sa-connecta').hidden = d.connectat; $('sa-peu').hidden = !d.connectat;
    if (!d.connectat) return;
    const u = d.mesures.at(-1);
    $('sa-estat').textContent = `${u ? `Última revisió: ${dia(u.data)}. ` : ''}Ergon enviat el ${new Date(d.rebut).toLocaleString('ca-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.`;
    if (!serie(tria).length) tria = Object.keys(MESURES).find((k) => serie(k).length) ?? 'weight';
    targetes(); forca(); fotos(); grafic();
  }
  async function carrega() {
    try {
      const r = await pedir('GET', '/ergon');
      if (!viu) return;
      d = r; index = Math.max(0, d.fotos.length - 1); pinta();
    } catch (e) { if (viu && !caducada(e)) { $('sa-peu').hidden = false; $('sa-estat').textContent = 'No he pogut carregar les dades d’Ergon.'; } }
  }

  // Connexió: el programa del PC envia les dades amb una clau pròpia.
  $('sa-clau').addEventListener('click', async () => {
    try { $('ergon-clau').value = (await pedir('POST', '/ergon/clau')).clau; $('ergon').showModal(); }
    catch (e) { if (!caducada(e)) nota('No s’ha pogut crear la clau. Torna-ho a provar.'); }
  });
  $('ergon-copia').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('ergon-clau').value); $('ergon-copia').textContent = 'Copiada'; }
    catch { $('ergon-clau').select(); $('ergon-copia').textContent = 'Copia-la amb Ctrl+C'; }
  });
  $('ergon-tanca').addEventListener('click', () => $('ergon').close());
  $('ergon').addEventListener('close', () => { $('ergon-clau').value = ''; $('ergon-copia').textContent = 'Copia la clau'; if (viu) carrega(); });
  $('sa-desconnecta').addEventListener('click', async () => {
    const b = $('sa-desconnecta');
    if (b.textContent === 'Desconnecta') { b.textContent = 'Sí, esborra les dades i les fotos del hub'; return; }
    b.textContent = 'Desconnecta';
    try { d = await pedir('DELETE', '/ergon'); neteja(); pinta(); } catch (e) { if (!caducada(e)) nota('No s’ha pogut desconnectar. Torna-ho a provar.'); }
  });

  function neteja() {
    for (const u of urls.values()) u.then((x) => URL.revokeObjectURL(x), () => {});
    urls = new Map(); torn++; $('sa-foto').removeAttribute('src'); $('sa-foto').alt = '';
  }
  let amplada = 0;
  addEventListener('resize', () => { if (innerWidth !== amplada) { amplada = innerWidth; grafic(); } });
  return {
    obre() { viu = true; carrega(); }, dibuixa: grafic,
    buida() {
      viu = false; d = null; neteja();
      if ($('ergon').open) $('ergon').close();
      for (const id of ['sa-mesures', 'sa-grafic', 'sa-parts', 'sa-progres']) $(id).replaceChildren();
      for (const id of ['sa-data', 'sa-pes', 'sa-rang', 'sa-punts', 'sa-gimnas', 'sa-estat']) $(id).textContent = '';
      for (const id of ['sa-cos', 'sa-peu', 'sa-connecta']) $(id).hidden = true;
    },
  };
}

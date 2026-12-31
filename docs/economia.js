// Secció Economia i el resum de l'inici. Cap import ni nom viu en aquest codi: tot ve del servidor.
function crearEconomia({ pedir, caducada, nota, servidor }) {
  const $ = (id) => document.getElementById(id);
  const euro = new Intl.NumberFormat('ca-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
  const eur = (n) => euro.format(Math.round(n) || 0);
  const signe = (n) => (Math.round(n) > 0 ? '+' : '') + eur(n);
  const curt = (n) => (Math.abs(n) >= 1000 ? `${(n / 1000).toLocaleString('ca-ES', { maximumFractionDigits: 1 })}k` : String(Math.round(n)));
  const data = (m) => new Date(Number(m.slice(0, 4)), Number(m.slice(5)) - 1, 1);
  const nomMes = (m, llarg) => data(m).toLocaleDateString('ca-ES', { month: llarg ? 'long' : 'short' }).replace('.', '');
  const mesAny = (m) => `${nomMes(m, true)} ${m.slice(0, 4)}`;
  const de = (m) => (/^[ao]/.test(nomMes(m, true)) ? 'd’' : 'de ') + nomMes(m, true);
  const COLORS = ['c1', 'c2', 'c3', 'c4'];
  let dades = null, r = null, any = null, mode = 'sense', editant = null;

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
  // Escala amb passos rodons (1, 2, 2,5 o 5 per potència de deu)
  function escala(min, max, passos) {
    const brut = (max - min || 1) / passos, p = 10 ** Math.floor(Math.log10(brut));
    const pas = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= brut);
    const a = Math.floor(min / pas) * pas, b = Math.ceil(max / pas) * pas, marques = [];
    for (let v = a; v <= b + pas / 2; v += pas) marques.push(v);
    return { a, b, marques };
  }
  function etiqueta(caixa) {
    const t = el('div', 'etiqueta'); t.hidden = true; caixa.append(t);
    return {
      mostra(x, y, valor, ...linies) {
        t.replaceChildren(el('b', '', valor), ...linies.filter(Boolean).map((l) => el('span', '', l)));
        t.hidden = false;
        t.style.left = `${Math.max(0, Math.min(caixa.clientWidth - t.offsetWidth, x - t.offsetWidth / 2))}px`;
        t.style.top = `${Math.max(0, y - t.offsetHeight - 12)}px`;
      },
      amaga() { t.hidden = true; },
    };
  }

  function linia(caixa, petita) {
    caixa.replaceChildren();
    const m = r.mesos, w = caixa.clientWidth, h = petita ? 90 : 260;
    if (!w || m.length < 2) return;
    const num = (x) => Number(x.slice(0, 4)) * 12 + Number(x.slice(5));
    const e = petita ? 4 : 44, d = petita ? 6 : 12, dalt = petita ? 8 : 26, baix = petita ? 6 : 28;
    const max = Math.max(...m.map((x) => x.total)), min = petita ? Math.min(...m.map((x) => x.total)) * .8 : 0;
    const s = petita ? { a: min, b: max } : escala(min, max, 4);
    const X = (x) => e + (num(x.mes) - num(m[0].mes)) / (num(m.at(-1).mes) - num(m[0].mes)) * (w - e - d);
    const Y = (v) => dalt + (s.b - v) / (s.b - s.a) * (h - dalt - baix);
    const g = svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': `Evolució del patrimoni, de ${mesAny(m[0].mes)} a ${mesAny(m.at(-1).mes)}` });
    if (!petita) {
      for (const v of s.marques) g.append(svg('line', { x1: e, x2: w - d, y1: Y(v), y2: Y(v), class: 'reixa' }), svg('text', { x: e - 8, y: Y(v) + 4, 'text-anchor': 'end' }, curt(v)));
      let ultim = -99;
      m.forEach((x) => { if (X(x) - ultim > 62 && X(x) < w - 26) { g.append(svg('text', { x: X(x), y: h - 6, 'text-anchor': X(x) < e + 20 ? 'start' : 'middle' }, `${nomMes(x.mes)} ${x.mes.slice(2, 4)}`)); ultim = X(x); } });
    }
    // On entra un titular nou la línia es talla: el salt no és estalvi.
    const trams = [[]];
    m.forEach((x, i) => { if (i && !x.comparable) trams.push([]); trams.at(-1).push(x); });
    for (const t of trams) {
      const c = t.map((x, i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(x.total).toFixed(1)}`).join('');
      g.append(svg('path', { d: `${c}L${X(t.at(-1)).toFixed(1)} ${Y(s.a)}L${X(t[0]).toFixed(1)} ${Y(s.a)}Z`, class: 'area' }), svg('path', { d: c, class: 'linia' }));
    }
    const u = m.at(-1);
    g.append(svg('circle', { cx: X(u), cy: Y(u.total), r: petita ? 4 : 5, class: 'punt' }));
    if (!petita) {
      m.forEach((x, i) => {
        if (!i || x.comparable) return;
        const dreta = X(x) < w * .55;
        g.append(svg('line', { x1: X(x), x2: X(x), y1: dalt - 6, y2: h - baix, class: 'tall' }),
          svg('text', { x: X(x) + (dreta ? 6 : -6), y: 14, 'text-anchor': dreta ? 'start' : 'end', class: 'fort' }, 'Comptes nous'));
      });
      const fil = svg('line', { y1: dalt, y2: h - baix, class: 'fil' }), punt = svg('circle', { r: 5, class: 'punt' });
      fil.style.display = punt.style.display = 'none'; g.append(fil, punt);
      caixa.append(g);
      const t = etiqueta(caixa);
      const treu = () => { t.amaga(); fil.style.display = punt.style.display = 'none'; };
      g.addEventListener('pointermove', (ev) => {
        const px = ev.clientX - g.getBoundingClientRect().left;
        const x = m.reduce((a, b) => (Math.abs(X(b) - px) < Math.abs(X(a) - px) ? b : a));
        fil.setAttribute('x1', X(x)); fil.setAttribute('x2', X(x)); punt.setAttribute('cx', X(x)); punt.setAttribute('cy', Y(x.total));
        fil.style.display = punt.style.display = '';
        t.mostra(X(x), Y(x.total), eur(x.total), mesAny(x.mes));
      });
      g.addEventListener('pointerleave', treu);
    } else caixa.append(g);
  }

  const valor = (x) => (mode === 'sense' ? x.sense : x.canvi);
  function barres() {
    const caixa = $('eco-barres'); caixa.replaceChildren();
    const w = caixa.clientWidth, h = 270, m = r.mesos.filter((x) => x.mes.startsWith(any));
    if (!w || !m.length) return;
    const vals = m.filter((x) => x.comparable).map(valor);
    const s = escala(Math.min(0, ...vals), Math.max(0, ...vals), 4), e = 44, dalt = 14, baix = 28, pas = (w - e) / 12;
    const Y = (v) => dalt + (s.b - v) / (s.b - s.a) * (h - dalt - baix);
    const g = svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'group', 'aria-label': `Canvi de cada mes del ${any}` });
    for (const v of s.marques) g.append(svg('line', { x1: e, x2: w, y1: Y(v), y2: Y(v), class: Math.abs(v) < 1e-6 ? 'zero' : 'reixa' }), svg('text', { x: e - 8, y: Y(v) + 4, 'text-anchor': 'end' }, curt(v)));
    const t = etiqueta(caixa), ample = Math.min(26, pas - 6);
    for (let k = 0; k < 12; k++) {
      const clau = `${any}-${String(k + 1).padStart(2, '0')}`, x = m.find((q) => q.mes === clau), cx = e + pas * (k + .5);
      g.append(svg('text', { x: cx, y: h - 6, 'text-anchor': 'middle' }, pas < 34 ? nomMes(clau)[0].toUpperCase() : nomMes(clau)));
      if (!x || !x.comparable) continue;
      const v = valor(x), y0 = Y(0), y1 = Y(v), alt = Math.max(2, Math.abs(y1 - y0)), q = Math.min(4, alt), a = cx - ample / 2, b = cx + ample / 2, d = v < 0 ? 1 : -1;
      const forma = svg('path', { class: v < 0 ? 'barra-baixa' : 'barra-alta', d: `M${a} ${y0}V${y0 + d * (alt - q)}Q${a} ${y0 + d * alt} ${a + q} ${y0 + d * alt}H${b - q}Q${b} ${y0 + d * alt} ${b} ${y0 + d * (alt - q)}V${y0}Z` });
      const zona = svg('rect', { x: cx - pas / 2, y: dalt, width: pas, height: h - dalt - baix, class: 'toc', tabindex: 0, role: 'img', 'aria-label': `${mesAny(clau)}: ${signe(v)}` });
      const mostra = () => { forma.classList.add('viva'); t.mostra(cx, Math.min(y0, y1), signe(v), mesAny(clau), x.durada > 1 ? `Inclou ${x.durada} mesos` : ''); };
      const treu = () => { forma.classList.remove('viva'); t.amaga(); };
      zona.addEventListener('pointerenter', mostra); zona.addEventListener('pointerleave', treu); zona.addEventListener('focus', mostra); zona.addEventListener('blur', treu);
      g.append(forma, zona);
    }
    caixa.prepend(g);
  }

  function resumAny() {
    const a = r.anys.find((x) => x.any === any), n = r.mesos.filter((x) => x.mes.startsWith(any));
    $('eco-any-titol').textContent = mode === 'sense' ? `Estalvi del ${any}, sense la casa` : `Canvi del ${any}, amb tot`;
    const v = a ? (mode === 'sense' ? a.sense : a.real) : 0;
    $('eco-any-xifra').textContent = a?.mesos ? signe(v) : 'Sense dades';
    $('eco-any-xifra').classList.toggle('baixa', v < 0);
    $('eco-any-text').textContent = a?.mesos ? `${signe(v / a.mesos)} al mes de mitjana` : '';
    const files = a?.mesos ? [['Amb tot', signe(a.real)], ['Pagat per la casa', eur(a.sense - a.real)], ['Mesos comptats', `${a.mesos} de 12`]] : [];
    $('eco-any-dades').replaceChildren(...files.map(([k, q]) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', q)); return d; }));
    $('eco-any-nota').textContent = a?.fora.length ? `No hi compta ${a.fora.map(mesAny).join(' ni ')}: s’hi van sumar comptes nous i el salt no és estalvi. Fins llavors només hi consten els comptes de ${a.abans.join(' i ')}.` : '';
    $('eco-taula').replaceChildren(...n.slice().reverse().map((x) => {
      const t = el('tr'); t.append(el('td', '', nomMes(x.mes, true)), el('td', '', eur(x.total)), el('td', '', x.comparable ? signe(valor(x)) : '—')); return t;
    }));
  }

  function comptes() {
    const u = r.mesos.at(-1), abans = r.mesos.at(-2), grups = new Map();
    dades.comptes.forEach((c, i) => { if (u.saldos[i]) { const k = r.titulars[i] ?? 'Altres'; grups.set(k, [...(grups.get(k) ?? []), i]); } });
    const ordre = [...new Set(r.titulars.map((t) => t ?? 'Altres'))]; // el color segueix el titular
    const color = (k) => COLORS[Math.min(3, ordre.indexOf(k))];
    const suma = (l) => l.reduce((a, i) => a + u.saldos[i], 0);
    $('eco-barra').replaceChildren(...[...grups].map(([k, l]) => { const s = el('i', color(k)); s.style.flexGrow = Math.max(0, suma(l)); return s; }));
    $('eco-comptes').replaceChildren(...[...grups].map(([k, l]) => {
      const g = el('div', 'grup'), t = el('h3'), ul = el('ul');
      t.append(el('i', color(k)), el('span', '', k.length > 3 && k !== 'Altres' ? k[0] + k.slice(1).toLowerCase() : k), el('b', '', eur(suma(l))));
      ul.append(...l.map((i) => {
        const li = el('li'), d = u.saldos[i] - (abans?.saldos[i] ?? 0);
        li.append(el('span', '', dades.comptes[i]), el('small', '', abans ? (Math.round(d) ? signe(d) : 'igual') : ''), el('span', 'num', eur(u.saldos[i])));
        return li;
      }));
      g.append(t, ul); return g;
    }));
  }

  function extres() {
    $('eco-extres').replaceChildren(...dades.extres.map((x) => {
      const li = el('li'), b = el('button'), t = el('span');
      t.append(el('b', '', x.concepte), el('small', '', x.recurrent ? `Cada mes des ${de(x.mes)} del ${x.mes.slice(0, 4)}` : mesAny(x.mes)));
      b.append(t, el('span', 'num', x.import < 0 ? `+${eur(-x.import)}` : eur(x.import)));
      b.addEventListener('click', () => obreExtra(x)); li.append(b); return li;
    }));
    if (!dades.extres.length) $('eco-extres').append(el('li', 'gris', 'Encara no n’hi ha cap.'));
  }

  const avui = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const tant = (n, d = 1) => `${n.toLocaleString('ca-ES', { minimumFractionDigits: d, maximumFractionDigits: d })} %`;
  const temps = (m) => [[Math.floor(m / 12), 'any', 'anys'], [m % 12, 'mes', 'mesos']].filter(([n]) => n).map(([n, u, p]) => `${n} ${n === 1 ? u : p}`).join(' i ');
  function hipoteca() {
    const h = dades.hipoteca; $('hi-cos').hidden = !h; $('hi-buit').hidden = Boolean(h); $('hi-edita').textContent = h ? 'Edita' : 'Afegeix';
    if (!h) return;
    const x = calculaHipoteca(h, avui());
    $('hi-tant').textContent = tant(x.pagades / x.quotes * 100);
    $('hi-quotes').textContent = `${x.pagades} de ${x.quotes} quotes pagades. ${x.falten ? `En falten ${x.falten}: ${temps(x.falten)}.` : 'Ja és tota vostra!'}`;
    $('hi-anys').setAttribute('aria-label', `${x.pagades} de ${x.quotes} quotes pagades`);
    $('hi-anys').replaceChildren(...Array.from({ length: h.anys }, (_, i) => { const c = el('i'); c.style.setProperty('--p', `${Math.min(1, Math.max(0, x.pagades / 12 - i)) * 100}%`); return c; }));
    $('hi-llegenda').textContent = `Cada bloc és un any de quotes. L’última, ${mesAny(x.ultima)}.`;
    $('hi-part').hidden = !(dades.pis > x.deute);
    if (dades.pis > x.deute) {
      const v = dades.pis - x.deute, [a, b] = $('hi-barra').children;
      $('hi-part-titol').textContent = `El ${tant(v / dades.pis * 100, 0)} del pis ja és vostre`;
      a.style.flexGrow = v; b.style.flexGrow = x.deute;
      $('hi-vostra').textContent = `Vostre: ${eur(v)}`; $('hi-banc').textContent = `Del banc: ${eur(x.deute)}`;
    }
    $('hi-dades').replaceChildren(...[['Quota de cada mes', eur(h.quota)], ['Pagat en quotes', eur(h.quota * x.pagades)], ['D’això, deute tornat', eur(x.tornat)], ['D’això, interessos', eur(x.interessos)], ['Deute pendent', eur(x.deute)], ['Deute tornat', tant(x.tornat / h.capital * 100)]]
      .map(([k, q]) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', q)); return d; }));
    $('hi-nota').textContent = `El deute i els interessos són estimats, amb un interès fix del ${tant(x.interes, 2)} deduït de la quota. La quota d’aquest mes ja es compta com a pagada.`;
  }

  const centims = (n) => n.toLocaleString('ca-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
  const alMes = (q) => (q.cada === 'any' ? q.import / 12 : q.import);
  function quotes() {
    const l = dades.quotes.slice().sort((a, b) => alMes(b) - alMes(a)), total = l.reduce((a, q) => a + alMes(q), 0), max = l.length ? alMes(l[0]) : 1;
    $('qu-mes').textContent = centims(total);
    $('qu-any').textContent = l.length ? `Són ${eur(total * 12)} l’any, amb ${l.length} ${l.length === 1 ? 'quota' : 'quotes'}.${l.some((q) => q.cada === 'any') ? ' Les anuals es reparteixen en 12 mesos.' : ''}` : '';
    $('qu-llista').replaceChildren(...l.map((q) => {
      const li = el('li'), b = el('button'), t = el('span'), v = el('span', 'num', centims(alMes(q))), r = el('i');
      t.append(el('b', '', q.nom)); if (q.nota) t.append(el('small', '', `(${q.nota})`));
      if (q.cada === 'any') v.append(el('small', '', `${centims(q.import)} l’any`));
      r.style.width = `${alMes(q) / max * 100}%`;
      b.append(t, v, r); b.addEventListener('click', () => obreQuota(q)); li.append(b); return li;
    }));
    if (!l.length) $('qu-llista').append(el('li', 'gris', 'Encara no n’hi ha cap.'));
  }

  function dibuixa() {
    if (!r?.mesos.length) return;
    linia($('eco-linia')); barres();
    if ($('re-linia')) linia($('re-linia'), true);
  }
  function resumInici() {
    const u = r.mesos.at(-1), a = r.anys.at(-1), c = $('re-cos');
    const dada = (t, v, baixa) => { const d = el('div'); d.append(el('small', '', t), el('b', baixa ? 'baixa' : '', v)); return d; };
    const g = el('div', 'grafic'); g.id = 're-linia';
    const d = el('div', 'dades');
    d.append(dada(`Total, ${mesAny(u.mes)}`, eur(u.total)));
    if (u.comparable) d.append(dada('Últim canvi', signe(u.canvi), u.canvi < 0));
    if (a?.mesos) d.append(dada(`Estalvi ${a.any}, sense la casa`, signe(a.sense), a.sense < 0));
    if (dades.pis) d.append(dada('Pis, a part del total', eur(dades.pis)));
    if (dades.hipoteca) { const x = calculaHipoteca(dades.hipoteca, avui()); d.append(dada('Hipoteca, quotes pagades', tant(x.pagades / x.quotes * 100))); }
    c.replaceChildren(d, g);
  }
  function pinta() {
    const hi = r.mesos.length > 0;
    document.body.classList.toggle('sense-eco', !hi);
    $('eco-estat').textContent = dades.rebut
      ? `${dades.connectat ? 'Connectat. Per actualitzar-lo, al menú del full tria Hub → Actualitza el hub.' : 'Dades importades una vegada. Connecta’l perquè s’actualitzi sol.'} Última actualització: ${new Date(dades.rebut).toLocaleString('ca-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}.`
      : 'Connecta el teu full de comptabilitat per veure aquí com aneu.';
    $('eco-connecta').textContent = dades.connectat ? 'Torna a connectar' : 'Connecta el full';
    $('eco-full').hidden = !dades.url;
    if (dades.url) $('eco-full').href = dades.url;
    if (!hi) { $('re-cos').replaceChildren(el('p', 'gris', 'Connecta el teu full per veure’n el resum.')); return; }
    const u = r.mesos.at(-1), anys = [...new Set(r.mesos.filter((x) => x.canvi !== null).map((x) => x.mes.slice(0, 4)))];
    if (!anys.includes(any)) any = anys.at(-1) ?? u.mes.slice(0, 4);
    $('eco-total').textContent = eur(u.total);
    $('eco-quan').textContent = `${mesAny(u.mes)[0].toUpperCase()}${mesAny(u.mes).slice(1)}${u.comparable ? ` · ${signe(u.canvi)} des ${de(r.mesos.at(-2).mes)}` : ''}`;
    $('eco-pis-valor').textContent = dades.pis ? eur(dades.pis) : 'Afegeix';
    $('eco-pis-text').textContent = dades.pis ? 'A part, no sumat al total' : 'Posa-hi quant val';
    $('eco-anys').replaceChildren(...anys.map((y) => { const b = el('button', '', y); b.setAttribute('aria-pressed', y === any); b.addEventListener('click', () => { any = y; pinta(); }); return b; }));
    document.querySelectorAll('#eco-mode button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    resumAny(); comptes(); extres(); hipoteca(); quotes(); resumInici(); dibuixa();
  }
  function rep(d) { dades = d; r = calculaEconomia(d); pinta(); }
  document.querySelectorAll('#eco-mode button').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; if (r) pinta(); }));
  let amplada = 0;
  addEventListener('resize', () => { if (innerWidth !== amplada) { amplada = innerWidth; dibuixa(); } });

  // Despeses extraordinàries
  function obreExtra(x) {
    editant = x?.id ?? null;
    $('extra-titol').textContent = x ? 'Edita la despesa' : 'Despesa nova';
    $('x-concepte').value = x?.concepte ?? ''; $('x-import').value = x ? String(Math.abs(x.import)).replace('.', ',') : '';
    $('x-mes').value = x?.mes ?? r?.mesos.at(-1)?.mes ?? ''; $('x-ingres').checked = x?.import < 0; $('x-recurrent').checked = Boolean(x?.recurrent);
    $('extra-esborra').hidden = !x; $('extra-esborra').textContent = 'Esborra'; $('extra-avis').textContent = '';
    $('extra').showModal(); $('x-concepte').focus();
  }
  async function canvia(metode, id, cos) {
    const botons = $('extra').querySelectorAll('button'); botons.forEach((b) => { b.disabled = true; });
    try { rep(await pedir(metode, `/economia/extres/${id}`, cos)); $('extra').close(); }
    catch (e) { if (!caducada(e)) $('extra-avis').textContent = 'No s’ha desat. Comprova la connexió i torna-ho a provar.'; }
    finally { botons.forEach((b) => { b.disabled = false; }); }
  }
  function llegeixImport(t) {
    t = t.replace(/[\s€]/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  }
  $('eco-pis').addEventListener('click', () => {
    $('pis-valor').value = dades.pis ? String(dades.pis).replace('.', ',') : ''; $('pis-avis').textContent = '';
    $('pis').showModal(); $('pis-valor').focus();
  });
  let quotaOberta = null;
  function obreQuota(q) {
    quotaOberta = q?.id ?? null;
    $('quota-titol').textContent = q ? 'Edita la quota' : 'Quota nova';
    $('q-nom').value = q?.nom ?? ''; $('q-import').value = q ? String(q.import).replace('.', ',') : ''; $('q-cada').value = q?.cada ?? 'mes'; $('q-nota').value = q?.nota ?? '';
    $('quota-esborra').hidden = !q; $('quota-esborra').textContent = 'Esborra'; $('q-avis').textContent = '';
    $('quota').showModal(); $('q-nom').focus();
  }
  async function canviaQuota(metode, id, cos) {
    const botons = $('quota').querySelectorAll('button'); botons.forEach((b) => { b.disabled = true; });
    try { rep(await pedir(metode, `/economia/quotes/${id}`, cos)); $('quota').close(); }
    catch (e) { if (!caducada(e)) $('q-avis').textContent = 'No s’ha desat. Comprova la connexió i torna-ho a provar.'; }
    finally { botons.forEach((b) => { b.disabled = false; }); }
  }
  $('quota-nova').addEventListener('click', () => obreQuota());
  $('quota-cancela').addEventListener('click', () => $('quota').close());
  $('quota-esborra').addEventListener('click', () => {
    if ($('quota-esborra').textContent === 'Esborra') { $('quota-esborra').textContent = 'Sí, esborra'; return; }
    canviaQuota('DELETE', quotaOberta);
  });
  $('quota-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const nom = $('q-nom').value.trim(), n = llegeixImport($('q-import').value);
    $('q-avis').textContent = !nom ? 'Escriu el nom.' : !(n > 0) ? 'Escriu l’import, per exemple 9,99.' : '';
    if (nom && n > 0) canviaQuota('PUT', quotaOberta ?? crypto.randomUUID(), { nom, import: n, cada: $('q-cada').value, nota: $('q-nota').value.trim() });
  });
  $('hi-edita').addEventListener('click', () => {
    // La primera vegada, la quota i el mes surten de la despesa mensual que ja hi ha apuntada.
    const q = dades.extres.find((x) => x.recurrent), h = dades.hipoteca ?? { quota: q?.import, primera: q?.mes, anys: 30 };
    for (const k of ['capital', 'quota', 'anys']) $(`h-${k}`).value = h[k] ? String(h[k]).replace('.', ',') : '';
    $('h-primera').value = h.primera ?? ''; $('h-avis').textContent = ''; $('hipoteca').showModal();
  });
  $('h-cancela').addEventListener('click', () => $('hipoteca').close());
  $('hipoteca-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const [capital, quota, anys] = ['capital', 'quota', 'anys'].map((k) => llegeixImport($(`h-${k}`).value)), primera = $('h-primera').value, b = $('hipoteca-form').querySelector('.fuerte');
    const avis = !(capital > 0 && quota > 0) ? 'Escriu els diners prestats i la quota.' : !(Number.isInteger(anys) && anys > 0 && anys <= 50) ? 'Escriu els anys, de l’1 al 50.'
      : !/^20\d\d-\d\d$/.test(primera) ? 'Tria el mes amb el format 2027-01.' : quota * anys * 12 < capital ? 'Amb aquesta quota i aquests anys no s’arriba a tornar el que us van deixar.' : quota > capital * .05 ? 'La quota és massa alta per a aquest import. Revisa les xifres.' : '';
    $('h-avis').textContent = avis; if (avis) return;
    b.disabled = true;
    try { rep(await pedir('PUT', '/economia/hipoteca', { capital, quota, anys, primera })); $('hipoteca').close(); }
    catch (err) { if (!caducada(err)) $('h-avis').textContent = 'No s’ha desat. Comprova la connexió i torna-ho a provar.'; }
    finally { b.disabled = false; }
  });
  $('pis-cancela').addEventListener('click', () => $('pis').close());
  $('pis-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const valor = llegeixImport($('pis-valor').value), b = $('pis-form').querySelector('.fuerte');
    if (!(valor >= 0 && valor <= 1e8)) { $('pis-avis').textContent = 'Escriu el valor, per exemple 200.000.'; return; }
    b.disabled = true;
    try { rep(await pedir('PUT', '/economia/pis', { valor })); $('pis').close(); }
    catch (err) { if (!caducada(err)) $('pis-avis').textContent = 'No s’ha desat. Comprova la connexió i torna-ho a provar.'; }
    finally { b.disabled = false; }
  });
  $('extra-nova').addEventListener('click', () => obreExtra());
  $('extra-cancela').addEventListener('click', () => $('extra').close());
  $('extra-esborra').addEventListener('click', () => {
    if ($('extra-esborra').textContent === 'Esborra') { $('extra-esborra').textContent = 'Sí, esborra'; return; }
    canvia('DELETE', editant);
  });
  $('extra-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const concepte = $('x-concepte').value.trim(), n = llegeixImport($('x-import').value), mes = $('x-mes').value;
    if (!concepte) { $('extra-avis').textContent = 'Escriu el concepte.'; return; }
    if (!(n > 0)) { $('extra-avis').textContent = 'Escriu l’import, per exemple 1.250,50.'; return; }
    if (!/^20\d\d-\d\d$/.test(mes)) { $('extra-avis').textContent = 'Tria el mes amb el format 2027-01.'; return; }
    canvia('PUT', editant ?? crypto.randomUUID(), { concepte, mes, import: $('x-ingres').checked ? -n : n, recurrent: $('x-recurrent').checked });
  });

  // Connexió: l'script viu al teu full de Google i envia els canvis.
  const script = (clau) => `// Envia la comptabilitat al hub quan tries Hub → Actualitza el hub al menú del full.
const SERVIDOR = '${servidor}';
const CLAU = '${clau}';

function connecta() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  envia();
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Hub').addItem('Actualitza el hub', 'actualitza').addToUi();
}

function actualitza() {
  envia();
  SpreadsheetApp.getActive().toast('El hub ja té les últimes xifres.', 'Hub');
}

function envia() {
  const llibre = SpreadsheetApp.getActive();
  UrlFetchApp.fetch(SERVIDOR + '/economia/script', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + CLAU },
    payload: JSON.stringify({ files: llibre.getSheets()[0].getDataRange().getDisplayValues(), url: llibre.getUrl() }),
  });
}
`;
  $('eco-connecta').addEventListener('click', async () => {
    if (dades?.connectat && $('eco-connecta').textContent !== 'Segur? Cal enganxar l’script de nou') { $('eco-connecta').textContent = 'Segur? Cal enganxar l’script de nou'; return; }
    try {
      const { clau } = await pedir('POST', '/economia/clau');
      $('connexio-script').value = script(clau); $('connexio').showModal();
    } catch (e) { if (!caducada(e)) nota('No s’ha pogut crear la clau. Torna-ho a provar.'); }
  });
  $('connexio-copia').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('connexio-script').value); $('connexio-copia').textContent = 'Copiat'; }
    catch { $('connexio-script').select(); $('connexio-copia').textContent = 'Copia’l amb Ctrl+C'; }
  });
  $('connexio-tanca').addEventListener('click', () => $('connexio').close());
  $('connexio').addEventListener('close', async () => {
    $('connexio-script').value = ''; $('connexio-copia').textContent = 'Copia l’script';
    try { rep(await pedir('GET', '/economia')); } catch (e) { caducada(e); }
  });

  return {
    rep, dibuixa,
    buida() {
      for (const d of ['extra', 'connexio', 'pis', 'hipoteca', 'quota']) if ($(d).open) $(d).close();
      dades = r = any = null; $('connexio-script').value = $('pis-valor').value = $('h-capital').value = $('h-quota').value = $('h-anys').value = $('h-primera').value = '';
      for (const id of ['eco-linia', 'eco-barres', 'eco-taula', 'eco-comptes', 'eco-barra', 'eco-extres', 're-cos', 'eco-any-dades', 'hi-anys', 'hi-dades', 'qu-llista']) $(id).replaceChildren();
      for (const id of ['eco-total', 'eco-quan', 'eco-any-xifra', 'eco-any-text', 'eco-any-nota', 'eco-estat', 'eco-pis-valor', 'eco-pis-text', 'hi-tant', 'hi-quotes', 'hi-llegenda', 'hi-part-titol', 'hi-vostra', 'hi-banc', 'hi-nota', 'qu-mes', 'qu-any']) $(id).textContent = '';
      $('eco-full').removeAttribute('href');
    },
  };
}

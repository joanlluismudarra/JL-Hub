// Propòsits i Prioritats: dues llistes que es marquen, s'editen i es reordenen.
function crearLlistes({ pedir, caducada, nota }) {
  const $ = (id) => document.getElementById(id);
  const el = (tag, classe, text) => { const n = document.createElement(tag); if (classe) n.className = classe; if (text !== undefined) n.textContent = text; return n; };
  const icona = (nom) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', `#i-${nom}`); s.append(u); return s; };
  const LLISTES = { prioridades: ['prioritats', 'Què va primer. La de dalt mana sobre les de sota.', 'Afegeix una prioritat'], propositos: ['proposits', 'El que vols haver complert quan acabi l’any.', 'Afegeix un propòsit'] };
  let d = null, vista = null, viu = false, torn = 0, carregat = 0, arrossegant = false, cua = Promise.resolve(), pendents = 0;
  const qui = () => LLISTES[vista]?.[0], items = () => d[qui()];

  // Els canvis van en fila, perquè arribin al servidor en el mateix ordre.
  function envia(metode, ruta, cos) {
    pendents++;
    cua = cua.then(async () => {
      if (!viu) return;
      try { await pedir(metode, `/llistes/${ruta}`, cos); }
      catch (e) { if (!caducada(e)) { nota('No s’ha desat l’últim canvi. Comprova la connexió i torna-ho a provar.'); carrega(true); } }
    }).finally(() => { pendents--; });
  }
  const desa = (nom, x) => envia('PUT', `${nom}/${x.id}`, { text: x.text, fet: x.fet });
  const desaOrdre = (nom) => envia('PUT', `${nom}/ordre`, { ids: d[nom].map((x) => x.id) });

  async function carrega(força) {
    const meu = ++torn;
    try {
      const r = await pedir('GET', '/llistes');
      if (meu !== torn || !viu || (!força && (pendents || ocupat()))) return;
      d = r; carregat = Date.now(); pinta();
    } catch (e) {
      if (meu !== torn || !viu || caducada(e)) return;
      if (!d) $('ll-resum').textContent = 'No he pogut carregar la llista. Recarrega la pàgina per tornar-ho a provar.';
    }
  }
  const ocupat = () => arrossegant || $('ll-items').contains(document.activeElement);

  const alt = (t) => { t.style.height = 'auto'; if (t.scrollHeight) t.style.height = `${t.scrollHeight}px`; };
  const compte = (v, l) => { const n = l.filter((x) => x.fet).length; return `${n} de ${l.length} ${v === 'prioridades' ? (n === 1 ? 'complerta' : 'complertes') : n === 1 ? 'aconseguit' : 'aconseguits'}`; };
  function resum() {
    const l = items(), n = l.filter((x) => x.fet).length;
    $('ll-resum').textContent = l.length ? compte(vista, l) : 'Encara no hi ha res.';
    $('ll-barra').style.setProperty('--p', `${l.length ? n / l.length * 100 : 0}%`);
  }
  function missions() {
    for (const [id, [nom]] of Object.entries(LLISTES)) {
      const l = d?.[nom] ?? [];
      $(`mision-${id}`).textContent = l.length ? compte(id, l) : 'Comença a omplir-la';
    }
  }

  function mou(x, a) {
    const l = items(), de = l.indexOf(x), nom = qui();
    if (a < 0 || a >= l.length || a === de) return;
    l.splice(de, 1); l.splice(a, 0, x); desaOrdre(nom);
  }
  function agafa(e, li, x) {
    if (e.button) return;
    e.preventDefault();
    const nansa = e.currentTarget, ul = $('ll-items'), nom = qui();
    let base = li.offsetTop, y0 = e.clientY + scrollY, y = e.clientY, marc;
    document.activeElement?.blur(); nansa.setPointerCapture(e.pointerId); nansa.focus({ preventScroll: true });
    arrossegant = true; li.classList.add('viatja');
    // Es mouen els veïns, no la fila agafada: així no es perd el dit.
    const colloca = () => {
      const top = base + y + scrollY - y0, baix = top + li.offsetHeight;
      for (let k = ul.children.length; k > 0; k--) {
        const abans = li.previousElementSibling, despres = li.nextElementSibling;
        if (abans && top < abans.offsetTop + abans.offsetHeight / 2) li.after(abans);
        else if (despres && baix > despres.offsetTop + despres.offsetHeight / 2) li.before(despres);
        else break;
      }
      return top;
    };
    const pas = () => {
      // A prop de la vora, la pàgina es mou sola.
      if (y < 90) scrollBy(0, -8); else if (y > innerHeight - 130) scrollBy(0, 8);
      const top = colloca();
      li.style.transform = `translateY(${top - li.offsetTop}px)`;
      marc = requestAnimationFrame(pas);
    };
    const segueix = (ev) => { y = ev.clientY; };
    const deixa = () => {
      cancelAnimationFrame(marc); colloca();
      nansa.removeEventListener('pointermove', segueix); nansa.removeEventListener('lostpointercapture', deixa);
      li.style.transform = ''; li.classList.remove('viatja'); arrossegant = false;
      if (viu && d && qui() === nom) mou(x, [...ul.children].indexOf(li));
    };
    nansa.addEventListener('pointermove', segueix); nansa.addEventListener('lostpointercapture', deixa);
    marc = requestAnimationFrame(pas);
  }

  function fila(x) {
    const nom = qui(), li = el('li', x.fet ? 'fet' : '');
    const nansa = el('button', 'nansa'); nansa.append(icona('mou'));
    nansa.setAttribute('aria-label', `Mou «${x.text}». Arrossega, o fes servir les fletxes amunt i avall`);
    nansa.addEventListener('pointerdown', (e) => agafa(e, li, x));
    nansa.addEventListener('keydown', (e) => {
      const n = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!n) return;
      e.preventDefault(); mou(x, items().indexOf(x) + n);
      const vei = n < 0 ? li.previousElementSibling : li.nextElementSibling;
      if (vei) { if (n < 0) li.after(vei); else li.before(vei); }
    });
    const marca = el('button', 'marca-fet'); marca.append(icona('hecho'));
    marca.setAttribute('role', 'checkbox'); marca.setAttribute('aria-checked', x.fet); marca.setAttribute('aria-label', x.text);
    marca.addEventListener('click', () => {
      x.fet = !x.fet; li.classList.toggle('fet', x.fet); marca.setAttribute('aria-checked', x.fet);
      desa(nom, x); resum(); missions();
      const l = d[nom];
      if (x.fet && l.every((i) => i.fet)) nota('Llista completa. Enhorabona!');
    });
    const text = el('textarea'); text.value = x.text; text.rows = 1; text.maxLength = 200; text.setAttribute('aria-label', 'Edita el text');
    text.addEventListener('input', () => alt(text));
    text.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); text.blur(); } else if (e.key === 'Escape') { text.value = x.text; text.blur(); } });
    text.addEventListener('blur', () => {
      const v = text.value.replace(/\s+/g, ' ').trim();
      if (v && v !== x.text && viu) { x.text = v; desa(nom, x); marca.setAttribute('aria-label', v); }
      text.value = x.text; alt(text);
    });
    const treu = el('button', 'treu'); treu.append(icona('creu')); treu.setAttribute('aria-label', `Treu «${x.text}»`);
    treu.addEventListener('click', () => {
      const l = d[nom], on = l.indexOf(x);
      l.splice(on, 1); envia('DELETE', `${nom}/${x.id}`); pinta();
      nota('Tret de la llista.', { text: 'Desfés', fes: () => { if (!viu || !d) return; d[nom].splice(on, 0, x); desa(nom, x); desaOrdre(nom); pinta(); } });
    });
    li.append(nansa, marca, text, treu);
    return li;
  }
  function pinta() {
    if (!d) return;
    missions();
    if (!qui()) return;
    $('ll-items').replaceChildren(...items().map(fila)); $('ll-items').className = qui(); resum();
    $('ll-items').querySelectorAll('textarea').forEach(alt);
  }
  $('ll-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('ll-nou').value.replace(/\s+/g, ' ').trim();
    if (!v || !d) { $('ll-nou').focus(); return; }
    if (items().length >= 100) { nota('La llista ja té 100 elements. Treu-ne algun abans.'); return; }
    const x = { id: crypto.randomUUID(), text: v, fet: false };
    items().push(x); desa(qui(), x); $('ll-nou').value = ''; pinta(); $('ll-nou').focus();
  });
  let amplada = 0;
  addEventListener('resize', () => { if (innerWidth !== amplada) { amplada = innerWidth; $('ll-items').querySelectorAll('textarea').forEach(alt); } });
  document.addEventListener('visibilitychange', () => { if (viu && !document.hidden && Date.now() - carregat > 60e3 && !pendents && !ocupat()) carrega(); });

  return {
    obre() { viu = true; carrega(); },
    dibuixa(v) {
      vista = LLISTES[v] ? v : null;
      if (!vista) return;
      $('ll-titol').textContent = vista === 'prioridades' ? 'Prioritats del 2027' : 'Propòsits 2027';
      $('ll-text').textContent = LLISTES[v][1]; $('ll-nou').placeholder = LLISTES[v][2]; $('ll-nou').setAttribute('aria-label', LLISTES[v][2]); $('ll-nou').value = '';
      if (d) pinta(); else $('ll-resum').textContent = 'Carregant…';
    },
    buida() {
      viu = false; torn++; d = vista = null; carregat = 0; arrossegant = false;
      $('ll-items').replaceChildren(); $('ll-nou').value = $('ll-resum').textContent = '';
      for (const id of Object.keys(LLISTES)) $(`mision-${id}`).textContent = '';
    },
  };
}

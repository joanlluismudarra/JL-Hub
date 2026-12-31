// Plan 2027: un mandala de 8 áreas con 8 casillas cada una.
// En PC se ve entero. En el móvil se ve el mapa de áreas y, al tocar una, se abre en grande.
function crearPlan({ pedir, caducada }) {
  const $ = (id) => document.getElementById(id);
  const AREAS = ['Hàbits', 'Metes', 'Habilitats', 'Menys d’això', 'Experiències', 'Salut', 'Relacions', 'Finances'];
  const ORDEN = [1, 2, 3, 4, 0, 5, 6, 7, 8]; // el nombre del área va en medio
  const caja = $('mandala'), dialogo = $('casilla');
  const urls = new Map(); // foto ya descargada: id -> { version, url }
  const nodos = new Map();
  let nombre = '', textos = new Map(), fotos = new Map(), zona = null, actual = null, nueva = null, vista = null, turno = 0;

  const crear = (tag, clase, texto) => {
    const n = document.createElement(tag);
    if (clase) n.className = clase;
    if (texto) n.textContent = texto;
    return n;
  };
  const icono = (id) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', `#i-${id}`); s.append(u);
    return s;
  };
  const area = (a) => textos.get(`${a}-0`)?.texto || AREAS[a];
  const llena = (id) => Boolean(textos.get(id)?.texto || fotos.has(id));
  const hecha = (id) => llena(id) && Boolean(textos.get(id)?.hecho);
  const contar = (f, a) => {
    let n = 0;
    for (let x = a ?? 0; x <= (a ?? 7); x++) for (let c = 1; c <= 8; c++) if (f(`${x}-${c}`)) n++;
    return n;
  };
  const movil = () => matchMedia('(max-width: 1180px)').matches;

  // Estructura fija: solo se crea una vez; después se actualiza cada casilla.
  function bloque(a) {
    const b = crear('div', `bloque a${a}`);
    b.dataset.area = a;
    for (const c of ORDEN) {
      const id = `${a}-${c}`, n = crear('button', c ? 'casilla' : 'casilla titulo');
      n.addEventListener('click', () => (c === 0 && movil() && zona === null ? acercar(a) : editar(id)));
      nodos.set(id, n); b.append(n);
    }
    return b;
  }
  const centro = crear('button', 'centro');
  centro.addEventListener('click', () => editar('centro'));
  nodos.set('centro', centro);
  caja.append(...[0, 1, 2, 3].map(bloque), centro, ...[4, 5, 6, 7].map(bloque));

  function anillo() {
    const total = contar(hecha);
    const p = (r, g) => { const x = (g - 90) * Math.PI / 180; return `${(100 + r * Math.cos(x)).toFixed(2)} ${(100 + r * Math.sin(x)).toFixed(2)}`; };
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 200 200'); s.setAttribute('aria-hidden', 'true');
    for (let k = 0; k < 64; k++) {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'path'), g = (k + .5) * 360 / 64;
      l.setAttribute('d', `M${p(88, g)}L${p(98, g)}`);
      l.setAttribute('class', k < total ? 'carga si' : 'carga');
      s.append(l);
    }
    return s;
  }

  function pintarCasilla(id) {
    const n = nodos.get(id), url = fotos.has(id) ? urls.get(id)?.url : null;
    const partes = [];
    if (url) { const f = crear('img', 'fondo'); f.src = url; f.alt = ''; partes.push(f); }
    n.classList.toggle('con-foto', fotos.has(id));
    if (id === 'centro') {
      const t = crear('span', 'lema');
      t.append(crear('b', '', '2027'), crear('b', '', nombre), crear('small', '', `${contar(hecha)} de 64`));
      n.replaceChildren(...partes, anillo(), t);
      n.setAttribute('aria-label', `2027 ${nombre}. ${contar(hecha)} de 64 caselles aconseguides. Canvia la foto`);
      return;
    }
    const [a, c] = id.split('-').map(Number);
    if (c === 0) {
      const si = contar(hecha, a), escritas = contar(llena, a);
      const cuenta = crear('small', 'progreso', escritas ? `${si} de ${escritas}` : 'Buida');
      n.replaceChildren(...partes, crear('span', 'texto', area(a)), cuenta);
      n.setAttribute('aria-label', `Àrea ${area(a)}, ${escritas ? `${si} de ${escritas} aconseguides` : 'buida'}`);
    } else {
      const texto = textos.get(id)?.texto ?? '';
      n.classList.toggle('vacia', !llena(id));
      n.classList.toggle('hecha', hecha(id));
      n.title = texto;
      if (texto) partes.push(crear('span', 'texto', texto));
      if (!llena(id)) partes.push(icono('mas'));
      if (hecha(id)) { const m = crear('span', 'marca-hecha'); m.append(icono('hecho')); partes.push(m); }
      n.replaceChildren(...partes);
      n.setAttribute('aria-label', `${area(a)}, casella ${c}: ${texto || (llena(id) ? 'foto' : 'buida')}${hecha(id) ? ', aconseguida' : ''}`);
    }
    const largo = (c ? textos.get(id)?.texto ?? '' : area(a));
    const palabra = Math.max(...largo.split(/\s+/).map((w) => w.length));
    n.dataset.talla = largo.length > 42 || palabra > 13 ? 's' : largo.length > 20 || palabra > 9 ? 'm' : 'l';
  }
  function pintar() {
    nodos.forEach((_, id) => pintarCasilla(id));
    const n = contar(llena);
    $('mision-plan').textContent = n ? `${n} de 64 caselles escrites` : 'Comença a omplir-lo';
  }

  // Las fotos son privadas: se piden con la sesión, no con una dirección pública.
  async function traerFotos() {
    const mio = ++turno;
    const cola = [...fotos].filter(([id, v]) => urls.get(id)?.version !== v);
    const hilo = async () => {
      for (let x = cola.shift(); x; x = cola.shift()) {
        const [id, version] = x;
        try {
          const datos = await pedir('GET', `/plan/${id}/foto`);
          if (mio !== turno) return;
          ponerUrl(id, version, datos); pintarCasilla(id);
        } catch { /* se reintenta al volver a abrir */ }
      }
    };
    await Promise.all([hilo(), hilo(), hilo(), hilo()]);
  }
  function ponerUrl(id, version, datos) {
    if (urls.has(id)) URL.revokeObjectURL(urls.get(id).url);
    urls.set(id, { version, url: URL.createObjectURL(datos) });
  }
  function recibir(datos) {
    textos = new Map(datos.casillas.map((c) => [c.id, c]));
    fotos = new Map(datos.fotos.map((f) => [f.id, f.version]));
    pintar(); traerFotos();
  }

  // Móvil: mapa <-> área
  function acercar(a) {
    zona = (a + 8) % 8;
    caja.classList.add('cerca'); $('zona').hidden = false;
    caja.querySelectorAll('.bloque').forEach((b) => b.classList.toggle('activa', Number(b.dataset.area) === zona));
    scrollTo(0, 0);
  }
  function alejar() { zona = null; caja.classList.remove('cerca'); $('zona').hidden = true; }
  $('volver').addEventListener('click', alejar);
  $('zona-antes').addEventListener('click', () => acercar(zona - 1));
  $('zona-despues').addEventListener('click', () => acercar(zona + 1));
  let toque = null;
  caja.addEventListener('touchstart', (e) => { toque = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  caja.addEventListener('touchend', (e) => {
    if (!toque || zona === null) return;
    const x = e.changedTouches[0].clientX - toque[0], y = e.changedTouches[0].clientY - toque[1];
    if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(y) * 2) acercar(zona + (x < 0 ? 1 : -1));
  }, { passive: true });

  // Editor
  function soltarVista() { if (vista) URL.revokeObjectURL(vista); vista = null; }
  function mostrarFoto() {
    const url = nueva === 'quitar' ? null : vista ?? (fotos.has(actual) ? urls.get(actual)?.url : null);
    $('c-vista').hidden = !url;
    if (url) $('c-vista').src = url; else $('c-vista').removeAttribute('src');
    const hay = nueva !== 'quitar' && (nueva || fotos.has(actual));
    $('c-elegir').textContent = hay ? 'Canvia la foto' : 'Afegeix una foto';
    $('c-quitar').hidden = !hay;
  }
  function editar(id) {
    actual = id; nueva = null; soltarVista();
    const [a, c] = id.split('-').map(Number), centrada = id === 'centro';
    $('casilla-titulo').textContent = centrada ? `2027 ${nombre}` : c ? area(a) : 'Nom de l’àrea';
    $('casilla-texto').hidden = centrada;
    $('c-texto').value = centrada ? '' : c ? textos.get(id)?.texto ?? '' : area(a);
    $('c-logro').hidden = $('c-seguir').hidden = centrada || !c;
    $('c-hecho').checked = Boolean(textos.get(id)?.hecho);
    $('c-foto').value = ''; $('casilla-aviso').textContent = '';
    mostrarFoto();
    if (!dialogo.open) dialogo.showModal();
    // En el móvil, si ya hay contenido, no se abre el teclado encima de la foto.
    if (!centrada && (!movil() || !llena(id))) $('c-texto').focus();
    else $('c-cancelar').focus();
  }
  async function preparar(archivo) {
    // Se reduce en tu dispositivo: pesa poco y se pierde la ubicación que guarda la cámara.
    const img = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    const k = Math.min(1, 900 / Math.max(img.width, img.height));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(img.width * k)); lienzo.height = Math.max(1, Math.round(img.height * k));
    const t = lienzo.getContext('2d');
    t.fillStyle = '#fff'; t.fillRect(0, 0, lienzo.width, lienzo.height);
    t.drawImage(img, 0, 0, lienzo.width, lienzo.height); img.close();
    const datos = await new Promise((ok) => lienzo.toBlob(ok, 'image/jpeg', .82));
    if (!datos) throw new Error('foto');
    return datos;
  }
  async function elegir(archivo) {
    const para = actual;
    $('casilla-aviso').textContent = '';
    try {
      const datos = await preparar(archivo);
      if (para !== actual || !dialogo.open) return;
      soltarVista(); nueva = datos; vista = URL.createObjectURL(datos); mostrarFoto();
    } catch { $('casilla-aviso').textContent = 'No puc obrir aquesta foto. Prova amb un JPG o PNG.'; }
  }
  $('c-foto').addEventListener('change', (e) => { if (e.target.files[0]) elegir(e.target.files[0]); });
  dialogo.addEventListener('paste', (e) => {
    const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); elegir(f); }
  });
  $('c-quitar').addEventListener('click', () => { soltarVista(); nueva = 'quitar'; $('c-foto').value = ''; mostrarFoto(); });

  async function guardar(seguir) {
    const id = actual, foto = nueva, botones = dialogo.querySelectorAll('button');
    const texto = $('c-texto').value.replace(/\s+/g, ' ').trim();
    botones.forEach((b) => { b.disabled = true; });
    $('casilla-aviso').textContent = '';
    try {
      let datos;
      if (foto === 'quitar') datos = await pedir('DELETE', `/plan/${id}/foto`);
      else if (foto) {
        datos = await pedir('PUT', `/plan/${id}/foto`, foto);
        ponerUrl(id, datos.fotos.find((f) => f.id === id).version, foto);
      }
      if (id !== 'centro') datos = await pedir('PUT', `/plan/${id}`, { texto, hecho: $('c-hecho').checked });
      if (datos) recibir(datos);
      const [a, c] = id.split('-').map(Number);
      if (seguir && !(a === 7 && c === 8)) {
        const b = c === 8 ? a + 1 : a;
        if (zona !== null && b !== zona) acercar(b);
        editar(`${b}-${c === 8 ? 1 : c + 1}`);
      } else dialogo.close();
    } catch (e) {
      if (!caducada(e)) $('casilla-aviso').textContent = 'No s’ha desat. Comprova la connexió i torna-ho a provar.';
    } finally { botones.forEach((b) => { b.disabled = false; }); }
  }
  $('casilla-form').addEventListener('submit', (e) => { e.preventDefault(); guardar(false); });
  $('c-seguir').addEventListener('click', () => guardar(true));
  $('c-cancelar').addEventListener('click', () => dialogo.close());
  $('c-texto').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!e.repeat) guardar(!$('c-seguir').hidden && !movil()); }
  });
  dialogo.addEventListener('close', () => { soltarVista(); nueva = null; });

  return {
    abrir(quien, datos) { nombre = quien; recibir(datos); },
    alejar,
    vaciar() {
      turno++;
      if (dialogo.open) dialogo.close();
      urls.forEach((u) => URL.revokeObjectURL(u.url)); urls.clear();
      nombre = ''; textos = new Map(); fotos = new Map(); alejar(); pintar();
    },
  };
}

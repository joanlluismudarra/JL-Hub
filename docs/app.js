{
  const $ = (id) => document.getElementById(id);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const servidor = local ? 'http://localhost:8787' : document.querySelector('meta[name=servidor]').content;
  const DISPOSITIVO = 'hub.dispositivo', SESION = 'hub.sesion';
  let proyectos = [], editando = null, reloj;

  // Nadie puede incrustar el hub dentro de otra web para engañarte.
  if (window.top !== window.self) { document.body.replaceChildren(); throw new Error('Marc no permès'); }

  class Fallo extends Error { constructor(status, datos) { super(datos?.error ?? 'red'); this.status = status; this.datos = datos; } }
  async function pedir(metodo, ruta, cuerpo) {
    const headers = {};
    const sesion = localStorage.getItem(SESION);
    if (sesion) headers.Authorization = `Bearer ${sesion}`;
    const foto = cuerpo instanceof Blob;
    if (cuerpo) headers['Content-Type'] = foto ? 'image/jpeg' : 'application/json';
    let r, datos;
    try {
      r = await fetch(servidor + ruta, { method: metodo, headers, body: foto ? cuerpo : cuerpo && JSON.stringify(cuerpo) });
      datos = r.ok && r.headers.get('Content-Type') === 'image/jpeg' ? await r.blob() : await r.json();
    } catch { throw new Fallo(0); }
    if (!r.ok) throw new Fallo(r.status, datos);
    return datos;
  }

  // Fechas
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const meta = hoy.getMonth() >= 10 ? anio + 1 : anio;
  const dias = Math.round((Date.UTC(anio + 1, 0, 1) - Date.UTC(anio, hoy.getMonth(), hoy.getDate())) / 864e5);
  const fecha = hoy.toLocaleDateString('ca-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const total = Math.round((Date.UTC(anio + 1, 0, 1) - Date.UTC(anio, 0, 1)) / 864e5);
  const dia = total - dias + 1;
  $('fecha').textContent = `Avui és ${fecha}.`;
  $('dia-anio').textContent = dia;
  $('de-anio').textContent = `de ${total} dies. ${dias === 1 ? `Demà comença el ${anio + 1}.` : dias === 2 ? `Queda 1 dia del ${anio}.` : `Queden ${dias - 1} dies del ${anio}.`}`;

  // El portal es también el reloj del año: 12 meses por dentro, un trazo por día por fuera.
  function portal(n) {
    const punto = (r, g) => { const a = (g - 90) * Math.PI / 180; return `${(200 + r * Math.cos(a)).toFixed(2)} ${(200 + r * Math.sin(a)).toFixed(2)}`; };
    let dias1 = '', dias2 = '', meses = '';
    for (let d = 0; d < total; d++) {
      const g = (d + .5) * 360 / total, t = `M${punto(184, g)}L${punto(d % 7 ? 191 : 195, g)}`;
      if (d < dia) dias1 += t; else dias2 += t;
    }
    for (let m = 0; m < 12; m++) {
      const a = m * 30 + 1.4, b = (m + 1) * 30 - 1.4;
      meses += `<path class="${m < hoy.getMonth() ? 'mes' : m === hoy.getMonth() ? 'mes ahora' : 'mes futuro'}" d="M${punto(166, a)}A166 166 0 0 1 ${punto(166, b)}"/>`;
    }
    return `<svg viewBox="0 0 400 400" role="img" aria-label="Dia ${dia} de ${total} de l’any">
      <defs><radialGradient id="luz${n}" cx=".5" cy=".56" r=".56"><stop offset="0" stop-color="#fff"/><stop offset=".32" stop-color="#cfe5ff"/><stop offset=".66" stop-color="#4d8dff"/><stop offset="1" stop-color="#1537c8"/></radialGradient>
      <clipPath id="disco${n}"><circle cx="200" cy="200" r="146"/></clipPath></defs>
      <path class="dia-si" d="${dias1}"/><path class="dia-no" d="${dias2}"/>${meses}
      <circle class="fondo" cx="200" cy="200" r="146" fill="url(#luz${n})"/>
      <g clip-path="url(#disco${n})">
        <g class="giro" fill="none" stroke="#fff" stroke-linecap="round"><path stroke-width="5" opacity=".5" d="M84 176A118 118 0 0 1 226 85"/><path stroke-width="3" opacity=".6" d="M108 132A114 114 0 0 1 176 88"/><path stroke-width="4" opacity=".45" d="M314 232A118 118 0 0 1 176 316"/><path stroke-width="3" opacity=".6" d="M300 150A112 112 0 0 1 311 214"/><path stroke-width="2.500" opacity=".5" d="M120 262A101 101 0 0 1 101 180"/></g>
        <path fill="#0a1236" d="M40 318c60-13 100-18 160-18s104 5 160 18v60H40Z"/>
        <path fill="#fff" opacity=".28" d="M150 303c30-3 70-3 100 0l26 45H124Z"/>
      </g>
      <g class="figura"><path fill="#0a0d1c" d="M186 286h11l-1 34h-12ZM204 286h11l3 34h-12Z"/>
        <path fill="#0a0d1c" d="M190 199c-15 3-23 11-25 26l-5 32 7 3-13 47 17-7 5 11 13-13 10 9 11-9 12 13 6-11 17 7-13-47 8-4-6-31c-3-15-11-23-25-26Z"/>
        <path fill="#0a0d1c" d="M183 181l-5-13 9 3-2-13 10 7 5-12 6 11 10-6-1 12 9-1-6 11c0 13-7 21-16 21s-18-8-19-20Z"/>
        <path fill="none" stroke="#6fa8ff" stroke-width="2" stroke-linecap="round" d="M167 224c2-12 9-19 20-22M162 256l5-31M157 304l12-43M234 224c-2-12-9-19-20-22"/>
        <path fill="#1c2450" d="M199 206h3l5 88-7 6-6-6Z"/>
        <path fill="#0a0d1c" d="m236 250 8 4-4 9-8-3Z"/><path fill="#e9f3ff" d="m241 262 5-2 31 62-3 7-6-5Z"/><path stroke="#0a0d1c" stroke-width="4" stroke-linecap="round" d="m233 267 18-9"/></g></svg>`;
  }
  document.querySelectorAll('.portal').forEach((caja, n) => { caja.innerHTML = portal(n); });

  // Calendario, con la semana empezando en lunes
  let mes = new Date(anio, hoy.getMonth(), 1);
  function calendario() {
    const nombre = mes.toLocaleDateString('ca-ES', { month: 'long', year: 'numeric' }).replace(/ del? /, ' ');
    $('mes').textContent = nombre[0].toUpperCase() + nombre.slice(1);
    const inicio = new Date(mes); inicio.setDate(1 - (mes.getDay() + 6) % 7);
    const celdas = ['dl', 'dt', 'dc', 'dj', 'dv', 'ds', 'dg'].map((l) => el('span', 'letra', l));
    for (let k = 0; k < 42; k++) {
      const d = new Date(inicio); d.setDate(inicio.getDate() + k);
      const c = el('button', d.getMonth() !== mes.getMonth() ? 'otro' : d.toDateString() === hoy.toDateString() ? 'hoy' : '', String(d.getDate()));
      if (c.className === 'hoy') c.setAttribute('aria-current', 'date');
      const q = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      c.setAttribute('aria-label', d.toLocaleDateString('ca-ES', { day: 'numeric', month: 'long' }));
      c.addEventListener('click', () => { ir('calendari'); calendari.mostra(q); });
      const colores = calendari.colors(q);
      if (colores.length) { const p = el('span', 'punts'); p.append(...colores.map((x) => { const i = el('i'); i.style.background = x; return i; })); c.append(p); }
      celdas.push(c);
    }
    $('dias').replaceChildren(...celdas);
  }
  $('antes').addEventListener('click', () => { mes.setMonth(mes.getMonth() - 1); calendario(); });
  $('despues').addEventListener('click', () => { mes.setMonth(mes.getMonth() + 1); calendario(); });

  // Secciones
  const PRONTO = {
    dia: 'Aquí veuràs el resum de cada jornada. És l’última missió d’aquesta llista.',
  };
  function ir(vista) {
    document.querySelectorAll('[data-en]').forEach((s) => { s.hidden = !s.dataset.en.split(' ').includes(vista); });
    document.querySelectorAll('nav [data-ir]').forEach((b) => {
      if (b.dataset.ir === vista) { b.setAttribute('aria-current', 'page'); $('titulo').textContent = b.textContent; }
      else b.removeAttribute('aria-current');
    });
    // Al mòbil, aquests apartats són dins de «Més».
    if ($('full-mes').open) $('full-mes').close();
    let dins = false;
    $('full-mes').querySelectorAll('[data-ir]').forEach((b) => { if (b.dataset.ir === vista) { dins = true; b.setAttribute('aria-current', 'page'); } else b.removeAttribute('aria-current'); });
    $('mes-seccions').classList.toggle('aqui', dins);
    plan.alejar(); economia.dibuixa(); tasques.dibuixa(); salut.dibuixa(); calendari.dibuixa(); llistes.dibuixa(vista); visio.dibuixa(vista);
    if (PRONTO[vista]) {
      $('pronto-icono').setAttribute('href', `#i-${vista}`);
      $('pronto-titulo').textContent = $('titulo').textContent;
      $('pronto-texto').textContent = PRONTO[vista];
    }
    scrollTo(0, 0);
  }
  document.querySelectorAll('[data-ir]').forEach((b) => b.addEventListener('click', () => ir(b.dataset.ir)));

  $('mes-seccions').addEventListener('click', () => $('full-mes').showModal());
  $('full-mes-tanca').addEventListener('click', () => $('full-mes').close());
  $('full-mes').addEventListener('click', (e) => { if (e.target === $('full-mes')) $('full-mes').close(); });
  addEventListener('resize', () => { if (innerWidth > 900 && $('full-mes').open) $('full-mes').close(); });

  const economia = crearEconomia({ pedir, caducada: (e) => caducada(e), nota: (t) => nota(t), servidor });
  const tasques = crearTasques({ pedir, caducada: (e) => caducada(e), nota: (t, a) => nota(t, a), canvia: () => calendari.tasques() });
  const calendari = crearCalendari({ pedir, caducada: (e) => caducada(e), nota: (t) => nota(t), servidor, tasques, canvia: () => calendario() });
  const salut = crearSalut({ pedir, caducada: (e) => caducada(e), nota: (t) => nota(t) });
  const llistes = crearLlistes({ pedir, caducada: (e) => caducada(e), nota: (t, a) => nota(t, a) });
  const visio = crearVisio({ pedir, caducada: (e) => caducada(e), nota: (t) => nota(t) });
  const plan = crearPlan({ pedir, caducada: (e) => caducada(e) });

  // Entrada
  function avisar(id, texto, error = false) { $(id).textContent = texto; $(id).classList.toggle('error', error); }
  function guardarDispositivo(texto) {
    const clave = texto.match(/#dispositivo=([\w-]+)/)?.[1];
    if (clave) localStorage.setItem(DISPOSITIVO, clave);
    return Boolean(clave);
  }
  function mostrarPuerta(texto = '', error = false) {
    clearInterval(reloj);
    for (const id of ['ficha', 'full-mes']) if ($(id).open) $(id).close();
    plan.vaciar(); economia.buida(); tasques.buida(); salut.buida(); calendari.buida(); llistes.buida(); visio.buida();
    proyectos = []; $('proyectos').replaceChildren(); $('nota').textContent = '';
    document.body.classList.add('fuera');
    $('hub').hidden = true;
    $('puerta').hidden = false;
    $('hola').textContent = '';
    const autorizado = Boolean(localStorage.getItem(DISPOSITIVO));
    $('entrada').hidden = !autorizado;
    $('vincular').hidden = autorizado;
    $('codigo').value = ''; $('codigo').disabled = false;
    avisar('aviso', texto, error);
    $(autorizado ? 'codigo' : 'enlace-dispositivo').focus({ preventScroll: true });
  }
  function bloquear(segundos) {
    const fin = Date.now() + segundos * 1000;
    $('codigo').disabled = true;
    const pintar = () => {
      const s = Math.ceil((fin - Date.now()) / 1000);
      if (s <= 0) return mostrarPuerta('Ja ho pots tornar a provar.');
      avisar('aviso', `Massa intents. Ho podràs tornar a provar d’aquí a ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.`, true);
    };
    clearInterval(reloj); reloj = setInterval(pintar, 1000); pintar();
  }
  async function entrar() {
    const campo = $('codigo');
    if (campo.disabled) return;
    if (campo.value.length !== 6) return avisar('aviso', 'El codi té 6 xifres.', true);
    campo.disabled = true; avisar('aviso', 'Comprovant…');
    try {
      const r = await pedir('POST', '/entrar', { codigo: campo.value, dispositivo: localStorage.getItem(DISPOSITIVO) });
      localStorage.setItem(SESION, r.sesion);
      campo.value = '';
      await abrir();
    } catch (e) {
      if (e.status === 429) { campo.value = ''; return bloquear(e.datos.bloqueado); }
      if (e.status === 403 && e.datos.error === 'dispositivo') {
        localStorage.removeItem(DISPOSITIVO); mostrarPuerta();
        return avisar('aviso2', 'Aquest enllaç d’accés ja no val. Enganxa el més recent.', true);
      }
      const quedan = e.datos?.quedan;
      mostrarPuerta(quedan
        ? `Aquest codi no és vàlid o ja s’ha fet servir. Prova amb el següent. ${quedan === 1 ? 'Queda 1 intent' : `Queden ${quedan} intents`}.`
        : 'No puc connectar amb el servidor. Torna-ho a provar d’aquí a un moment.', true);
      campo.classList.add('mal');
    }
  }
  $('codigo').addEventListener('animationend', () => $('codigo').classList.remove('mal'));
  $('codigo').addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
    if (e.target.value.length === 6) entrar();
  });
  $('entrada').addEventListener('submit', (e) => { e.preventDefault(); entrar(); });
  $('vincular').addEventListener('submit', (e) => {
    e.preventDefault();
    const ok = guardarDispositivo($('enlace-dispositivo').value);
    $('enlace-dispositivo').value = '';
    if (ok) mostrarPuerta('Dispositiu desat. Ara escriu el teu codi.');
    else avisar('aviso2', 'Aquest no és l’enllaç d’accés. Ha d’incloure «#dispositivo=».', true);
  });

  // Hub
  function el(tag, clase, texto) {
    const n = document.createElement(tag);
    if (clase) n.className = clase;
    if (texto) n.textContent = texto;
    return n;
  }
  function pintar(datos) {
    proyectos = datos.proyectos;
    $('hola').textContent = `Hola ${datos.nombre}, com estàs?`;
    $('vacio').hidden = proyectos.length > 0;
    $('proyectos').replaceChildren(...proyectos.map((p) => {
      const li = el('li', p.color);
      const editar = el('button', '', 'Edita');
      editar.setAttribute('aria-label', `Edita ${p.nombre}`);
      editar.addEventListener('click', () => abrirFicha(p));
      let abrir = el('span', 'abrir', 'Encara sense enllaç');
      if (/^https?:\/\//i.test(p.enlace)) {
        abrir = el('a', 'abrir', 'Obre');
        abrir.href = p.enlace; abrir.target = '_blank'; abrir.rel = 'noopener noreferrer';
        abrir.setAttribute('aria-label', `Obre ${p.nombre}`);
      }
      li.append(el('span', 'inicial', p.nombre[0].toUpperCase()), el('h3', '', p.nombre), el('p', '', p.detalle), abrir, editar);
      return li;
    }));
  }
  async function abrir() {
    const [datos, datosPlan, datosEco] = await Promise.all([pedir('GET', '/hub'), pedir('GET', '/plan'), pedir('GET', '/economia')]);
    pintar(datos);
    plan.abrir(datos.nombre, datosPlan);
    economia.rep(datosEco);
    salut.obre();
    calendari.obre();
    llistes.obre();
    visio.obre();
    tasques.obre(); // a part: si Todoist va lent, el hub no s'espera
    $('puerta').hidden = true;
    $('hub').hidden = false;
    document.body.classList.remove('fuera');
    ir('inicio');
  }
  function caducada(e) {
    if (e.status !== 401) return false;
    localStorage.removeItem(SESION);
    mostrarPuerta('La sessió s’ha acabat. Escriu un codi nou.');
    return true;
  }
  let temporizador;
  function nota(texto, accio) {
    $('nota').textContent = texto;
    if (accio) {
      const b = el('button', '', accio.text);
      b.addEventListener('click', () => { $('nota').textContent = ''; accio.fes(); });
      $('nota').append(b);
    }
    clearTimeout(temporizador); temporizador = setTimeout(() => { $('nota').textContent = ''; }, accio ? 8000 : 5000);
  }
  $('salir').addEventListener('click', async () => {
    try { await pedir('POST', '/salir'); } catch { /* la sesión caduca sola */ }
    localStorage.removeItem(SESION);
    mostrarPuerta('Has sortit.');
  });
  $('autorizar').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#dispositivo=${localStorage.getItem(DISPOSITIVO)}`);
      nota('Enllaç copiat. Obre’l només en un dispositiu teu.');
    } catch { nota('No he pogut copiar l’enllaç. Fes servir el que vas desar.'); }
  });

  // Ficha de proyecto
  function abrirFicha(p) {
    editando = p?.id ?? null;
    $('ficha-titulo').textContent = p ? 'Edita el projecte' : 'Projecte nou';
    $('p-nombre').value = p?.nombre ?? ''; $('p-detalle').value = p?.detalle ?? ''; $('p-enlace').value = p?.enlace ?? '';
    document.querySelector(`[name=color][value=${p?.color ?? 'coral'}]`).checked = true;
    $('borrar').hidden = !p; $('borrar').textContent = 'Esborra';
    $('ficha-aviso').textContent = '';
    $('ficha').showModal(); $('p-nombre').focus();
  }
  async function cambiar(metodo, id, cuerpo) {
    const botones = $('ficha').querySelectorAll('button');
    botones.forEach((b) => { b.disabled = true; });
    try { pintar(await pedir(metodo, `/proyectos/${id}`, cuerpo)); $('ficha').close(); }
    catch (e) {
      if (!caducada(e)) $('ficha-aviso').textContent = e.status === 400
        ? 'Revisa l’enllaç: ha de començar per https://' : 'No s’ha desat. Comprova la connexió i torna-ho a provar.';
    } finally { botones.forEach((b) => { b.disabled = false; }); }
  }
  $('nuevo').addEventListener('click', () => abrirFicha());
  $('cancelar').addEventListener('click', () => $('ficha').close());
  $('borrar').addEventListener('click', () => {
    if ($('borrar').textContent === 'Esborra') { $('borrar').textContent = 'Sí, esborra'; return; }
    cambiar('DELETE', editando);
  });
  $('ficha-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const nombre = $('p-nombre').value.trim();
    let enlace = $('p-enlace').value.trim();
    if (!nombre) { $('ficha-aviso').textContent = 'Posa un nom al projecte.'; return; }
    if (enlace && !/^[a-z][a-z\d+.-]*:/i.test(enlace)) enlace = `https://${enlace}`;
    cambiar('PUT', editando ?? crypto.randomUUID(), { nombre, detalle: $('p-detalle').value, enlace,
      color: document.querySelector('[name=color]:checked').value });
  });

  // Arranque. La clave del dispositivo se borra de la barra de direcciones al momento.
  async function arrancar() {
    if (location.hash.startsWith('#dispositivo=')) {
      guardarDispositivo(location.hash);
      history.replaceState(null, '', location.pathname);
    }
    if (!localStorage.getItem(SESION)) return mostrarPuerta();
    try { await abrir(); }
    catch (e) { if (!caducada(e)) mostrarPuerta('No puc connectar amb el servidor. Torna-ho a provar d’aquí a un moment.', true); }
  }
  calendario();
  addEventListener('hashchange', arrancar);
  arrancar();
}

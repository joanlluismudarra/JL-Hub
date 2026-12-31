{
  const $ = (id) => document.getElementById(id);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const servidor = local ? 'http://localhost:8787' : document.querySelector('meta[name=servidor]').content;
  const DISPOSITIVO = 'hub.dispositivo', SESION = 'hub.sesion';
  let proyectos = [], editando = null, reloj;

  // Nadie puede incrustar el hub dentro de otra web para engañarte.
  if (window.top !== window.self) { document.body.replaceChildren(); throw new Error('Marco no permitido'); }

  class Fallo extends Error { constructor(status, datos) { super(datos?.error ?? 'red'); this.status = status; this.datos = datos; } }
  async function pedir(metodo, ruta, cuerpo) {
    const headers = {};
    const sesion = localStorage.getItem(SESION);
    if (sesion) headers.Authorization = `Bearer ${sesion}`;
    if (cuerpo) headers['Content-Type'] = 'application/json';
    let r, datos;
    try {
      r = await fetch(servidor + ruta, { method: metodo, headers, body: cuerpo && JSON.stringify(cuerpo) });
      datos = await r.json();
    } catch { throw new Fallo(0); }
    if (!r.ok) throw new Fallo(r.status, datos);
    return datos;
  }

  // Fechas
  const hoy = new Date();
  const anio = hoy.getFullYear();
  const meta = hoy.getMonth() >= 10 ? anio + 1 : anio;
  const dias = Math.round((Date.UTC(anio + 1, 0, 1) - Date.UTC(anio, hoy.getMonth(), hoy.getDate())) / 864e5);
  const fecha = hoy.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const cuenta = dias === 1 ? `Mañana empieza ${anio + 1}.`
    : meta > anio ? `Quedan ${dias} días para ${meta}.` : `Quedan ${dias} días de ${anio}.`;
  $('fecha').textContent = `Hoy es ${fecha}. ${cuenta}`;
  $('titulo-plan').textContent = `Tu ${meta}`;

  // Entrada
  function avisar(id, texto, error = false) { $(id).textContent = texto; $(id).classList.toggle('error', error); }
  function guardarDispositivo(texto) {
    const clave = texto.match(/#dispositivo=([\w-]+)/)?.[1];
    if (clave) localStorage.setItem(DISPOSITIVO, clave);
    return Boolean(clave);
  }
  function mostrarPuerta(texto = '', error = false) {
    clearInterval(reloj);
    if ($('ficha').open) $('ficha').close();
    proyectos = []; $('proyectos').replaceChildren(); $('nota').textContent = '';
    document.body.classList.add('fuera');
    $('hub').hidden = $('menu').hidden = true;
    $('puerta').hidden = false;
    $('hola').textContent = 'Hola';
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
      if (s <= 0) return mostrarPuerta('Ya puedes volver a probar.');
      avisar('aviso', `Demasiados intentos. Podrás probar en ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.`, true);
    };
    clearInterval(reloj); reloj = setInterval(pintar, 1000); pintar();
  }
  async function entrar() {
    const campo = $('codigo');
    if (campo.disabled) return;
    if (campo.value.length !== 6) return avisar('aviso', 'El código tiene 6 cifras.', true);
    campo.disabled = true; avisar('aviso', 'Comprobando…');
    try {
      const r = await pedir('POST', '/entrar', { codigo: campo.value, dispositivo: localStorage.getItem(DISPOSITIVO) });
      localStorage.setItem(SESION, r.sesion);
      campo.value = '';
      await abrir();
    } catch (e) {
      if (e.status === 429) { campo.value = ''; return bloquear(e.datos.bloqueado); }
      if (e.status === 403 && e.datos.error === 'dispositivo') {
        localStorage.removeItem(DISPOSITIVO); mostrarPuerta();
        return avisar('aviso2', 'Este enlace de acceso ya no vale. Pega el más reciente.', true);
      }
      const quedan = e.datos?.quedan;
      mostrarPuerta(quedan
        ? `Ese código no es válido o ya se ha usado. Prueba con el siguiente. ${quedan === 1 ? 'Queda 1 intento' : `Quedan ${quedan} intentos`}.`
        : 'No consigo conectar con el servidor. Prueba otra vez en un momento.', true);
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
    if (ok) mostrarPuerta('Dispositivo guardado. Ahora escribe tu código.');
    else avisar('aviso2', 'Ese no es el enlace de acceso. Tiene que incluir “#dispositivo=”.', true);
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
    $('hola').textContent = `Hola ${datos.nombre}, ¿qué tal estás?`;
    $('vacio').hidden = proyectos.length > 0;
    $('proyectos').replaceChildren(...proyectos.map((p) => {
      const li = el('li', p.color === 'sol' ? 'sol-c' : p.color);
      const editar = el('button', '', 'Editar');
      editar.setAttribute('aria-label', `Editar ${p.nombre}`);
      editar.addEventListener('click', () => abrirFicha(p));
      let abrir = el('span', 'abrir', 'Sin enlace todavía');
      if (/^https?:\/\//i.test(p.enlace)) {
        abrir = el('a', 'abrir', 'Abrir');
        abrir.href = p.enlace; abrir.target = '_blank'; abrir.rel = 'noopener noreferrer';
        abrir.setAttribute('aria-label', `Abrir ${p.nombre}`);
      }
      li.append(el('h3', '', p.nombre), el('p', '', p.detalle), abrir, editar);
      return li;
    }));
  }
  async function abrir() {
    pintar(await pedir('GET', '/hub'));
    $('puerta').hidden = true;
    $('hub').hidden = $('menu').hidden = false;
    document.body.classList.remove('fuera');
    scrollTo(0, 0);
  }
  function caducada(e) {
    if (e.status !== 401) return false;
    localStorage.removeItem(SESION);
    mostrarPuerta('Tu sesión ha terminado. Escribe un código nuevo.');
    return true;
  }
  let temporizador;
  function nota(texto) {
    $('nota').textContent = texto;
    clearTimeout(temporizador); temporizador = setTimeout(() => { $('nota').textContent = ''; }, 5000);
  }
  $('salir').addEventListener('click', async () => {
    try { await pedir('POST', '/salir'); } catch { /* la sesión caduca sola */ }
    localStorage.removeItem(SESION);
    mostrarPuerta('Has salido.');
  });
  $('autorizar').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#dispositivo=${localStorage.getItem(DISPOSITIVO)}`);
      nota('Enlace copiado. Ábrelo solo en un dispositivo tuyo.');
    } catch { nota('No he podido copiar el enlace. Usa el que guardaste.'); }
  });

  // Ficha de proyecto
  function abrirFicha(p) {
    editando = p?.id ?? null;
    $('ficha-titulo').textContent = p ? 'Editar proyecto' : 'Nuevo proyecto';
    $('p-nombre').value = p?.nombre ?? ''; $('p-detalle').value = p?.detalle ?? ''; $('p-enlace').value = p?.enlace ?? '';
    document.querySelector(`[name=color][value=${p?.color ?? 'coral'}]`).checked = true;
    $('borrar').hidden = !p; $('borrar').textContent = 'Borrar';
    $('ficha-aviso').textContent = '';
    $('ficha').showModal(); $('p-nombre').focus();
  }
  async function cambiar(metodo, id, cuerpo) {
    const botones = $('ficha').querySelectorAll('button');
    botones.forEach((b) => { b.disabled = true; });
    try { pintar(await pedir(metodo, `/proyectos/${id}`, cuerpo)); $('ficha').close(); }
    catch (e) {
      if (!caducada(e)) $('ficha-aviso').textContent = e.status === 400
        ? 'Revisa el enlace: tiene que empezar por https://' : 'No se ha guardado. Comprueba la conexión y vuelve a probar.';
    } finally { botones.forEach((b) => { b.disabled = false; }); }
  }
  $('nuevo').addEventListener('click', () => abrirFicha());
  $('cancelar').addEventListener('click', () => $('ficha').close());
  $('borrar').addEventListener('click', () => {
    if ($('borrar').textContent === 'Borrar') { $('borrar').textContent = 'Sí, borrar'; return; }
    cambiar('DELETE', editando);
  });
  $('ficha-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const nombre = $('p-nombre').value.trim();
    let enlace = $('p-enlace').value.trim();
    if (!nombre) { $('ficha-aviso').textContent = 'Ponle un nombre al proyecto.'; return; }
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
    catch (e) { if (!caducada(e)) mostrarPuerta('No consigo conectar con el servidor. Prueba otra vez en un momento.', true); }
  }
  addEventListener('hashchange', arrancar);
  arrancar();
}

// Vision board: una imatge per a l'escriptori i una altra per al mòbil. Són al servidor privat.
function crearVisio({ pedir, caducada, nota }) {
  const $ = (id) => document.getElementById(id);
  const dret = matchMedia('(max-width:900px) and (orientation:portrait)');
  const quina = () => (dret.matches ? 'mobil' : 'escriptori');
  let viu = false, vista = false, torn = 0, urls = {}, blobs = {};

  function pinta() {
    if (!viu || !vista) return;
    const q = quina(), url = urls[q];
    $('vi-obre').hidden = !url;
    if (url && $('vi-imatge').src !== url) $('vi-imatge').src = url;
    if (url && $('visor').open) { $('visor-imatge').src = url; posa(1, 0, 0); }
    $('vi-amplia').disabled = $('vi-baixa').disabled = !url;
    $('vi-peu').textContent = q === 'mobil' ? 'Versió de mòbil. A l’ordinador surt l’horitzontal.' : 'Versió d’escriptori. Al mòbil surt la vertical.';
    if (!url) carrega(q);
  }
  async function carrega(q) {
    const meu = ++torn;
    $('vi-estat').textContent = 'Carregant la imatge…';
    try {
      const blob = await pedir('GET', `/visio/${q}`);
      if (!viu || meu !== torn) return;
      blobs[q] = blob; urls[q] = URL.createObjectURL(blob);
      $('vi-estat').textContent = '';
      pinta();
    } catch (e) {
      if (!viu || meu !== torn || caducada(e)) return;
      $('vi-estat').textContent = e.status === 404 ? 'Encara no hi ha cap imatge. Prem «Canvia» per posar-la.' : 'No he pogut carregar la imatge. Torna a entrar en aquest apartat per provar-ho.';
    }
  }
  dret.addEventListener('change', pinta);

  // Descarrega. A l'iPhone, el menú de compartir és el que deixa desar-la a Fotos.
  async function baixa() {
    const q = quina(), nom = `vision-board-2027-${q}.jpg`;
    const fitxer = new File([blobs[q]], nom, { type: 'image/jpeg' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [fitxer] })) {
      try { await navigator.share({ files: [fitxer] }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a');
    a.href = urls[q]; a.download = nom; a.click();
  }

  // Canvia la imatge. Es desa a la mida original; només es comprimeix si no hi cap.
  async function prepara(fitxer) {
    const mapa = await createImageBitmap(fitxer);
    let escala = Math.min(1, 4096 / Math.max(mapa.width, mapa.height));
    const tela = document.createElement('canvas');
    for (;;) {
      tela.width = Math.round(mapa.width * escala); tela.height = Math.round(mapa.height * escala);
      const c = tela.getContext('2d');
      c.fillStyle = '#fff'; c.fillRect(0, 0, tela.width, tela.height);
      c.drawImage(mapa, 0, 0, tela.width, tela.height);
      for (const qualitat of [.95, .9, .82]) {
        const blob = await new Promise((r) => tela.toBlob(r, 'image/jpeg', qualitat));
        if (blob && blob.size <= 1_800_000) return blob;
      }
      escala *= .8;
    }
  }
  $('vi-fitxer').addEventListener('change', async () => {
    const fitxer = $('vi-fitxer').files[0], q = quina();
    $('vi-fitxer').value = '';
    if (!fitxer) return;
    $('vi-estat').textContent = 'Desant la imatge…';
    let blob;
    try { blob = await prepara(fitxer); }
    catch { $('vi-estat').textContent = 'No puc obrir aquest fitxer. Prova-ho amb un JPG o un PNG.'; return; }
    try {
      await pedir('PUT', `/visio/${q}`, blob);
      if (!viu) return;
      if (urls[q]) URL.revokeObjectURL(urls[q]);
      torn++; blobs[q] = blob; urls[q] = URL.createObjectURL(blob);
      $('vi-estat').textContent = '';
      pinta(); nota('Imatge canviada.');
    } catch (e) { if (viu && !caducada(e)) $('vi-estat').textContent = 'No s’ha desat. Comprova la connexió i torna-ho a provar.'; }
  });
  $('vi-canvia').addEventListener('click', () => $('vi-fitxer').click());
  $('vi-baixa').addEventListener('click', baixa);
  $('visor-baixa').addEventListener('click', baixa);

  // Visor: roda o pinça per ampliar, arrossega per moure't, doble toc per acostar-te.
  const MAX = 8, dits = new Map();
  let z = 1, x = 0, y = 0, abans = null, toc = 0, mogut = false;
  function posa(nz, nx, ny) {
    const i = $('visor-imatge'), marc = $('visor').getBoundingClientRect();
    z = Math.min(MAX, Math.max(1, nz));
    const mx = Math.max(0, (i.offsetWidth * z - marc.width) / 2), my = Math.max(0, (i.offsetHeight * z - marc.height) / 2);
    x = Math.min(mx, Math.max(-mx, nx)); y = Math.min(my, Math.max(-my, ny));
    i.style.transform = `translate(${x}px,${y}px) scale(${z})`;
    $('visor-menys').disabled = z <= 1; $('visor-mes').disabled = z >= MAX;
  }
  // Amplia deixant quiet el punt (px, py) de la pantalla.
  function acosta(factor, px = innerWidth / 2, py = innerHeight / 2) {
    const nz = Math.min(MAX, Math.max(1, z * factor)), f = nz / z, cx = px - innerWidth / 2, cy = py - innerHeight / 2;
    posa(nz, cx - (cx - x) * f, cy - (cy - y) * f);
  }
  const mig = () => {
    const p = [...dits.values()], n = p.length;
    return { x: p.reduce((s, d) => s + d.x, 0) / n, y: p.reduce((s, d) => s + d.y, 0) / n, d: n > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  const zona = $('visor-zona');
  zona.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button) return;
    zona.setPointerCapture(e.pointerId);
    if (!dits.size) mogut = false;
    dits.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (dits.size > 1) mogut = true;
    abans = mig();
  });
  zona.addEventListener('pointermove', (e) => {
    if (!dits.has(e.pointerId)) return;
    dits.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const ara = mig();
    if (Math.hypot(ara.x - abans.x, ara.y - abans.y) < 4 && !mogut) return;
    mogut = true;
    posa(z, x + ara.x - abans.x, y + ara.y - abans.y);
    if (ara.d && abans.d) acosta(ara.d / abans.d, ara.x, ara.y);
    abans = ara;
  });
  function deixa(e) {
    if (!dits.delete(e.pointerId)) return;
    abans = dits.size ? mig() : null;
    if (e.type !== 'pointerup' || dits.size || mogut) return;
    if (e.timeStamp - toc < 320) { toc = 0; if (z > 1) posa(1, 0, 0); else acosta(3, e.clientX, e.clientY); }
    else toc = e.timeStamp;
  }
  zona.addEventListener('pointerup', deixa);
  zona.addEventListener('pointercancel', deixa);
  zona.addEventListener('wheel', (e) => { e.preventDefault(); acosta(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0018)), e.clientX, e.clientY); }, { passive: false });
  $('visor-mes').addEventListener('click', () => acosta(1.6));
  $('visor-menys').addEventListener('click', () => acosta(1 / 1.6));
  $('visor').addEventListener('keydown', (e) => {
    const pas = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
    if (pas) posa(z, x + pas[0], y + pas[1]);
    else if (e.key === '+') acosta(1.6);
    else if (e.key === '-') acosta(1 / 1.6);
    else return;
    e.preventDefault();
  });
  addEventListener('resize', () => { if ($('visor').open) posa(z, x, y); });
  function amplia() {
    const url = urls[quina()];
    if (!url) return;
    dits.clear();
    $('visor-imatge').src = url;
    $('visor').showModal(); $('visor-tanca').focus();
    posa(1, 0, 0);
  }
  $('vi-obre').addEventListener('click', amplia);
  $('vi-amplia').addEventListener('click', amplia);
  $('visor-tanca').addEventListener('click', () => $('visor').close());

  return {
    obre() { viu = true; },
    dibuixa(v) { vista = v === 'vision'; if (vista) $('vi-estat').textContent = ''; pinta(); },
    buida() {
      viu = false; torn++;
      Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
      urls = {}; blobs = {};
      $('vi-imatge').removeAttribute('src'); $('visor-imatge').removeAttribute('src');
      $('vi-obre').hidden = true; $('vi-estat').textContent = '';
      if ($('visor').open) $('visor').close();
    },
  };
}

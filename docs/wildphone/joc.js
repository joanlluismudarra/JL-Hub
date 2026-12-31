// Obre Wild Phone (la pantalla gran) des del hub. La clau que deixa obrir sales la dona el
// servidor privat, només amb la sessió iniciada.
{
  const VERSIO = 'bb32218c76';
  const $ = (id) => document.getElementById(id);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  const servidor = local ? 'http://localhost:8787' : document.querySelector('meta[name=servidor]').content;
  let jugant = false, bloqueig, joc;

  if (window.top !== window.self) { document.body.replaceChildren(); throw new Error('Marc no permès'); }

  function falla(text) {
    $('text').textContent = text;
    $('barra').hidden = true;
  }
  // La pantalla no s'ha d'apagar mentre es juga només amb els mòbils.
  async function desperta() {
    if (!jugant || document.visibilityState !== 'visible') return;
    try { bloqueig = await navigator.wakeLock?.request('screen'); } catch { /* sense permís, res a fer */ }
  }
  document.addEventListener('visibilitychange', desperta);
  addEventListener('beforeunload', (e) => { if (jugant) e.preventDefault(); });

  // Primer s'atura el joc i s'allibera la gràfica: tancar la pestanya de cop, a pantalla completa i
  // amb el joc en marxa, pot deixar encallat el navegador.
  async function surt() {
    if (!jugant) return;
    jugant = false;
    bloqueig?.release().catch(() => {});
    const espera = (ms) => new Promise((be) => { setTimeout(be, ms); });
    await espera(0); // el botó crida des de dins del joc: cal deixar-lo acabar
    if (document.fullscreenElement) await Promise.race([document.exitFullscreen().catch(() => {}), espera(1000)]);
    await Promise.race([joc.Quit().catch(() => {}), espera(1500)]);
    window.close(); // si el navegador no ho permet, torna al hub en aquesta pestanya
    setTimeout(() => { location.href = '../'; }, 300);
  }
  function script(src) {
    return new Promise((be, mal) => {
      const s = document.createElement('script');
      s.src = src; s.onload = be; s.onerror = () => mal(new Error('càrrega'));
      document.head.append(s);
    });
  }

  async function arrenca() {
    const sesion = localStorage.getItem('hub.sesion');
    let r;
    try { r = sesion && await fetch(`${servidor}/wildphone`, { headers: { Authorization: `Bearer ${sesion}` } }); }
    catch { return falla('No puc connectar amb el hub. Comprova la connexió i recarrega la pàgina.'); }
    if (!sesion || r.status === 401) return falla('Primer has d’entrar al hub. Després torna a obrir Wild Phone.');
    if (!r.ok) return falla('El hub no ha pogut donar la clau del joc. Torna-ho a provar d’aquí a un moment.');
    const { clau, servidor: sales } = await r.json();
    // El servidor de sales s'adorm: es desperta mentre es baixa el joc.
    fetch(`${sales.replace(/^ws/, 'http')}/health`, { mode: 'no-cors' }).catch(() => {});

    const f = (nom) => `Build/wildphone.${nom}?v=${VERSIO}`;
    try {
      await script(f('loader.js'));
      joc = await createUnityInstance($('unity-canvas'), {
        dataUrl: f('data.unityweb'), frameworkUrl: f('framework.js.unityweb'), codeUrl: f('wasm.unityweb'),
        streamingAssetsUrl: 'StreamingAssets', companyName: 'Radiants', productName: 'Wild Phone', productVersion: VERSIO,
        wildPhone: { server: sales, secret: clau, quit: surt },
      }, (p) => { $('barra').value = p; });
    } catch (e) {
      console.error(e);
      return falla('No s’ha pogut obrir el joc. Recarrega la pàgina o prova-ho amb Chrome o Edge.');
    }
    $('barra').hidden = true;
    $('text').textContent = 'A punt. F11 també posa la pantalla completa.';
    $('comenca').hidden = false;
    $('comenca').focus();
  }
  $('comenca').addEventListener('click', () => {
    document.documentElement.requestFullscreen?.().catch(() => {});
    $('porta').remove();
    $('unity-canvas').focus();
    jugant = true;
    desperta();
  });
  arrenca();
}

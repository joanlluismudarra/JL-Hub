// El cielo acompaña a la hora real. Se decide antes de pintar para que no parpadee.
{
  const h = new Date().getHours();
  document.documentElement.dataset.cielo =
    h >= 6 && h < 10 ? 'amanecer' : h >= 10 && h < 18 ? 'dia' : h >= 18 && h < 21 ? 'tarde' : 'noche';
}

/** Detección del entorno: app instalada (pantalla de inicio) o pestaña del navegador. */

export function isStandalone(win: Window = window): boolean {
  return (
    win.navigator.standalone === true ||
    (typeof win.matchMedia === 'function' && win.matchMedia('(display-mode: standalone)').matches)
  );
}

export function isIOS(nav: Navigator = navigator): boolean {
  const ua = nav.userAgent;
  // iPadOS se presenta como Mac; se distingue por la pantalla táctil.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1);
}

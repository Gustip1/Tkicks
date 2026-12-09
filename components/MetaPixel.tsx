"use client";
import { useEffect } from 'react';
import { ensurePixel, loadPixelScript } from '@/lib/analytics/metaPixel';
import { isAnalyticsExcluded } from '@/lib/analytics/track';

/**
 * Enciende el píxel de Meta (lib/analytics/metaPixel.ts). Registra la visita
 * apenas hay JavaScript y baja la librería de Meta recién cuando la página
 * terminó de cargar: son ~220 KB que antes competían con las fotos (más de 1 s
 * con datos móviles). A cambio, quien se va en el primer segundo no se cuenta;
 * el dueño lo eligió así.
 *
 * Los cambios de página dentro de la web los registra sola la librería de Meta.
 * No corre en el panel, ni para la sesión de administrador, ni para robots.
 */
export function MetaPixel() {
  useEffect(() => {
    if (window.location.pathname.startsWith('/admin') || isAnalyticsExcluded()) return;
    ensurePixel();
    let idle: number | undefined;
    const start = () => {
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(loadPixelScript, { timeout: 4000 });
      else idle = window.setTimeout(loadPixelScript, 1500);
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => {
      window.removeEventListener('load', start);
      if (idle !== undefined) {
        if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle);
        clearTimeout(idle);
      }
    };
  }, []);

  return null;
}

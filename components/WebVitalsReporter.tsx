"use client";
import { useEffect } from 'react';
import { trackEvent } from '@/lib/analytics/track';
import { VITALS_EVENT } from '@/lib/analytics/vitals';

/**
 * Mide la fluidez real de cada visita (librería web-vitals, de Google) y la
 * guarda con el resto de las analíticas: cuánto tardó en verse la foto principal
 * (LCP), cuánto tardó la web en responder a un toque (INP) y cuánto se movió la
 * página sola (CLS). Se resume en /admin/analytics (lib/analytics/vitals.ts).
 *
 * Un solo evento por carga de página, al salir o cambiar de pestaña, que es
 * cuando esas medidas quedan cerradas. La librería se baja después de la carga:
 * no compite con las fotos. No mide el panel, ni al administrador, ni robots
 * (lo corta `trackEvent`).
 */
export function WebVitalsReporter() {
  useEffect(() => {
    const landing = window.location.pathname;
    if (landing.startsWith('/admin')) return;

    const data: Record<string, number> = {};
    let sent = false;
    let cancelled = false;

    const send = () => {
      if (sent || document.visibilityState !== 'hidden') return;
      // Sin la foto principal medida no hay nada que valga guardar
      if (data.lcp === undefined && data.inp === undefined) return;
      sent = true;
      const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection?.effectiveType;
      trackEvent(VITALS_EVENT, 'performance', {
        ...data,
        landing,
        device: window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop',
        ...(conn ? { conn } : {}),
      });
    };

    const start = () => {
      import('web-vitals')
        .then(({ onLCP, onINP, onCLS, onTTFB }) => {
          if (cancelled) return;
          onLCP((m) => { data.lcp = Math.round(m.value); });
          onINP((m) => { data.inp = Math.round(m.value); });
          onCLS((m) => { data.cls = Math.round(m.value * 1000) / 1000; });
          onTTFB((m) => { data.ttfb = Math.round(m.value); });
        })
        .catch(() => {});
    };

    // La librería escucha la salida en la fase de captura de `window`: este
    // aviso corre después, con las medidas ya cerradas
    window.addEventListener('visibilitychange', send);
    window.addEventListener('pagehide', send);

    let timer: ReturnType<typeof setTimeout> | undefined;
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(start, { timeout: 3000 });
    else timer = setTimeout(start, 1500);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener('visibilitychange', send);
      window.removeEventListener('pagehide', send);
    };
  }, []);

  return null;
}

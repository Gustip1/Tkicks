import { cache } from 'react';
import { SITE_URL } from '@/lib/site';

const FRESH_MS = 10 * 60 * 1000;
let last: { rate: number; at: number } | null = null;

/**
 * El dólar para el primer HTML. Los importes en pesos ("3 × $ 110.333 sin
 * interés") dependían de que el celular bajara el JavaScript y recién ahí
 * pidiera la cotización: hasta entonces cada tarjeta y la ficha mostraban un
 * hueco. Ahora ya vienen escritos y el navegador la vuelve a pedir igual.
 *
 * Se lee de /api/dollar-rate, que responde el CDN sin despertar otra función, y
 * se recuerda mientras viva este servidor. Con un tope corto: si tarda, la
 * página sale sin esperar y los pesos aparecen como antes. Es solo para
 * mostrar; el cobro usa `fetchOfficialDollarRate` en el momento.
 */
export const getPageDollarRate = cache(async (): Promise<number | null> => {
  if (last && Date.now() - last.at < FRESH_MS) return last.rate;
  try {
    const res = await fetch(`${SITE_URL}/api/dollar-rate`, { next: { revalidate: 600 }, signal: AbortSignal.timeout(450) });
    const data = res.ok ? await res.json() : null;
    // 'default' es el valor de emergencia (1000), no una cotización
    if (typeof data?.rate === 'number' && data.rate > 0 && data.source !== 'default') {
      last = { rate: data.rate, at: Date.now() };
      return data.rate;
    }
  } catch {
    // Sin cotización la pide el navegador
  }
  return last?.rate ?? null;
});

import { cache } from 'react';
import { DEFAULT_INSTALLMENTS_PROMO_CONTENT, InstallmentsPromoContent, parseInstallmentsPromo } from '@/lib/homeContent';

/** Etiqueta de caché: al guardar en /admin/ajustes se renuevan todas las páginas que la usan */
export const INSTALLMENTS_PROMO_TAG = 'installments-promo';

/**
 * La promo de 3 cuotas leída en el servidor, para que el primer HTML ya diga lo
 * que corresponde. Antes la web abría siempre como si estuviera apagada ("3
 * cuotas con tarjeta") y un segundo después cambiaba a "sin interés" en el
 * banner, en cada tarjeta y en la ficha.
 *
 * Si la base no responde se abre como apagada (nunca promete de más) y el
 * navegador la vuelve a pedir igual (InstallmentsPromoProvider).
 */
export const getInstallmentsPromo = cache(async (): Promise<InstallmentsPromoContent> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return DEFAULT_INSTALLMENTS_PROMO_CONTENT;
  try {
    const res = await fetch(`${url}/rest/v1/settings?select=value&key=eq.installments_promo`, {
      headers: { apikey: key },
      // Las páginas que se generan en cada visita (catálogo, ficha) no usan esta caché: piden el valor del momento
      next: { revalidate: 300, tags: [INSTALLMENTS_PROMO_TAG] },
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return DEFAULT_INSTALLMENTS_PROMO_CONTENT;
    const rows: unknown = await res.json();
    const value = Array.isArray(rows) ? (rows[0] as { value?: unknown } | undefined)?.value : undefined;
    return value ? parseInstallmentsPromo(value) : DEFAULT_INSTALLMENTS_PROMO_CONTENT;
  } catch {
    return DEFAULT_INSTALLMENTS_PROMO_CONTENT;
  }
});

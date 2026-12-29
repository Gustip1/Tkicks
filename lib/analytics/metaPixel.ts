"use client";
/**
 * Píxel de Meta (Instagram y Facebook): le cuenta a Meta qué hace en la web la
 * gente que llega de los anuncios, para que el Administrador de anuncios pueda
 * atribuir ventas y optimizar a quién le muestra cada uno.
 *
 * Antes solo avisaba que alguien entró (PageView). Ahora manda los eventos
 * estándar de una tienda:
 *   ViewContent (ficha) · AddToCart · InitiateCheckout · AddPaymentInfo ·
 *   Purchase · Lead · Contact · AddToWishlist
 * Salen de los mismos `trackEvent` que alimentan las analíticas propias
 * (lib/analytics/track.ts), así que un evento nuevo se suma en un solo lugar.
 *
 * - Importes en dólares, como los precios de la tienda.
 * - Los productos se identifican por su slug (el de la dirección de la ficha).
 * - No se manda nada de la sesión de administrador ni de robots (lo corta
 *   `trackEvent`), y tampoco datos personales: ni email ni teléfono.
 * - La librería de Meta pesa ~220 KB: se baja después de cargar la página. Lo
 *   que pase antes queda en cola y sale cuando llega.
 */

export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || '1667119744461461';

export type PixelEvent = { name: string; params: Record<string, unknown>; eventId?: string };

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: unknown;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : null);
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : []);

/**
 * Qué evento de Meta corresponde a un evento propio; null si ese evento no le
 * interesa a Meta (la mayoría: son de uso interno).
 */
export function pixelEventFor(name: string, data: Record<string, unknown> = {}): PixelEvent | null {
  const slug = str(data.slug);
  switch (name) {
    case 'product_view': {
      const value = num(data.price);
      return slug ? { name: 'ViewContent', params: { content_ids: [slug], content_type: 'product', content_name: str(data.title) ?? slug, ...(value ? { value, currency: 'USD' } : {}) } } : null;
    }
    case 'add_to_cart': {
      const quantity = num(data.quantity) ?? 1;
      const price = num(data.price);
      if (!slug) return null;
      return {
        name: 'AddToCart',
        params: {
          content_ids: [slug],
          content_type: 'product',
          content_name: str(data.title) ?? slug,
          contents: [{ id: slug, quantity }],
          ...(price ? { value: Math.round(price * quantity * 100) / 100, currency: 'USD' } : {}),
        },
      };
    }
    case 'favorite_added':
      return slug ? { name: 'AddToWishlist', params: { content_ids: [slug], content_type: 'product' } } : null;
    case 'checkout_started': {
      const value = num(data.value_usd);
      const ids = list(data.slugs);
      return { name: 'InitiateCheckout', params: { num_items: num(data.units) ?? ids.length, ...(ids.length ? { content_ids: ids, content_type: 'product' } : {}), ...(value ? { value, currency: 'USD' } : {}) } };
    }
    case 'payment_method_selected':
      return { name: 'AddPaymentInfo', params: {} };
    case 'purchase': {
      const value = num(data.total_usd);
      const order = str(data.order);
      // Sin importe Meta no puede calcular el retorno del anuncio: no se manda a medias
      if (!value) return null;
      const ids = list(data.slugs);
      return {
        name: 'Purchase',
        params: { value, currency: 'USD', ...(ids.length ? { content_ids: ids, content_type: 'product' } : {}), ...(num(data.units) ? { num_items: num(data.units) } : {}), ...(order ? { order_id: order } : {}) },
        // El mismo id sirve para no contar dos veces si algún día se suma el envío desde el servidor
        ...(order ? { eventId: `purchase-${order}` } : {}),
      };
    }
    case 'lead_saved':
    case 'offer_requested':
    case 'installments_link_requested':
    case 'coupon_popup_submitted':
      return { name: 'Lead', params: { content_name: name === 'coupon_popup_submitted' ? 'cupon' : str(data.kind) ?? name, ...(slug ? { content_ids: [slug], content_type: 'product' } : {}) } };
    case 'whatsapp_click':
      return { name: 'Contact', params: slug ? { content_ids: [slug], content_type: 'product' } : {} };
    default:
      return null;
  }
}

/**
 * Deja listo `fbq` aunque la librería todavía no haya bajado: es la misma cola
 * que arma el código oficial de Meta. La primera vez registra el píxel y la
 * visita; lo que se mande después queda atrás en la cola, en orden.
 */
export function ensurePixel(): Fbq | null {
  if (typeof window === 'undefined') return null;
  if (window.fbq) return window.fbq;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = '2.0';
  fbq.queue = [];
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
  fbq('init', META_PIXEL_ID);
  fbq('track', 'PageView');
  return fbq;
}

/** Baja la librería de Meta (una sola vez). Se llama cuando la página ya cargó. */
export function loadPixelScript(): void {
  if (typeof document === 'undefined' || document.getElementById('meta-pixel-lib')) return;
  const s = document.createElement('script');
  s.id = 'meta-pixel-lib';
  s.async = true;
  s.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(s);
}

/** Manda a Meta el evento que corresponda, si corresponde alguno. */
export function sendPixelEvent(name: string, data?: Record<string, unknown>): void {
  try {
    const event = pixelEventFor(name, data);
    if (!event) return;
    const fbq = ensurePixel();
    if (!fbq) return;
    if (event.eventId) fbq('track', event.name, event.params, { eventID: event.eventId });
    else fbq('track', event.name, event.params);
  } catch {
    // La medición nunca rompe la tienda
  }
}

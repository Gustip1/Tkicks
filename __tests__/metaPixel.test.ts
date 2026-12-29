import { describe, it, expect } from 'vitest';
import { pixelEventFor } from '@/lib/analytics/metaPixel';
import nextConfig from '../next.config.mjs';

describe('eventos del píxel de Meta', () => {
  it('la ficha vista y el carrito llevan el producto y el importe en dólares', () => {
    expect(pixelEventFor('product_view', { slug: 'jordan-4', title: 'Jordan 4', price: 325 })).toEqual({
      name: 'ViewContent',
      params: { content_ids: ['jordan-4'], content_type: 'product', content_name: 'Jordan 4', value: 325, currency: 'USD' },
    });
    expect(pixelEventFor('add_to_cart', { slug: 'jordan-4', title: 'Jordan 4', size: '10', quantity: 2, price: 325 })).toEqual({
      name: 'AddToCart',
      params: { content_ids: ['jordan-4'], content_type: 'product', content_name: 'Jordan 4', contents: [{ id: 'jordan-4', quantity: 2 }], value: 650, currency: 'USD' },
    });
  });

  it('el checkout y la compra llevan el total', () => {
    expect(pixelEventFor('checkout_started', { items: 2, units: 3, value_usd: 595.5, slugs: ['a', 'b'] })).toEqual({
      name: 'InitiateCheckout',
      params: { num_items: 3, content_ids: ['a', 'b'], content_type: 'product', value: 595.5, currency: 'USD' },
    });
    expect(pixelEventFor('purchase', { order: 'TK-1042', total_usd: 357.5, method: 'card', slugs: ['a'], units: 1 })).toEqual({
      name: 'Purchase',
      params: { value: 357.5, currency: 'USD', content_ids: ['a'], content_type: 'product', num_items: 1, order_id: 'TK-1042' },
      eventId: 'purchase-TK-1042',
    });
  });

  it('una compra sin importe no se manda: Meta no podría calcular el retorno', () => {
    expect(pixelEventFor('purchase', { order: 'TK-1' })).toBeNull();
    expect(pixelEventFor('purchase', { order: 'TK-1', total_usd: 0 })).toBeNull();
  });

  it('consultas, cupón y WhatsApp', () => {
    expect(pixelEventFor('lead_saved', { kind: 'size_request', slug: 'jordan-4' })).toEqual({ name: 'Lead', params: { content_name: 'size_request', content_ids: ['jordan-4'], content_type: 'product' } });
    expect(pixelEventFor('coupon_popup_submitted', { delivery: 'later' })).toEqual({ name: 'Lead', params: { content_name: 'cupon' } });
    expect(pixelEventFor('whatsapp_click', {})).toEqual({ name: 'Contact', params: {} });
    expect(pixelEventFor('favorite_added', { slug: 'jordan-4', product_id: 'x' })).toEqual({ name: 'AddToWishlist', params: { content_ids: ['jordan-4'], content_type: 'product' } });
    expect(pixelEventFor('payment_method_selected', { method: 'card' })).toEqual({ name: 'AddPaymentInfo', params: {} });
  });

  it('nunca manda datos personales', () => {
    const e = pixelEventFor('lead_saved', { kind: 'offer', slug: 'a', phone: '2644802994', email: 'x@gmail.com', visitor_id: 'v-1' })!;
    expect(JSON.stringify(e)).not.toMatch(/2644802994|gmail|v-1/);
  });

  it('los eventos internos no van a Meta', () => {
    for (const name of ['size_selected', 'web_vitals', 'coupon_popup_shown', 'checkout_field_error', 'engaged_30s', 'product_card_click']) {
      expect(pixelEventFor(name, { slug: 'a' })).toBeNull();
    }
    expect(pixelEventFor('add_to_cart', {})).toBeNull();
    expect(pixelEventFor('product_view', {})).toBeNull();
  });
});

describe('la seguridad de la web deja pasar al píxel de Meta', () => {
  it('Meta puede bajar su librería y mandar los eventos', async () => {
    const [{ headers }] = await nextConfig.headers!();
    const csp = headers.find((h) => h.key === 'Content-Security-Policy')!.value;
    const allowed = (directive: string) => csp.split('; ').find((d) => d.startsWith(`${directive} `))?.split(' ') ?? [];
    expect(allowed('script-src')).toContain('https://connect.facebook.net');
    // Los eventos salen por un formulario en un marco oculto: hacen falta los dos permisos
    expect(allowed('form-action')).toContain('https://www.facebook.com');
    expect(allowed('frame-src')).toContain('https://www.facebook.com');
  });
});

import { describe, it, expect } from 'vitest';
import { brandFromTitle, cleanText, escapeXml, feedImageUrl, feedItem, feedXml, isUsed, storedImageName, type FeedProduct } from '@/lib/productFeed';
import { pixelEventFor } from '@/lib/analytics/metaPixel';

const SITE = 'https://www.tkicks.com.ar';
const PHOTO = 'https://abc.supabase.co/storage/v1/object/public/product-images/1796160510091-tzpjz9w.webp';
const product = (over: Partial<FeedProduct>): FeedProduct => ({
  slug: 'jordan-4-flight-club', title: 'Jordan 4 "Flight Club"', description: 'Todos nuestros productos son 100% originales.', category: 'sneakers', subcategory: null,
  price: 325, sale_price: null, images: [{ url: PHOTO }, { url: PHOTO.replace('tzpjz9w', 'segunda') }], ...over,
});
const opts = { site: SITE, brandName: null as string | null, inStock: true };

describe('catálogo para anuncios', () => {
  it('arma el producto con el mismo identificador que manda el píxel', () => {
    const it = feedItem(product({}), opts)!;
    expect(it).toMatchObject({
      id: 'jordan-4-flight-club', title: 'Jordan 4 "Flight Club"', link: `${SITE}/producto/jordan-4-flight-club`,
      availability: 'in stock', condition: 'new', price: '325.00 USD', salePrice: null, brand: 'Jordan', productType: 'Zapatillas', googleCategory: 187,
    });
    const pixel = pixelEventFor('product_view', { slug: 'jordan-4-flight-club', title: 'Jordan 4', price: 325 })!;
    expect(pixel.params.content_ids).toEqual([it.id]);
    expect(pixel.params.currency).toBe('USD');
  });

  it('las fotos van como JPG servidas por la web, la primera y las demás', () => {
    const it = feedItem(product({}), opts)!;
    expect(it.image).toBe(`${SITE}/catalogo/foto/1796160510091-tzpjz9w.jpg`);
    expect(it.moreImages).toEqual([`${SITE}/catalogo/foto/1796160510091-segunda.jpg`]);
    expect(storedImageName(PHOTO)).toBe('1796160510091-tzpjz9w');
    expect(storedImageName('https://otra.com/foto.webp')).toBeNull();
    expect(storedImageName('https://abc.supabase.co/storage/v1/object/public/product-images/../secreto.webp')).toBeNull();
    expect(feedImageUrl(SITE, 'https://otra.com/foto.jpg')).toBe('https://otra.com/foto.jpg');
  });

  it('en oferta lleva el precio de lista y el rebajado', () => {
    expect(feedItem(product({ price: 215, sale_price: 210 }), opts)).toMatchObject({ price: '215.00 USD', salePrice: '210.00 USD' });
    // una "oferta" que no baja el precio no es oferta
    expect(feedItem(product({ price: 215, sale_price: 215 }), opts)!.salePrice).toBeNull();
    expect(feedItem(product({ price: 215, sale_price: 0 }), opts)!.salePrice).toBeNull();
  });

  it('sin stock sigue en el catálogo como agotado, para que el anuncio se frene solo', () => {
    expect(feedItem(product({}), { ...opts, inStock: false })!.availability).toBe('out of stock');
  });

  it('usado solo si el producto lo dice', () => {
    expect(feedItem(product({ title: 'Jordan 4 Retro SB Navy USED' }), opts)!.condition).toBe('used');
    expect(feedItem(product({ description: 'Par USADO condición 9/10' }), opts)!.condition).toBe('used');
    expect(isUsed('Fused Hoodie', 'Nueva')).toBe(false);
  });

  it('la marca es la cargada; si falta, la del título cuando es conocida; si no, ninguna', () => {
    expect(feedItem(product({ title: 'Vale Forever "PLUTO"', category: 'streetwear', subcategory: 'zip-hoodies' }), { ...opts, brandName: 'Valley' })).toMatchObject({
      brand: 'Valley', productType: 'Streetwear > Zip hoodies', googleCategory: 1604,
    });
    expect(brandFromTitle('YZY YS-01 "Grey"')).toBe('Yeezy');
    expect(brandFromTitle('Nike MInd 001')).toBe('Nike');
    expect(brandFromTitle('Bad Bunny Response "Triple White" (2022)')).toBe('adidas');
    expect(brandFromTitle('Louis Vuitton HandBag')).toBe('Louis Vuitton');
    expect(brandFromTitle('Remera sin marca')).toBeNull();
    expect(feedItem(product({ title: 'Remera sin marca' }), opts)!.brand).toBeNull();
  });

  it('limpia el título y no publica lo que no se puede anunciar', () => {
    expect(feedItem(product({ title: '\tVale Forever  "PLUTO"\n' }), opts)!.title).toBe('Vale Forever "PLUTO"');
    expect(feedItem(product({ images: [] }), opts)).toBeNull();
    expect(feedItem(product({ price: 0 }), opts)).toBeNull();
    expect(feedItem(product({ images: [{ url: 'http://sin-candado.com/a.jpg' }] }), opts)).toBeNull();
    // sin descripción cargada va el nombre
    expect(feedItem(product({ description: '' }), opts)!.description).toBe('Jordan 4 "Flight Club"');
    expect(cleanText('a\u0000b\tc')).toBe('ab c');
  });

  it('el XML es válido aunque los textos traigan comillas, & o <', () => {
    const xml = feedXml([feedItem(product({ title: 'Tom & Jerry <3 "Tee"', description: "It's 100% original & nuevo" }), opts)!, feedItem(product({ slug: 'otro', price: 215, sale_price: 210 }), { ...opts, inStock: false })!], { site: SITE });
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('xmlns:g="http://base.google.com/ns/1.0"');
    expect(xml).toContain('<g:title>Tom &amp; Jerry &lt;3 &quot;Tee&quot;</g:title>');
    expect(xml).toContain('<g:description>It&apos;s 100% original &amp; nuevo</g:description>');
    expect(xml).toContain('<g:sale_price>210.00 USD</g:sale_price>');
    expect(xml).toContain('<g:availability>out of stock</g:availability>');
    expect(xml.match(/<item>/g)).toHaveLength(2);
    expect(xml.match(/<g:id>/g)).toHaveLength(2);
    // sin etiquetas vacías
    expect(xml).not.toMatch(/<g:\w+><\/g:\w+>/);
    expect(escapeXml(`<&>"'`)).toBe('&lt;&amp;&gt;&quot;&apos;');
  });
});

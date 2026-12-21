/**
 * Catálogo de productos para anuncios (dic 2026): la lista de lo que vende la
 * tienda, en el formato que leen Meta (Instagram y Facebook) y Google. Se
 * publica en /catalogo.xml y cada plataforma la vuelve a leer sola, así que un
 * precio o un stock que cambia en el panel cambia también en los anuncios.
 *
 * El `id` de cada producto es su slug: el mismo que manda el píxel en
 * `content_ids` (lib/analytics/metaPixel.ts). Si no coinciden, Meta no puede
 * unir lo que la persona miró con el producto del catálogo y los anuncios de
 * catálogo no funcionan.
 *
 * No se inventa nada: precio en USD como lo carga el dueño, la marca cargada
 * (o la que dice el título, si es una marca conocida) y "usado" solo si el
 * producto lo dice.
 */

export interface FeedProduct {
  slug: string;
  title: string;
  description: string | null;
  category: string | null;
  subcategory?: string | null;
  price: number | string;
  sale_price?: number | string | null;
  images: { url: string }[] | null;
}

export interface FeedItem {
  id: string;
  title: string;
  description: string;
  link: string;
  image: string;
  moreImages: string[];
  availability: 'in stock' | 'out of stock';
  condition: 'new' | 'used';
  /** "325.00 USD" */
  price: string;
  salePrice: string | null;
  brand: string | null;
  productType: string;
  /** Categoría de Google (la usa también Meta): 187 calzado, 1604 ropa */
  googleCategory: number | null;
}

/** Texto en una línea, sin tabulaciones ni caracteres que rompan el XML */
export function cleanText(value: unknown): string {
  return String(value ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

/**
 * Marcas que se reconocen por cómo empieza el título, para los productos que
 * no tienen la marca cargada (las zapatillas, sobre todo). Solo marcas
 * seguras: si el título no empieza con ninguna, el producto va sin marca.
 */
const TITLE_BRANDS: [RegExp, string][] = [
  [/^(air )?jordan\b/i, 'Jordan'],
  [/^nike\b/i, 'Nike'],
  [/^(yeezy|yzy)\b/i, 'Yeezy'],
  [/^adidas\b/i, 'adidas'],
  [/^bad bunny (response|forum|campus|gazelle)\b/i, 'adidas'],
  [/^new balance\b/i, 'New Balance'],
  [/^asics\b/i, 'ASICS'],
  [/^louis vuitton\b/i, 'Louis Vuitton'],
  [/^alo\b/i, 'Alo'],
  [/^supreme\b/i, 'Supreme'],
];

export function brandFromTitle(title: string): string | null {
  const t = cleanText(title);
  return TITLE_BRANDS.find(([re]) => re.test(t))?.[1] ?? null;
}

/** Usado solo si el título o la descripción lo dicen */
export function isUsed(title: string, description: string | null): boolean {
  return /\b(used|usad[oa]s?)\b/i.test(`${title} ${description ?? ''}`);
}

const SUBCATEGORY_LABELS: Record<string, string> = {
  'zip-hoodies': 'Zip hoodies',
  hoodies: 'Hoodies',
  remeras: 'Remeras',
  sweaters: 'Sweaters',
  pantalones: 'Pantalones',
  accesorios: 'Accesorios',
};

/** Nombre de archivo de una foto subida a la tienda (product-images), sin extensión; null si es otra cosa */
export function storedImageName(url: string): string | null {
  const m = /\/storage\/v1\/object\/public\/product-images\/([\w-]{1,80})\.(webp|png|jpe?g)$/i.exec(url);
  return m ? m[1] : null;
}

/**
 * La foto como JPG servida por la web (/catalogo/foto/…). Las fotos de la
 * tienda están en WebP y Meta solo asegura JPG y PNG en los catálogos.
 */
export function feedImageUrl(site: string, url: string): string {
  const name = storedImageName(url);
  return name ? `${site}/catalogo/foto/${name}.jpg` : url;
}

const money = (n: number) => `${n.toFixed(2)} USD`;

/** El producto como ítem del catálogo; null si no se puede anunciar (sin foto o sin precio) */
export function feedItem(product: FeedProduct, opts: { site: string; brandName: string | null; inStock: boolean }): FeedItem | null {
  const title = cleanText(product.title);
  const slug = cleanText(product.slug);
  const price = Number(product.price);
  const photos = (product.images ?? []).map((i) => i?.url).filter((u): u is string => typeof u === 'string' && /^https:\/\//.test(u));
  if (!slug || !title || !(price > 0) || photos.length === 0) return null;

  const sale = Number(product.sale_price);
  const onSale = sale > 0 && sale < price;
  const described = cleanText(product.description);
  const sneakers = product.category === 'sneakers';
  const sub = product.subcategory ? SUBCATEGORY_LABELS[product.subcategory] ?? null : null;

  return {
    id: slug,
    title: title.slice(0, 150),
    // Meta exige descripción; si no hay una cargada va el nombre, que es lo único seguro
    description: (described.length >= 10 ? described : title).slice(0, 5000),
    link: `${opts.site}/producto/${slug}`,
    image: feedImageUrl(opts.site, photos[0]),
    moreImages: photos.slice(1, 10).map((u) => feedImageUrl(opts.site, u)),
    availability: opts.inStock ? 'in stock' : 'out of stock',
    condition: isUsed(title, product.description) ? 'used' : 'new',
    price: money(price),
    salePrice: onSale ? money(sale) : null,
    brand: cleanText(opts.brandName) || brandFromTitle(title),
    productType: sneakers ? 'Zapatillas' : sub ? `Streetwear > ${sub}` : 'Streetwear',
    googleCategory: sneakers ? 187 : product.subcategory === 'accesorios' ? null : 1604,
  };
}

/** El catálogo completo en RSS 2.0 con los campos `g:` (lo leen Meta y Google Merchant Center) */
export function feedXml(items: FeedItem[], opts: { site: string }): string {
  const tag = (name: string, value: string | number | null) => (value === null || value === '' ? '' : `\n      <g:${name}>${escapeXml(String(value))}</g:${name}>`);
  const body = items
    .map(
      (it) =>
        `    <item>${tag('id', it.id)}${tag('title', it.title)}${tag('description', it.description)}${tag('link', it.link)}${tag('image_link', it.image)}${it.moreImages
          .map((u) => tag('additional_image_link', u))
          .join('')}${tag('availability', it.availability)}${tag('condition', it.condition)}${tag('price', it.price)}${tag('sale_price', it.salePrice)}${tag('brand', it.brand)}${tag(
          'product_type',
          it.productType
        )}${tag('google_product_category', it.googleCategory)}\n    </item>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Tkicks</title>
    <link>${escapeXml(opts.site)}</link>
    <description>Sneakers y streetwear originales</description>
${body}
  </channel>
</rss>
`;
}

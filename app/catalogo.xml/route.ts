import { createClient } from '@supabase/supabase-js';
import { SITE_URL } from '@/lib/site';
import { feedItem, feedXml, type FeedItem, type FeedProduct } from '@/lib/productFeed';

/**
 * Catálogo de productos para anuncios de Meta y Google (lib/productFeed.ts).
 * La dirección https://www.tkicks.com.ar/catalogo.xml se carga una sola vez en
 * el Administrador de comercio de Meta (catálogo → orígenes de datos → lista
 * de datos programada); después Meta la relee sola.
 *
 * Se arma con lo mismo que ve la tienda (clave pública): solo productos
 * activos. El CDN la guarda 15 minutos para que no se genere en cada lectura.
 */
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export async function GET() {
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const [{ data: products, error }, { data: variants }, { data: brands }] = await Promise.all([
    supabase.from('products').select('id, slug, title, description, category, subcategory, brand, price, sale_price, images').eq('active', true).order('created_at', { ascending: false }).limit(2000),
    supabase.from('product_variants').select('product_id, stock').gt('stock', 0).limit(10000),
    supabase.from('brands').select('slug, name').limit(500),
  ]);

  // Sin productos por un error no se publica un catálogo vacío: Meta lo tomaría
  // como que se sacó todo de la venta y pausaría los anuncios
  if (error || !products) {
    return new Response('No se pudo armar el catálogo', { status: 503, headers: { 'Retry-After': '300', 'Cache-Control': 'no-store' } });
  }

  const withStock = new Set((variants ?? []).map((v) => v.product_id as string));
  const brandNames = new Map((brands ?? []).map((b) => [b.slug as string, b.name as string]));
  const items = products
    .map((p) => feedItem(p as unknown as FeedProduct, { site: SITE_URL, brandName: p.brand ? brandNames.get(p.brand) ?? null : null, inStock: withStock.has(p.id) }))
    .filter((it): it is FeedItem => it !== null);

  return new Response(feedXml(items, { site: SITE_URL }), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=900, stale-while-revalidate=3600',
    },
  });
}

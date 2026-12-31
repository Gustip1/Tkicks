import { createClient } from '@supabase/supabase-js';
import { Product, StreetWearSubcategory, subcategoriesOf } from '@/types/db';
import { HeroSection } from '@/components/landing/HeroSection';
import { CategoryShowcase, CATEGORY_TILES, CategoryTileConfig } from '@/components/landing/CategoryShowcase';
import { HomeProductGrid } from '@/components/landing/HomeProductGrid';
import { HomepageBrands, HomeBrandEntry, DEFAULT_HOME_BRAND_ENTRIES } from '@/components/landing/HomepageBrands';
import { Reviews, Review } from '@/components/landing/Reviews';
import { HowToBuy } from '@/components/landing/HowToBuy';
import { TrustSection } from '@/components/landing/TrustSection';
import { Faq } from '@/components/landing/Faq';
import { RecentlyViewed } from '@/components/landing/RecentlyViewed';
import { faqJsonLd } from '@/lib/trust';
import { getInstallmentsPromo } from '@/lib/installmentsPromo';
import { getLiveNow } from '@/lib/live/server';
import { LiveShortcuts } from '@/components/live/LiveShortcuts';
import { getInstagramPosts } from '@/lib/instagram';
import { InstagramFeed } from '@/components/landing/InstagramFeed';
import { PromoBanner } from '@/components/promo/PromoBanner';
import { Campaign } from '@/components/promo/Campaign';
import { GiveawayInlinePriceClue } from '@/components/giveaway/GiveawayClue';
import {
  HeroContent,
  DEFAULT_HERO_CONTENT,
  HowToBuyContent,
  DEFAULT_HOW_TO_BUY_CONTENT,
  PromoBannerContent,
  DEFAULT_PROMO_BANNER_CONTENT,
  parseBrandsVisible,
  parseTrustStats,
  TrustStat,
} from '@/lib/homeContent';

// ISR: la home se sirve estática y se refresca cada 5 minutos,
// así los nuevos ingresos aparecen en el primer render (sin skeletons).
export const revalidate = 300;

const SETTINGS_KEYS = [
  'homepage_hero',
  'homepage_how_to_buy',
  'homepage_banner',
  'homepage_categories',
  'homepage_brands',
  'homepage_reviews',
  'homepage_brands_visible',
  'homepage_stats',
] as const;

interface HomeContent {
  hero: HeroContent;
  howToBuy: HowToBuyContent;
  banner: PromoBannerContent;
  categoryImages: Record<string, string>;
  brandEntries: HomeBrandEntry[];
  brandsVisible: number;
  reviews: Review[];
  stats: TrustStat[];
  brandCount: number;
}

function supabaseAnon() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

/**
 * Resuelve las imágenes de categorías: primero lo configurado a mano desde
 * /admin/portada, y para las que falten, la última foto de producto de esa
 * subcategoría. Antes esto vivía en CategoryShowcase (client, 1-4 requests
 * propios); ahora es una sola pasada server-side.
 */
async function resolveCategoryImages(
  supabase: ReturnType<typeof supabaseAnon>,
  configuredCats: CategoryTileConfig[] | undefined
): Promise<Record<string, string>> {
  const configured: Record<string, string> = {};
  if (Array.isArray(configuredCats)) {
    configuredCats.forEach((t) => {
      if (t?.sub && t?.url) configured[t.sub] = t.url;
    });
  }

  const missing = CATEGORY_TILES.filter((c) => !configured[c.sub]);
  if (missing.length === 0) return configured;

  const fallbacks = await Promise.all(
    missing.map((c) => {
      // "sneakers" es una categoría propia, no una subcategoría de streetwear
      const query = supabase.from('products').select('images').eq('active', true);
      return (c.sub === 'sneakers'
        ? query.eq('category', 'sneakers')
        : query.in('subcategory', subcategoriesOf(c.sub as StreetWearSubcategory)))
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
    })
  );

  const map = { ...configured };
  fallbacks.forEach((res, i) => {
    const imgs = (res.data as any)?.images as { url: string }[] | undefined;
    if (imgs?.length) map[missing[i].sub] = imgs[imgs.length - 1].url;
  });
  return map;
}

/**
 * Trae los productos de TODOS los carruseles de marca en, como mucho, dos
 * queries (una para todas las marcas vía `.in()`, otra para "sneakers" por
 * categoría) en vez de una request por carrusel — antes eran 5 requests
 * client-side independientes (una por BrandShowcase montado).
 */
async function getHomeBrandProducts(
  supabase: ReturnType<typeof supabaseAnon>,
  entries: HomeBrandEntry[]
): Promise<Record<string, Product[]>> {
  const PER_ENTRY_LIMIT = 10;
  const brandEntries = entries.filter((e) => e.kind === 'brand' && e.slug);
  const sneakersEntry = entries.find((e) => e.kind === 'sneakers');

  const [brandRes, sneakersRes] = await Promise.all([
    brandEntries.length > 0
      ? supabase
          .from('products')
          .select('*, product_variants(stock,size)')
          .eq('active', true)
          .in('brand', brandEntries.map((e) => e.slug!))
          .order('created_at', { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [] as unknown[] }),
    sneakersEntry
      ? supabase
          .from('products')
          .select('*, product_variants(stock,size)')
          .eq('active', true)
          .eq('category', 'sneakers')
          .order('created_at', { ascending: false })
          .limit(PER_ENTRY_LIMIT)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);

  const allBrandProducts = (brandRes.data ?? []) as unknown as Product[];
  const byEntry: Record<string, Product[]> = {};

  for (const e of brandEntries) {
    byEntry[e.id] = allBrandProducts.filter((p: any) => p.brand === e.slug).slice(0, PER_ENTRY_LIMIT);
  }

  if (sneakersEntry) {
    byEntry[sneakersEntry.id] = (sneakersRes.data ?? []) as unknown as Product[];
  }

  return byEntry;
}

async function getHomeContent(): Promise<HomeContent> {
  const supabase = supabaseAnon();

  const { data } = await supabase
    .from('settings')
    .select('key, value')
    .in('key', SETTINGS_KEYS);

  const byKey = new Map((data ?? []).map((row) => [row.key, row.value]));

  // Cuántas marcas hay activas: es un dato real que se muestra en las opiniones
  const { count: brandCount } = await supabase
    .from('brands')
    .select('id', { count: 'exact', head: true })
    .eq('active', true);

  const rawBrandEntries = byKey.get('homepage_brands') as HomeBrandEntry[] | undefined;
  const brandEntries = Array.isArray(rawBrandEntries) && rawBrandEntries.length > 0
    ? rawBrandEntries
    : DEFAULT_HOME_BRAND_ENTRIES;

  const rawReviews = byKey.get('homepage_reviews') as Review[] | undefined;

  const categoryImages = await resolveCategoryImages(
    supabase,
    byKey.get('homepage_categories') as CategoryTileConfig[] | undefined
  );

  return {
    hero: { ...DEFAULT_HERO_CONTENT, ...(byKey.get('homepage_hero') as Partial<HeroContent> | undefined) },
    howToBuy: { ...DEFAULT_HOW_TO_BUY_CONTENT, ...(byKey.get('homepage_how_to_buy') as Partial<HowToBuyContent> | undefined) },
    banner: { ...DEFAULT_PROMO_BANNER_CONTENT, ...(byKey.get('homepage_banner') as Partial<PromoBannerContent> | undefined) },
    categoryImages,
    brandEntries,
    brandsVisible: parseBrandsVisible(byKey.get('homepage_brands_visible')),
    reviews: Array.isArray(rawReviews) ? rawReviews : [],
    stats: parseTrustStats(byKey.get('homepage_stats')),
    brandCount: brandCount ?? 0,
  };
}

const HOME_GRID_SIZE = 8;

const inStock = (p: any) => (p.product_variants ?? []).some((v: any) => Number(v.stock) > 0);

/**
 * Los productos de la grilla de la portada: los marcados como "nuevo ingreso"
 * (o lo último del catálogo si no hay), los que tienen stock primero, y nunca
 * uno agotado arriba. También devuelve cuántos hay a la venta.
 */
async function getHomeProducts(): Promise<{ products: Product[]; total: number }> {
  // Cliente anónimo sin cookies: mantiene la página estática (ISR)
  const supabase = supabaseAnon();

  const [{ data: newArrivals }, { data: latest }, { data: all }] = await Promise.all([
    supabase.from('products').select('*, product_variants(stock,size)').eq('active', true).eq('is_new', true)
      .order('created_at', { ascending: false }).limit(24),
    supabase.from('products').select('*, product_variants(stock,size)').eq('active', true)
      .order('created_at', { ascending: false }).limit(24),
    supabase.from('products').select('id, product_variants(stock)').eq('active', true).limit(2000),
  ]);

  // Primero los nuevos con stock; si no alcanzan, se completa con lo último que tiene stock
  const seen = new Set<string>();
  const picked: any[] = [];
  for (const p of [...(newArrivals ?? []).filter(inStock), ...(latest ?? []).filter(inStock)]) {
    if (picked.length >= HOME_GRID_SIZE) break;
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    picked.push(p);
  }

  return {
    products: picked as unknown as Product[],
    total: (all ?? []).filter(inStock).length,
  };
}

const MOST_SAVED_MIN = 4;

/**
 * Los más guardados de la semana: sale de los corazones reales (evento
 * `favorite_added` de las analíticas), contando una vez por visita. Con menos
 * de 4 productos guardados no se muestra la sección: nunca se rellena.
 */
async function getMostSaved(): Promise<Product[]> {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return [];
  try {
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const { data: events } = await admin
      .from('analytics_events')
      .select('session_id, event_data')
      .eq('event_name', 'favorite_added')
      .gte('created_at', since)
      .limit(5000);

    const sessionsByProduct = new Map<string, Set<string>>();
    for (const e of events ?? []) {
      const id = (e.event_data as any)?.product_id;
      if (typeof id !== 'string') continue;
      if (!sessionsByProduct.has(id)) sessionsByProduct.set(id, new Set());
      sessionsByProduct.get(id)!.add(e.session_id);
    }
    const ranked = Array.from(sessionsByProduct.entries())
      .sort((a, b) => b[1].size - a[1].size)
      .slice(0, 16)
      .map(([id]) => id);
    if (ranked.length < MOST_SAVED_MIN) return [];

    const { data: products } = await supabaseAnon()
      .from('products')
      .select('*, product_variants(stock,size)')
      .eq('active', true)
      .in('id', ranked);
    const byId = new Map((products ?? []).map((p: any) => [p.id, p]));
    const list = ranked.map((id) => byId.get(id)).filter((p) => p && inStock(p)).slice(0, 8);
    return list.length >= MOST_SAVED_MIN ? (list as unknown as Product[]) : [];
  } catch {
    return [];
  }
}

export default async function HomePage() {
  const [{ products, total }, content, mostSaved, promo, instagramPosts, live] = await Promise.all([
    getHomeProducts(),
    getHomeContent(),
    getMostSaved(),
    getInstallmentsPromo(),
    getInstagramPosts(8).catch(() => []),
    getLiveNow(),
  ]);

  const brandProducts = await getHomeBrandProducts(supabaseAnon(), content.brandEntries);

  return (
    // Las franjas se apilan pegadas hasta el footer, como en apple.com
    <div className="-mb-3 md:-mb-8">
      {/* Hero — sólo la marca, en una línea, y las dos píldoras */}
      <HeroSection content={content.hero} />

      {/* Rifas y subastas: lo primero mientras haya algo abierto; si no, no aparece */}
      <LiveShortcuts live={live} />

      {/* Banner promocional — solo se muestra si está habilitado desde /admin/portada */}
      <PromoBanner content={content.banner} />

      {/* Elegí tu estilo — las categorías con fotos grandes */}
      <CategoryShowcase images={content.categoryImages} />

      {/* Envío gratis y, con la promo activa, 3 cuotas sin interés: sobre la misma franja gris */}
      <Campaign />

      {/* Recién llegados en grilla: lo que tiene stock primero */}
      <HomeProductGrid products={products} total={total} />

      {/* Clue sorteo */}
      <div className="flex justify-center py-1 bg-white">
        <GiveawayInlinePriceClue clueId="/" label="Inicio" position={0} digit="2" />
      </div>

      {/* Comprá tranquilo — las garantías, antes de seguir mirando productos */}
      <TrustSection />

      {/* Vistos recientemente — solo para quien ya estuvo mirando productos */}
      <RecentlyViewed className="bleed tile-light px-4 md:px-10 pt-10 md:pt-[72px] pb-10 md:pb-[72px] [&>*]:mx-auto [&>*]:max-w-[1360px]" />

      {/* Carruseles por marca — configurables desde /admin/portada */}
      <HomepageBrands entries={content.brandEntries} productsByEntry={brandProducts} visibleCount={content.brandsVisible} />

      {/* Los más guardados de la semana — solo aparece con corazones reales suficientes */}
      <HomeProductGrid
        products={mostSaved}
        title="Los más guardados de la semana"
        headingId="most-saved-title"
        tone="parchment"
      />

      {/* Opiniones — al final: en el medio cortaban el recorrido de productos y
          ocupaban una pantalla entera en el celular. Acá refuerzan la confianza
          justo antes de "Cómo comprar". */}
      <Reviews reviews={content.reviews} stats={content.stats} brandCount={content.brandCount} />

      {/* Feed de Instagram @tkicks.gp — se oculta sola si no hay token cargado */}
      <InstagramFeed posts={instagramPosts} />

      {/* Preguntas frecuentes — lo que duda quien nunca nos compró */}
      <Faq />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(promo.active)).replace(/</g, '\\u003c') }}
      />

      {/* Cómo comprar — último bloque antes del footer */}
      <HowToBuy content={content.howToBuy} />
    </div>
  );
}

"use client";
import { useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { Product, ProductVariant } from '@/types/db';
import { cn } from '@/lib/utils';
import { AddToCart } from './AddToCart';
import { MakeOffer } from './MakeOffer';
import { BuyBar } from './BuyBar';
import { RelatedProducts } from './RelatedProducts';
import { ImageCarousel } from '@/components/pdp/ImageCarousel';
import { PaymentCards } from '@/components/pdp/PaymentCards';
import { FavoriteButton } from '@/components/catalog/FavoriteButton';
import { Reviews, type Review } from '@/components/landing/Reviews';
import { FaqList } from '@/components/landing/Faq';
import { RecentlyViewed } from '@/components/landing/RecentlyViewed';
import { FAQ, FAQ_PRODUCT_IDS } from '@/lib/trust';
import { useRecentStore } from '@/store/recent';
import { useDolarRate } from '@/components/DolarRateProvider';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { useComingSoon } from '@/components/ComingSoonProvider';
import { GiveawayInlinePriceClue, getProductClueInfo } from '@/components/giveaway/GiveawayClue';
import { Eye, ShieldCheck, Truck, CreditCard, Store } from 'lucide-react';
import type { ProductViews } from '@/lib/productViews';
import { extractFromDescription, garmentKind, parseSizeFit, parseSizeGuide } from '@/lib/sizeGuide';
import { trackPixelOnly } from '@/lib/analytics/track';
import { useProductNav, samePath } from '@/store/productNav';

/**
 * Ficha de producto (parte interactiva). Los datos llegan resueltos desde el
 * servidor (page.tsx): el producto se ve en el primer render, sin esqueleto
 * ni un segundo viaje a la base desde el celular.
 */
const PRODUCT_FAQ = FAQ.filter((f) => FAQ_PRODUCT_IDS.includes(f.id)).sort(
  (a, b) => FAQ_PRODUCT_IDS.indexOf(a.id) - FAQ_PRODUCT_IDS.indexOf(b.id)
);

export function ProductView({
  product,
  variants,
  offersEnabled,
  reviews = [],
  views = null,
}: {
  product: Product;
  variants: ProductVariant[];
  offersEnabled: boolean;
  /** Opiniones reales cargadas en /admin/opiniones */
  reviews?: Review[];
  /** Visitas reales de la ficha; null si son pocas para mostrarlas */
  views?: ProductViews | null;
}) {
  // Queda en "vistos recientemente" de este dispositivo
  const see = useRecentStore((st) => st.see);
  useEffect(() => {
    see(product.id);
  }, [product.id, see]);

  // Meta: qué producto miró (para atribuir ventas a los anuncios y armar públicos)
  useEffect(() => {
    const sale = product.sale_price != null && Number(product.sale_price) > 0 ? Number(product.sale_price) : Number(product.price);
    trackPixelOnly('product_view', { slug: product.slug, title: product.title, price: sale });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id]);

  // Llegó desde una tarjeta, con la vista previa ya en pantalla (lib/productPreview.ts):
  // la ficha ocupa su lugar sin volver a entrar, y la foto arranca con la miniatura.
  // Se decide una sola vez, al montar; en la carga directa siempre es null.
  const preview = useRef<{ image: string | null } | null | undefined>(undefined);
  if (preview.current === undefined) {
    const pending = useProductNav.getState().pending;
    preview.current =
      pending && samePath(pending.href, `/producto/${product.slug}`) ? { image: pending.image } : null;
  }
  const fromPreview = preview.current !== null;

  const { rate: dolarOficial } = useDolarRate();
  const { active: promoOn } = useInstallmentsPromo();
  const { isComingSoon: comingSoonFlag, eta: comingSoonEta } = useComingSoon(product.id);

  const hasSale    = product.sale_price != null && Number(product.sale_price) > 0;
  const activePrice = hasSale ? Number(product.sale_price) : Number(product.price);
  const priceInArs = activePrice * dolarOficial;
  const discountPct = hasSale ? Math.round((1 - activePrice / Number(product.price)) * 100) : 0;
  const productClueInfo = getProductClueInfo(product.slug, product.category);
  const isComingSoon = comingSoonFlag;

  // Guía de talles: la cargada en el admin; si todavía no hay (o falta la
  // columna en la base), la que estaba escrita en la descripción, y esas
  // líneas salen de la descripción para no mostrar lo mismo dos veces.
  const kind = garmentKind(product.category, product.subcategory, product.title);
  const { guide, description } = useMemo(() => {
    const stored = parseSizeGuide(product.size_guide);
    if (!kind || stored) return { guide: kind ? stored : null, description: product.description };
    const sizes = variants.map((v) => v.size);
    const found = extractFromDescription(product.description, sizes);
    // Solo los talles que existen: una medida de otro talle confundiría
    const keys = new Set(sizes.map((s) => s.trim().toLowerCase()));
    const rows = found.guide?.rows.filter((r) => !sizes.length || keys.has(r.size.trim().toLowerCase())) ?? [];
    return rows.length
      ? { guide: { rows }, description: found.cleaned }
      : { guide: null, description: product.description };
  }, [kind, product.size_guide, product.description, variants]);

  return (
    <div className={cn('max-w-7xl mx-auto bg-white min-h-screen pb-24', !fromPreview && 'animate-fadeIn')}>
      {/* Breadcrumb */}
      <nav className="mb-4 md:mb-6 flex items-center gap-1.5 md:gap-2 text-xs md:text-sm text-gray-600 font-bold" aria-label="Ruta de navegación">
        <Link href="/" className="hit-44 hover:text-gray-900 transition-colors">Inicio</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/productos?${product.category}`} className="hit-44 hover:text-gray-900 transition-colors capitalize">
          {product.category}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-gray-900 font-black truncate max-w-[120px] md:max-w-[200px]" aria-current="page">{product.title}</span>
      </nav>

      <div className="grid grid-cols-1 gap-3 md:gap-8 lg:gap-16 md:grid-cols-2">
        {/* Image section */}
        <div className="md:sticky md:top-20 md:self-start">
          <ImageCarousel
            images={product.images || []}
            placeholder={preview.current?.image}
            action={<FavoriteButton productId={product.id} slug={product.slug} title={product.title} className="!h-11 !w-11" />}
            badge={
              // Lo primero que se ve de la ficha: que es original (como el "Autenticado" de OneKickz)
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[12px] font-semibold text-[#1d1d1f] backdrop-blur-md">
                <ShieldCheck className="h-3.5 w-3.5 text-[#0071e3]" aria-hidden /> 100% original
              </span>
            }
          />
        </div>
        
        {/* Product info section */}
        <div className="space-y-3 md:space-y-6">
          {/* Eyebrow + título, como la página "Comprar" de apple.com */}
          <div className={fromPreview ? undefined : 'hero-rise'}>
            {isComingSoon ? (
              <p className="t-caption font-semibold text-[#b64400]">
                Próximo ingreso{comingSoonEta && ` · ${comingSoonEta}`}
              </p>
            ) : hasSale ? (
              <p className="t-caption font-semibold text-red-600">Oferta</p>
            ) : product.is_new ? (
              <p className="t-caption font-semibold text-[#b64400]">Nuevo</p>
            ) : (
              <p className="t-caption text-gray-600 capitalize">{product.category}</p>
            )}
            <h1 className="t-display mt-1.5">{product.title}</h1>
          </div>

          {/* Description */}
          {description && (
            <p className="t-body text-gray-600 whitespace-pre-wrap">
              {description}
            </p>
          )}

          {/* Cuántas personas la vieron: dato real de las visitas, solo si suma */}
          {views && (
            <p className="flex items-center gap-1.5 t-caption text-gray-600">
              <Eye className="h-4 w-4 shrink-0 text-gray-900" aria-hidden />
              <span>
                <strong className="font-semibold text-gray-900 tabular-nums">{views.count} personas</strong> lo vieron {views.period}
              </span>
            </p>
          )}

          {/* Precio: el USD manda; debajo, cómo se paga en pesos */}
          <div className="space-y-4 border-b border-[#d6d6d6] pb-5 md:pb-6">
            <div>
              <div className="flex flex-wrap items-baseline gap-x-2.5">
                <span className="text-[28px] font-semibold leading-[1.14] tracking-[-0.022em] text-gray-900 tabular-nums md:text-[34px]">
                  ${activePrice.toFixed(2)}
                  <span className="ml-1 text-[17px] font-normal tracking-[-0.022em] text-gray-600">USD</span>
                </span>
                {hasSale && <span className="t-body text-gray-600 line-through tabular-nums">${Number(product.price).toFixed(2)}</span>}
                {hasSale && discountPct > 0 && <span className="t-caption font-semibold text-red-600">-{discountPct}%</span>}
                {productClueInfo && (
                  <GiveawayInlinePriceClue
                    clueId={`producto:${product.slug}`}
                    label={`Producto: ${product.title}`}
                    position={productClueInfo.position}
                    digit={productClueInfo.digit}
                  />
                )}
              </div>
              {hasSale && (
                <p className="mt-1 t-caption text-red-600">Ahorrás ${(Number(product.price) - activePrice).toFixed(0)} USD</p>
              )}
            </div>
            <PaymentCards priceUsd={activePrice} />
            <p className="text-[12px] leading-[1.4] text-gray-600 [text-wrap:pretty]">
              Pesos al dólar oficial de hoy. El valor en USD es de referencia.
            </p>
          </div>

          {/* Aviso de compra anticipada — producto en camino al showroom */}
          {isComingSoon && (
            <div className="flex items-start gap-3.5 rounded-[20px] bg-parchment p-4">
              <Truck className="mt-0.5 h-[22px] w-[22px] shrink-0 text-gray-900" strokeWidth={1.6} aria-hidden />
              <div>
                <p className="text-[15px] font-semibold leading-tight tracking-[-0.016em] text-gray-900">
                  En camino al showroom{comingSoonEta && ` · Llega ${comingSoonEta}`}
                </p>
                <p className="mt-1 text-[14px] leading-[1.4] tracking-[-0.01em] text-gray-600">
                  Este producto todavía no llegó{comingSoonEta ? `, lo esperamos ${comingSoonEta}` : ''}.
                  Podés comprarlo ahora de forma anticipada y te avisamos apenas esté disponible
                  para retiro o envío.
                </p>
              </div>
            </div>
          )}

          {/* Add to cart section */}
          <div id="comprar-section" className="py-1 md:py-2 scroll-mt-24">
            <AddToCart product={product} variants={variants} guide={guide} kind={kind} fit={parseSizeFit(product.size_guide)} />
          </div>

          {/* Hacer una oferta — la alternativa, después de la compra directa. Se activa desde /admin/ajustes */}
          {offersEnabled && <MakeOffer productTitle={product.title} productSlug={product.slug} />}

          {/* Por qué comprar acá — textos exactos: las cuotas dependen de la promo vigente */}
          <ul className="rounded-[20px] bg-parchment px-4 py-1.5">
            {[
              { Icon: ShieldCheck, title: '100% original', sub: 'Con su comprobante de compra' },
              { Icon: Truck, title: 'Envío gratis con seguimiento', sub: 'Te avisamos cuando lo despachamos' },
              { Icon: CreditCard, title: 'Tarjeta en 1, 3 o 6 cuotas', sub: promoOn ? '3 sin interés, 6 con 20% de recargo' : '3 con 10% de recargo, 6 con 20%' },
              { Icon: Store, title: 'Showroom en San Juan', sub: 'Vení a verlo en persona, con cita previa' },
            ].map(({ Icon, title, sub }, i) => (
              <li key={title} className={cn('flex items-center gap-3.5 py-3', i > 0 && 'border-t border-[#d6d6d6]')}>
                <Icon className="h-[22px] w-[22px] shrink-0 text-gray-900" strokeWidth={1.6} aria-hidden />
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold leading-tight tracking-[-0.016em] text-gray-900">{title}</p>
                  <p className="mt-0.5 text-[13px] leading-[1.35] tracking-[-0.01em] text-gray-600">{sub}</p>
                </div>
              </li>
            ))}
          </ul>

          {/* Antes de comprar: las dudas de quien llega del anuncio y no nos conoce */}
          <div className="pt-4">
            <h2 className="mb-3 t-tagline text-gray-900">Antes de comprar</h2>
            <FaqList items={PRODUCT_FAQ} />
          </div>
        </div>
      </div>

      {/* Opiniones reales: la confianza de quien ya compró, sin mostrar compras de nadie */}
      {reviews.length > 0 && (
        <div className="mt-10 md:mt-16">
          <Reviews reviews={reviews} contained />
        </div>
      )}

      {/* Productos relacionados: evita que la ficha sea un callejón sin salida */}
      <RelatedProducts productId={product.id} category={product.category} brand={product.brand} />

      {/* Lo que venía mirando, para volver sin buscar */}
      <RecentlyViewed excludeId={product.id} className="mt-10 md:mt-16 border-t border-gray-200 pt-8 md:pt-12" />

      {/* Barra de compra fija — mobile y desktop, se oculta cuando la sección de compra está a la vista */}
      <BuyBar
        product={product}
        variants={variants}
        priceUsd={activePrice}
        priceArs={priceInArs}
        targetId="comprar-section"
      />
    </div>
  );
}

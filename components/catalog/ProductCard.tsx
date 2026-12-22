"use client";
import Link from 'next/link';
import Image from 'next/image';
import { useMemo, useRef, useState } from 'react';
import { Product, subcategoryLabel } from '@/types/db';
import { formatARS, cn, sizeLabel, sizeName } from '@/lib/utils';
import { Ars, useDolarRate } from '@/components/DolarRateProvider';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { useComingSoon } from '@/components/ComingSoonProvider';
import { getCardPriceMultiplier } from '@/lib/promo';
import { trackEvent } from '@/lib/analytics/track';
import { FavoriteButton } from '@/components/catalog/FavoriteButton';
import { QuickAdd } from '@/components/catalog/QuickAdd';
import { Eye } from 'lucide-react';
import { useProductViews } from '@/components/ProductViewsProvider';
import { openProductPreview } from '@/lib/productPreview';
import { thumbUrl } from '@/lib/images/thumbs';

interface ProductCardProps {
  product: Product;
  size?: 'normal' | 'large';
  /** Foto que se ve apenas abre la página: se pide primero */
  priority?: boolean;
}

export function ProductCard({ product, size = 'normal', priority = false }: ProductCardProps) {
  const [imgError, setImgError] = useState(false);
  // El marco de la foto: desde acá sale la foto cuando se abre la ficha
  const mediaRef = useRef<HTMLDivElement>(null);
  // La segunda foto se pide recién al pasar el mouse: en el celular nunca se ve y
  // cada tarjeta la bajaba igual, el doble de datos para el 93% de las visitas.
  const [wantsSecondary, setWantsSecondary] = useState(false);
  const [secondaryReady, setSecondaryReady] = useState(false);
  const images                  = product.images || [];
  const primary                 = images[0];
  const secondary               = images[1]; // imagen para el swap en hover (estilo Shopify)
  const { rate: dolarOficial }  = useDolarRate();
  const { active: promoOn }     = useInstallmentsPromo();
  // Marcado como próximo ingreso desde /admin/proximos (con fecha estimada opcional)
  const { isComingSoon: comingSoon, eta: comingSoonEta } = useComingSoon(product.id);
  // Cuántas personas lo vieron (dato real; null si son pocas)
  const views = useProductViews(product.slug);

  const totalStock = useMemo(() => {
    // undefined = no se pidieron variantes en este query (no hay dato, no asumimos agotado).
    // [] = se pidieron y no hay ninguna: el producto está realmente sin stock.
    if (product.product_variants === undefined) return null;
    return product.product_variants.reduce((s, v) => s + (v.stock ?? 0), 0);
  }, [product.product_variants]);

  const isSoldOut = totalStock !== null && totalStock <= 0;

  const availableSizes = useMemo(() => {
    if (!product.product_variants) return [];
    return product.product_variants
      .filter(v => (v.stock ?? 0) > 0)
      .map(v => v.size)
      .filter(Boolean) as string[];
  }, [product.product_variants]);

  const hasSale     = product.sale_price != null && Number(product.sale_price) > 0;
  const activePrice = hasSale ? Number(product.sale_price) : Number(product.price);
  const priceInArs  = activePrice * dolarOficial;
  const cardMult    = getCardPriceMultiplier(promoOn);
  const cardArs     = priceInArs * cardMult;

  // En escritorio la tarjeta mide unos 320px: con la miniatura de 640 se ve nítida
  // en pantallas 2x y la portada baja de 4 MB. La grilla grande sí usa la original.
  const imageSizes = size === 'large'
    ? '(max-width: 768px) 50vw, 33vw'
    : '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, min(25vw, 320px)';

  const categoryLabel =
    product.category === 'streetwear' && product.subcategory
      ? subcategoryLabel(product.subcategory)
      : product.category;

  return (
    // Los botones van al lado del link, no adentro: un botón dentro de un link
    // no es válido y el toque abría la ficha.
    <div className="relative h-full">
    <Link
      href={`/producto/${product.slug}`}
      // Sin precarga al aparecer en pantalla: la ficha se genera en cada visita, así que
      // eran 15-21 llamadas al servidor por página que devolvían unos 200 bytes sin datos.
      prefetch={false}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setWantsSecondary(true); }}
      onClick={(e) => {
        trackEvent('product_card_click', 'discovery', { slug: product.slug });
        // La ficha se abre al instante con lo que la tarjeta ya tiene (lib/productPreview.ts)
        openProductPreview(
          e,
          {
            href: `/producto/${product.slug}`,
            slug: product.slug,
            title: product.title,
            category: product.category,
            image: primary?.url && !imgError ? thumbUrl(primary.url) ?? primary.url : null,
            photos: images.length,
            eyebrow: comingSoon
              ? `Próximo ingreso${comingSoonEta ? ` · ${comingSoonEta}` : ''}`
              : hasSale ? 'Oferta' : product.is_new ? 'Nuevo' : product.category,
            eyebrowTone: comingSoon ? 'new' : hasSale ? 'sale' : product.is_new ? 'new' : 'muted',
            price: activePrice,
            listPrice: hasSale ? Number(product.price) : null,
          },
          mediaRef.current,
        );
      }}
      className="group store-card flex flex-col h-full"
    >
      {/* ── Imagen (swap en hover): marco gris sobre blanco, blanco sobre la franja gris (store-media) ── */}
      <div ref={mediaRef} className="store-media relative w-full aspect-square overflow-hidden">
        {(!primary?.url || imgError) && (
          <div className="absolute inset-0 flex items-center justify-center text-gray-300">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-6 h-6 sm:w-8 sm:h-8">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <circle cx="9" cy="9" r="1.5" fill="currentColor" stroke="none" />
              <path d="M21 15l-5-5L5 21" />
            </svg>
          </div>
        )}

        {primary?.url && !imgError && (
          <Image
            src={primary.url}
            alt={primary.alt || product.title}
            fill
            sizes={imageSizes}
            priority={priority}
            className={cn(
              // Visible desde el principio: el marco gris es el lugar mientras carga.
              // Antes quedaba oculta hasta que corría el JS (lo que prohíbe CLAUDE.md).
              'object-contain mix-blend-multiply transition duration-700 ease-out',
              // al pasar el mouse la primaria se desvanece, una vez que la segunda ya cargó
              secondaryReady && 'group-hover:opacity-0',
              'group-hover:scale-[1.03]',
            )}
            onError={() => setImgError(true)}
          />
        )}

        {/* Imagen secundaria: aparece con crossfade suave al hacer hover */}
        {secondary?.url && wantsSecondary && (
          <Image
            src={secondary.url}
            alt={secondary.alt || product.title}
            fill
            sizes={imageSizes}
            onLoad={() => setSecondaryReady(true)}
            className={cn(
              'object-contain mix-blend-multiply opacity-0 scale-[1.03] transition duration-700 ease-out',
              secondaryReady && 'group-hover:opacity-100 group-hover:scale-100',
            )}
          />
        )}

        {/* Sold-out overlay */}
        {isSoldOut && (
          <div className="absolute inset-0 bg-white/70 backdrop-blur-[2px] flex items-center justify-center">
            <span className="rounded-full bg-gray-900 text-white text-xs font-semibold px-3 py-1">
              Agotado
            </span>
          </div>
        )}


      </div>

      {/* ── Info ── */}
      <div className="pt-2.5 sm:pt-4 flex-1 flex flex-col">
        {/* Eyebrow de apple.com: "Nuevo" en Launch Orange, texto solo; si no, la categoría en gris */}
        {comingSoon ? (
          <p className="t-fine font-semibold text-[#b64400] mb-1">
            Próximo ingreso{comingSoonEta && ` · ${comingSoonEta}`}
          </p>
        ) : hasSale && !isSoldOut ? (
          <p className="t-fine font-semibold text-red-600 mb-1">Oferta</p>
        ) : product.is_new && !isSoldOut ? (
          <p className="t-fine font-semibold text-[#b64400] mb-1">Nuevo</p>
        ) : (
          <p className="t-fine text-gray-600 mb-1 capitalize">{categoryLabel}</p>
        )}

        <h3 className={cn(
          'font-semibold text-gray-900 leading-snug line-clamp-2 mb-1.5 sm:mb-2 tracking-[-0.022em] [text-wrap:pretty]',
          size === 'large' ? 'text-[16px] sm:text-[19px]' : 'text-[15px] sm:text-[17px]',
        )}>
          {product.title}
        </h3>

        {/* El talle a la vista, también en el celular: quien llega del anuncio sabe
            sin entrar si hay el suyo. Casi todo es única unidad, así que va como
            dato y no como sello sobre la foto (estaría en casi todas). */}
        {availableSizes.length > 0 && (
          <p className="mb-1.5 sm:mb-2 text-[13px] sm:text-[14px] text-gray-600 tabular-nums">
            {availableSizes.length === 1 ? sizeLabel(availableSizes[0]) : `Talles ${availableSizes.slice(0, 4).map(sizeName).join(', ')}`}
            {availableSizes.length > 4 && ` +${availableSizes.length - 4}`}
            {/* Corto, para que en el celular entre en un renglón */}
            {totalStock === 1 && ' · queda 1'}
          </p>
        )}

        <div className="space-y-0.5 mt-auto">
          {/* USD — precio principal */}
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className={cn(
              't-strong text-[16px] sm:text-[17px] tabular-nums',
              hasSale ? 'text-red-600' : 'text-gray-900',
            )}>
              ${activePrice.toFixed(2)}
              <span className="text-xs text-gray-600 font-normal ml-0.5 align-top">USD</span>
            </span>
            {hasSale && (
              <span className="text-xs text-gray-600 line-through font-normal">
                ${Number(product.price).toFixed(2)}
              </span>
            )}
          </div>

          {/* ARS — mismo tamaño que el USD */}
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className={cn(
              't-body text-[14px] sm:text-[15px] tabular-nums',
              hasSale ? 'text-red-600' : 'text-gray-700',
            )}>
              <Ars>{formatARS(priceInArs)}</Ars>
            </span>
            {hasSale && (
              <span className="hidden sm:inline text-xs text-gray-600 line-through font-normal">
                <Ars>{formatARS(Number(product.price) * dolarOficial)}</Ars>
              </span>
            )}
          </div>

          {/* Cuotas: texto solo, sin píldora ni botón. Con la promo el importe va en
              tinta y con peso; antes iba en rojo y se confundía con una rebaja. Si no
              entra en un renglón se parte antes de "sin interés", nunca en el importe.
              La aclaración de que los precios son en USD al cambio oficial vive en el
              pie y en la ficha: repetida en cada tarjeta era ruido. */}
          {!isSoldOut && (
            <p className="flex flex-wrap gap-x-1 pt-0.5 text-[13px] leading-[1.3] tabular-nums text-gray-600">
              <span className={cn('whitespace-nowrap', promoOn && 'font-semibold text-gray-900')}>
                <Ars>3 × {formatARS(cardArs / 3)}</Ars>
              </span>
              <span className="whitespace-nowrap">{promoOn ? 'sin interés' : 'con tarjeta'}</span>
            </p>
          )}
        </div>
      </div>
    </Link>

      {/* Guardar y agregar sin entrar a la ficha, sobre la foto */}
      <div className="store-card-overlay pointer-events-none absolute inset-x-0 top-0">
        <div className="card-media-layer relative aspect-square">
          <div className="pointer-events-auto absolute right-1.5 top-1.5 sm:right-3 sm:top-3">
            <FavoriteButton productId={product.id} slug={product.slug} title={product.title} />
          </div>
          {!isSoldOut && !comingSoon && (
            <div className="pointer-events-auto absolute bottom-1.5 right-1.5 sm:bottom-3 sm:right-3">
              <QuickAdd product={product} price={activePrice} />
            </div>
          )}
          {/* Visitas reales, sobre la foto y arriba a la izquierda (pedido del dueño),
              a la altura del corazón. Llega después de cargar la página y acá no
              mueve nada (una línea más en el texto empujaría toda la grilla) */}
          {views && !isSoldOut && (
            <p
              className="views-pill absolute top-2.5 left-1.5 sm:top-4 sm:left-3 inline-flex h-7 items-center gap-1 rounded-full bg-white/90 px-2.5 text-[12px] font-semibold tabular-nums text-[#1d1d1f] backdrop-blur-md"
              title={`${views.count} personas lo vieron ${views.period}`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden />
              <span aria-hidden>
                {views.count}
                <span className="views-word"> vistas</span>
              </span>
              <span className="sr-only">
                {views.count} personas lo vieron {views.period}
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

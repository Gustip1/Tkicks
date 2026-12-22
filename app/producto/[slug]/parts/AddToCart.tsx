"use client";
import { HapticLayer } from '@/components/HapticLayer';
import { useEffect, useMemo, useState } from 'react';
import { Product, ProductVariant } from '@/types/db';
import { Button } from '@/components/ui/button';
import { useCartStore } from '@/store/cart';
import { useUIStore } from '@/store/ui';
import { trackEvent } from '@/lib/analytics/track';
import { haptic } from '@/lib/haptics';
import { formatCurrency, sizeName } from '@/lib/utils';
import { useDolarRate } from '@/components/DolarRateProvider';
import { GarmentIcon } from '@/components/pdp/GarmentDiagram';
import { SizeGuide } from '@/components/pdp/SizeGuide';
import { LeadSheet } from '@/components/contact/LeadSheet';
import { markWhatsAppIntent, waLink as businessWaLink } from '@/lib/contact';
import { formatCm, fitText, rowFor, waistStyle, type GarmentKind, type SizeFit, type SizeGuide as SizeGuideData } from '@/lib/sizeGuide';
import { SneakerSizeGuide } from '@/components/pdp/SneakerSizeGuide';
import { formatSize, readSneakerSize, sizeLineFor, sizeSummary, tableWindow, type SneakerSize } from '@/lib/sneakerSizes';
import { Ruler } from 'lucide-react';


export function AddToCart({
  product,
  variants,
  guide = null,
  kind = null,
  fit = null,
}: {
  product: Product;
  variants: ProductVariant[];
  /** Medidas de la prenda por talle (si hay guía cargada) */
  guide?: SizeGuideData | null;
  /** Qué maqueta corresponde; null en zapatillas */
  kind?: GarmentKind | null;
  /** Recomendación de calce cargada en el admin */
  fit?: SizeFit | null;
}) {
  const [size, setSize] = useState<string>('');
  const [guideOpen, setGuideOpen] = useState(false);
  const [sizeRequestOpen, setSizeRequestOpen] = useState(false);
  const [qty, setQty] = useState<number>(1);
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useUIStore((s) => s.openCart);
  const { rate: dolarOficial } = useDolarRate();

  // Si hay un solo talle con stock, viene elegido: un toque menos para comprar
  useEffect(() => {
    const available = variants.filter((v) => Number(v.stock) > 0);
    if (!size && available.length === 1) setSize(available[0].size);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variants]);

  const selectedVariant = useMemo(() => variants.find((v) => v.size === size) || null, [variants, size]);
  const maxQty = selectedVariant?.stock ?? 0;

  useEffect(() => {
    // Clamp qty cuando cambia el talle o el stock disponible
    if (qty > maxQty) setQty(maxQty > 0 ? maxQty : 1);
    if (qty < 1) setQty(1);
  }, [maxQty, qty]);

  const hasSale     = product.sale_price != null && Number(product.sale_price) > 0;
  const activePrice = hasSale ? Number(product.sale_price) : Number(product.price);

  const chooseSize = (next: string) => {
    setSize(next);
    if (next) trackEvent('size_selected', 'discovery', { slug: product.slug, size: next });
  };

  // Mensaje de WhatsApp con el producto, el talle elegido y el precio en pesos
  const waLink = businessWaLink;
  const productUrl = typeof window !== 'undefined' ? window.location.href : `https://www.tkicks.com.ar/producto/${product.slug}`;
  const priceText = dolarOficial > 0 ? formatCurrency(activePrice * dolarOficial) : `USD ${activePrice.toFixed(0)}`;
  const askText =
    `Hola! Me interesa *${product.title}*${size ? ` en talle *${size}*` : ''} (${priceText}). ¿Está disponible?\n${productUrl}`;
  const allSoldOut = variants.every((v) => Number(v.stock) <= 0);

  // Guía de talles: las medidas del talle elegido (o del único que hay)
  const showGuide = Boolean(guide && kind);
  const guideSize = size || (variants.length === 1 ? variants[0].size : '');
  const guideRow =
    rowFor(guide, guideSize) ?? (guide && guide.rows.length === 1 && variants.length <= 1 ? guide.rows[0] : null);
  const measures = guideRow
    ? [guideRow.largo !== null && `Largo ${formatCm(guideRow.largo)}`, guideRow.ancho !== null && `Ancho ${formatCm(guideRow.ancho)}`]
        .filter(Boolean)
        .join(' · ')
    : '';
  const openGuide = () => {
    setGuideOpen(true);
    trackEvent('size_guide_open', 'discovery', { slug: product.slug });
  };

  // Zapatillas: cada talle US trae su talle argentino y sus cm de la tabla de
  // Nike (lib/sneakerSizes.ts). Un talle que no es US (un "42") queda como está.
  const isSneaker = product.category === 'sneakers';
  const sneakerSizes = useMemo(() => {
    const map = new Map<string, SneakerSize>();
    if (!isSneaker) return map;
    const line = sizeLineFor(product.title);
    for (const v of variants) {
      const s = readSneakerSize(v.size, line);
      if (s) map.set(v.size, s);
    }
    return map;
  }, [isSneaker, product.title, variants]);
  const sneakerSize = sneakerSizes.get(guideSize) ?? null;
  const sneakerRows = useMemo(() => {
    const all = [...sneakerSizes.values()];
    return all.length ? tableWindow(all, all[0].line) : [];
  }, [sneakerSizes]);
  const sneakerInStock = variants.filter((v) => Number(v.stock) > 0).map((v) => sneakerSizes.get(v.size)?.us).filter(Boolean) as string[];
  const fitAdvice = fitText(fit, isSneaker);

  const handleAdd = () => {
    if (!size) return;
    if (maxQty <= 0) return;
    const finalQty = Math.max(1, Math.min(qty, maxQty));
    const imageUrl = product.images?.[0]?.url ?? null;
    addItem(
      {
        productId: product.id,
        slug: product.slug,
        title: product.title,
        price: activePrice,
        imageUrl,
        size
      },
      finalQty
    );
    trackEvent('add_to_cart', 'ecommerce', {
      slug: product.slug,
      title: product.title,
      size,
      quantity: finalQty,
      price: activePrice,
    });
    haptic();
    openCart();
  };

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Selector de talla */}
      <div>
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <p id="talle-label" className="t-tagline text-gray-900">
            {variants.length === 1 ? 'Talle' : 'Elegí tu talle'}
          </p>
          {size && selectedVariant && (
            <p className="t-caption text-gray-600">
              {maxQty > 0 ? (maxQty === 1 ? 'Última unidad' : `${maxQty} unidades disponibles`) : 'Sin stock'}
            </p>
          )}
        </div>
        <div role="group" aria-labelledby="talle-label" className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2">
          {variants.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => chooseSize(size === v.size ? '' : v.size)}
              disabled={v.stock <= 0}
              aria-pressed={size === v.size}
              className={`
                relative min-h-[52px] py-2 px-2 rounded-[14px] border text-[17px] leading-tight transition-[transform,box-shadow,border-color,color] duration-150 active:scale-[0.97]
                ${size === v.size
                  ? 'border-transparent bg-white text-gray-900 font-semibold ring-2 ring-primary-hover'
                  : v.stock > 0
                    ? 'border-gray-200 bg-white text-gray-900 font-normal hover:border-gray-400'
                    : 'border-gray-200 bg-gray-50 text-gray-300 font-normal cursor-not-allowed'
                }
              `}
            >
              {sizeName(v.size)}
              {/* Zapatillas: el talle argentino a la vista, sin abrir nada */}
              {sneakerSizes.has(v.size) && (
                <span className={`mt-0.5 block text-[11px] leading-none font-normal tabular-nums ${v.stock > 0 ? 'text-gray-600' : 'text-gray-300'}`}>
                  ARG {formatSize(sneakerSizes.get(v.size)!.arg)}
                </span>
              )}
              {v.stock <= 0 && (
                <span aria-hidden className="absolute inset-0 overflow-hidden rounded-[14px]">
                  <span className="absolute left-1/2 top-1/2 h-px w-[140%] -translate-x-1/2 -rotate-[32deg] bg-gray-300" />
                </span>
              )}
            </button>
          ))}
        </div>
        {/* Medidas del talle y acceso a la guía completa */}
        {showGuide && guide && kind && (
          <button
            type="button"
            onClick={openGuide}
            aria-haspopup="dialog"
            className="mt-3 flex w-full min-h-[56px] items-center gap-3 rounded-[14px] bg-[#f5f5f7] px-3 py-2.5 text-left transition-transform duration-150 ease-apple active:scale-[0.98]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-white">
              <GarmentIcon kind={kind} className="h-8 w-8" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-[15px] leading-tight tabular-nums ${measures ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>
                {measures
                  ? measures
                  : guideSize
                    ? `Sin medidas cargadas para el ${guideSize}`
                    : 'Elegí un talle para ver sus medidas'}
              </span>
              <span className="link-apple mt-1 text-[14px] leading-tight">Guía de talles</span>
            </span>
          </button>
        )}
        {/* Zapatillas: talle argentino y cm del talle elegido, y la tabla completa */}
        {sneakerRows.length > 0 && (
          <button
            type="button"
            onClick={openGuide}
            aria-haspopup="dialog"
            className="mt-3 flex w-full min-h-[56px] items-center gap-3 rounded-[14px] bg-[#f5f5f7] px-3 py-2.5 text-left transition-transform duration-150 ease-apple active:scale-[0.98]"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-white text-gray-900">
              <Ruler className="h-5 w-5" strokeWidth={1.8} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block truncate text-[15px] leading-tight tabular-nums ${sneakerSize ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>
                {sneakerSize
                  ? `US ${sneakerSize.us} · ${sizeSummary(sneakerSize)}`
                  : 'Elegí un talle para ver su equivalencia'}
              </span>
              <span className="link-apple mt-1 text-[14px] leading-tight">Guía de talles</span>
            </span>
          </button>
        )}
        {/* Cómo calza, según lo cargó el dueño para este producto */}
        {fitAdvice && (
          <p className="mt-3 text-[15px] leading-[1.4] text-gray-600">
            <span className="font-semibold text-gray-900">{fitAdvice.title}.</span> {fitAdvice.body}
          </p>
        )}
        {/* Quien no encuentra su talle se iba sin decir nada: ahora pregunta */}
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setSizeRequestOpen(true);
            trackEvent('size_request_open', 'contact', { slug: product.slug });
          }}
          className="hit-44 mt-2.5 inline-block min-h-[32px] text-left t-caption text-primary"
        >
          {allSoldOut ? 'Se agotó. ¿Lo querés? Te lo conseguimos ›' : '¿No está tu talle? Te lo conseguimos ›'}
        </button>
      </div>

      {/* Selector de cantidad: solo si de ese talle hay más de una unidad */}
      {maxQty > 1 && (
      <div>
        <p className="mb-3 t-tagline text-gray-900">Cantidad</p>
        <div className="flex items-center gap-2 md:gap-3">
          <button
            type="button"
            onClick={() => setQty(Math.max(1, qty - 1))}
            disabled={!size || maxQty <= 0 || qty <= 1}
            aria-label="Disminuir cantidad"
            className="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center text-gray-900 hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <span className="text-base md:text-lg">−</span>
          </button>
          <input
            aria-label="Cantidad"
            className="w-16 h-11 text-center rounded-[14px] border border-gray-200 bg-white text-gray-900 text-[17px] focus:outline-none focus:border-primary"
            type="number"
            inputMode="numeric"
            pattern="[0-9]*"
            min={1}
            max={maxQty > 0 ? maxQty : undefined}
            value={qty}
            disabled={!size || maxQty <= 0}
            onChange={(e) => {
              const next = Number(e.target.value);
              if (Number.isNaN(next)) return;
              setQty(Math.max(1, Math.min(next, maxQty || 1)));
            }}
          />
          <button
            type="button"
            onClick={() => setQty(Math.min(maxQty, qty + 1))}
            disabled={!size || maxQty <= 0 || qty >= maxQty}
            aria-label="Aumentar cantidad"
            className="w-11 h-11 rounded-full bg-gray-100 flex items-center justify-center text-gray-900 hover:bg-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
          >
            <span className="text-base md:text-lg">+</span>
          </button>
        </div>
      </div>
      )}

      {/* Botón de agregar al carrito */}
      <Button
        onClick={handleAdd}
        disabled={!size || maxQty <= 0 || qty < 1 || qty > maxQty}
        className="relative w-full min-h-[52px] text-[17px] disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {!size ? 'Elegí tu talle' : maxQty <= 0 ? 'Sin stock' : 'Agregar al carrito'}
        {/* Vibración en iPhone al agregar (en Android la da haptic()) */}
        <HapticLayer />
      </Button>

      {/* WhatsApp CTA */}
      <a
        href={waLink(askText)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => {
          trackEvent('whatsapp_click', 'contact', { slug: product.slug, size: size || null, source: 'pdp' });
          markWhatsAppIntent({ source: 'pdp', productSlug: product.slug, productTitle: product.title, size: size || null });
        }}
        className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full border border-[#86868b] text-[17px] tracking-[-0.022em] text-gray-900 transition-[transform,background-color] duration-150 hover:bg-gray-100 active:scale-[0.98]"
      >
        <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 24 24">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
        </svg>
        {size ? `Preguntar por el talle ${sizeName(size)}` : 'Preguntar por WhatsApp'}
      </a>

      {/* Talle que no está: queda guardado con el teléfono, no depende de WhatsApp */}
      <LeadSheet
        open={sizeRequestOpen}
        onClose={() => setSizeRequestOpen(false)}
        title={allSoldOut ? 'Te lo conseguimos' : 'Te conseguimos tu talle'}
        description={`Decinos qué talle buscás de ${product.title} y te escribimos cuando lo tengamos.`}
        lead={{ kind: 'size_request', product_slug: product.slug, product_title: product.title }}
        extraLabel="¿Qué talle buscás?"
        extraPlaceholder="Ej.: 42, M, 9.5 US"
        submitLabel="Avisarme"
        savedTitle="Listo, lo buscamos"
        waText={({ extra }) => `Hola! Busco *${product.title}*${extra ? ` en talle *${extra}*` : ' en otro talle'}. ¿Lo pueden conseguir?\n${productUrl}`}
        source="size_missing"
      />

      {sneakerRows.length > 0 && (
        <SneakerSizeGuide
          open={guideOpen}
          onClose={() => setGuideOpen(false)}
          rows={sneakerRows}
          available={sneakerInStock}
          selected={sneakerSize?.us ?? null}
          productTitle={product.title}
          fit={fitAdvice}
        />
      )}

      {showGuide && guide && kind && (
        <SizeGuide
          open={guideOpen}
          onClose={() => setGuideOpen(false)}
          kind={kind}
          guide={guide}
          sizes={variants.map((v) => v.size)}
          selectedSize={guideSize || null}
          productTitle={product.title}
          waist={waistStyle(product.title)}
        />
      )}

    </div>
  );
}



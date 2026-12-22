"use client";
import { HapticLayer } from '@/components/HapticLayer';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Product, ProductVariant } from '@/types/db';
import { formatARS, cn, sizeName } from '@/lib/utils';
import { Ars } from '@/components/DolarRateProvider';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { useCartStore } from '@/store/cart';
import { useUIStore } from '@/store/ui';
import { trackEvent } from '@/lib/analytics/track';
import { haptic } from '@/lib/haptics';

/**
 * Barra de compra rápida fija al pie (mobile y desktop). Permite elegir talle
 * y agregar al carrito sin scrollear hasta la sección de compra: al entrar al
 * producto el botón ya está a mano. Se oculta sola cuando esa sección entra en
 * pantalla, para no duplicar controles.
 */
export function BuyBar({
  product,
  variants,
  priceUsd,
  priceArs,
  targetId,
}: {
  product: Product;
  variants: ProductVariant[];
  priceUsd: number;
  priceArs: number;
  targetId: string;
}) {
  const [hidden, setHidden] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [size, setSize] = useState('');
  const [askSize, setAskSize] = useState(false);
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useUIStore((s) => s.openCart);
  const { active: promoOn } = useInstallmentsPromo();

  const availableVariants = useMemo(
    () => variants.filter((v) => (v.stock ?? 0) > 0),
    [variants]
  );

  useEffect(() => setMounted(true), []);

  // Con un solo talle disponible no tiene sentido pedirlo: se preselecciona
  // y agregar al carrito queda a un toque.
  useEffect(() => {
    if (availableVariants.length === 1) setSize(availableVariants[0].size);
  }, [availableVariants]);

  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setHidden(entry.isIntersecting),
      { threshold: 0.25 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  if (!mounted) return null;

  const soldOut = availableVariants.length === 0;

  const handleAdd = () => {
    if (soldOut) return;
    if (!size) {
      setAskSize(true);
      return;
    }
    addItem(
      {
        productId: product.id,
        slug: product.slug,
        title: product.title,
        price: priceUsd,
        imageUrl: product.images?.[0]?.url ?? null,
        size,
      },
      1
    );
    trackEvent('add_to_cart', 'ecommerce', {
      slug: product.slug,
      title: product.title,
      size,
      quantity: 1,
      price: priceUsd,
      source: 'buybar',
    });
    setAskSize(false);
    haptic();
    openCart();
  };

  const selectSize = (s: string) => {
    setSize(s);
    setAskSize(false);
    trackEvent('size_selected', 'discovery', { slug: product.slug, size: s, source: 'buybar' });
  };

  // Portal a <body>: el contenedor de la página tiene una animación con
  // transform, y un ancestro con transform hace que position:fixed se ancle
  // al contenedor en vez de a la pantalla (la barra quedaba abajo del todo
  // del contenido en lugar de pegada al viewport).
  return createPortal(
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 material-buybar border-t border-black/[0.08] px-4 md:px-8 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:py-3 transition-transform duration-500 ease-apple',
        hidden && 'translate-y-full'
      )}
    >
      <div className="max-w-lg lg:max-w-5xl mx-auto">
        {/* Talles rápidos — en mobile se despliegan al tocar Agregar; en
            desktop van siempre en línea junto al botón */}
        {!soldOut && availableVariants.length > 1 && (
          <div
            className={cn(
              'lg:hidden flex items-center gap-2 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
              !askSize && !size && 'hidden'
            )}
          >
            <span className="shrink-0 text-xs font-black text-gray-600">
              Talle
            </span>
            {availableVariants.map((v) => (
              <button
                key={v.id}
                onClick={() => selectSize(v.size)}
                className={cn(
                  'shrink-0 min-w-[44px] px-3 py-1.5 rounded-full border text-sm transition-[box-shadow,border-color] duration-150',
                  size === v.size
                    ? 'border-transparent bg-white text-gray-900 font-semibold ring-2 ring-primary-hover'
                    : 'border-gray-200 bg-white text-gray-900 font-normal'
                )}
              >
                {sizeName(v.size)}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 lg:gap-6">
          {/* Título — solo desktop, en mobile el espacio es del precio */}
          <p className="hidden lg:block flex-1 min-w-0 truncate t-tagline">
            {product.title}
          </p>

          <div className="min-w-0">
            {/* USD principal y pesos debajo, igual que en la ficha y en las tarjetas */}
            <p className="text-lg font-semibold text-gray-900 leading-tight truncate tabular-nums">
              ${priceUsd.toFixed(2)}
              <span className="ml-1 text-xs font-normal text-gray-600">USD</span>
            </p>
            <p className="mt-0.5 truncate text-[13px] leading-tight tracking-[-0.01em] text-gray-600 tabular-nums">
              {promoOn ? (
                <>
                  <Ars>3 × {formatARS(priceArs / 3)}</Ars> sin interés
                </>
              ) : (
                <>
                  <Ars>{formatARS(priceArs)}</Ars> por transferencia
                </>
              )}
            </p>
          </div>

          {/* Talles en línea (desktop) */}
          {!soldOut && availableVariants.length > 1 && (
            <div className="hidden lg:flex items-center gap-1.5 max-w-[40%] overflow-x-auto">
              {availableVariants.map((v) => (
                <button
                  key={v.id}
                  onClick={() => selectSize(v.size)}
                  className={cn(
                    'shrink-0 min-w-[42px] px-3 py-2 rounded-full border text-sm transition-[box-shadow,border-color] duration-150',
                    size === v.size
                      ? 'border-transparent bg-white text-gray-900 font-semibold ring-2 ring-primary-hover'
                      : 'border-gray-200 bg-white text-gray-900 font-normal hover:border-gray-400'
                  )}
                >
                  {sizeName(v.size)}
                </button>
              ))}
            </div>
          )}

          <button
            onClick={handleAdd}
            disabled={soldOut}
            className={cn(
              'relative shrink-0 px-5 lg:px-10 py-3 rounded-full text-[17px] font-normal transition-[transform,background-color]',
              soldOut
                ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                : 'bg-pricing text-white hover:bg-pricing-hover active:scale-95'
            )}
          >
            {soldOut ? 'Sin stock' : size ? 'Agregar' : 'Elegir talle'}
            {/* Vibra solo cuando el toque agrega al carrito */}
            {!soldOut && size && <HapticLayer />}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

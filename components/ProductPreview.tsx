"use client";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { flushSync } from 'react-dom';
import { useProductNav, samePath } from '@/store/productNav';
import { canViewTransition, dismissProductPreview, runViewTransition } from '@/lib/productPreview';
import { cn } from '@/lib/utils';
import { paymentCard } from '@/components/pdp/PaymentCards';

/** Si la ficha no llega en este tiempo, se vuelve a la grilla (el hilo de carga sigue) */
const GIVE_UP_MS = 12000;

/**
 * Vista previa de la ficha mientras el servidor la arma (lib/productPreview.ts).
 * Repite la estructura de `ProductView` (mismos anchos, márgenes y tipografía)
 * para que, al llegar la ficha real, nada cambie de lugar.
 */
export function ProductPreview() {
  const pending = useProductNav((s) => s.pending);
  const pathname = usePathname();
  // Dónde termina la barra y cuánto lugar ocupa la franja de novedades
  const [frame, setFrame] = useState({ top: 48, strip: 0 });

  useLayoutEffect(() => {
    if (!pending) return;
    const header = document.querySelector('header');
    const ticker = document.querySelector<HTMLElement>('[data-ticker]');
    const top = Math.max(0, Math.round(header?.getBoundingClientRect().bottom ?? 48));
    // La ficha arranca arriba de todo, con la franja de novedades entre la barra y
    // el contenido: se deja ese mismo lugar para que nada cambie de sitio al llegar
    setFrame({ top, strip: ticker ? ticker.getBoundingClientRect().height : 0 });
  }, [pending]);

  // Llegó la ficha real: ocupa el lugar de la vista previa
  useLayoutEffect(() => {
    if (!pending || !samePath(pathname, pending.href)) return;
    if (canViewTransition()) {
      runViewTransition('handoff', () => {
        const html = document.documentElement;
        delete html.dataset.previewOpen;
        html.dataset.previewHandoff = '';
        flushSync(() => useProductNav.getState().clear());
      });
    } else {
      dismissProductPreview();
    }
  }, [pending, pathname]);

  // Navegación cancelada (atrás) o que no llega: no queda una pantalla colgada
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(dismissProductPreview, GIVE_UP_MS);
    window.addEventListener('popstate', dismissProductPreview);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('popstate', dismissProductPreview);
    };
  }, [pending]);

  // La grilla de abajo no se mueve mientras tanto: al volver atrás queda donde estaba
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const block = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', block, { passive: false });
    el.addEventListener('touchmove', block, { passive: false });
    return () => {
      el.removeEventListener('wheel', block);
      el.removeEventListener('touchmove', block);
    };
  }, [pending]);

  if (!pending) return null;

  const onSale = pending.listPrice != null;

  return (
    <div
      ref={root}
      // Desde arriba de todo, por detrás de la barra: el vidrio de la barra no deja ver la grilla
      className="product-preview fixed inset-0 z-30 overflow-hidden overscroll-contain bg-white touch-none"
      style={{ paddingTop: frame.top }}
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">Abriendo {pending.title}</span>
      {frame.strip > 0 && <div className="bg-[#1d1d1f]" style={{ height: frame.strip }} aria-hidden />}
      <div className="px-4 py-3 md:px-8 md:py-8 lg:px-12 max-w-[1600px] mx-auto" aria-hidden>
        <div className="max-w-7xl mx-auto">
          <div className="mb-4 md:mb-6 flex items-center gap-1.5 md:gap-2 text-xs md:text-sm text-gray-600 font-bold">
            <span>Inicio</span>
            <span>/</span>
            <span className="capitalize">{pending.category}</span>
            <span>/</span>
            <span className="text-gray-900 font-black truncate max-w-[120px] md:max-w-[200px]">{pending.title}</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:gap-8 lg:gap-16 md:grid-cols-2">
            <div>
              <div className="preview-frame relative rounded-2xl overflow-hidden bg-gray-100">
                <div className="relative aspect-[4/5] w-full overflow-hidden bg-parchment">
                  {pending.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={pending.image}
                      alt=""
                      className="absolute inset-0 h-full w-full object-contain mix-blend-multiply"
                    />
                  )}
                </div>
              </div>
              {/* El lugar de los puntos (celular) y las miniaturas (pantallas grandes) */}
              {pending.photos > 1 && (
                <>
                  <div className="mt-2 flex md:hidden items-center justify-center gap-1.5">
                    <span className="h-1.5 w-5 rounded-full bg-gray-900" />
                    {Array.from({ length: Math.min(pending.photos, 8) - 1 }, (_, i) => (
                      <span key={i} className="h-1.5 w-1.5 rounded-full bg-gray-300" />
                    ))}
                  </div>
                  <div className="mt-4 hidden md:flex gap-3 pb-2">
                    {Array.from({ length: Math.min(pending.photos, 6) }, (_, i) => (
                      <span key={i} className="preview-bone h-20 w-20 rounded-md" />
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="space-y-3 md:space-y-6">
              <div>
                <p
                  className={cn(
                    't-caption',
                    pending.eyebrowTone === 'muted' && 'text-gray-600 capitalize',
                    pending.eyebrowTone === 'new' && 'font-semibold text-[#b64400]',
                    pending.eyebrowTone === 'sale' && 'font-semibold text-red-600',
                  )}
                >
                  {pending.eyebrow}
                </p>
                <p className="t-display mt-1.5">{pending.title}</p>
              </div>

              <div className="space-y-2">
                <div className="preview-bone h-4 w-full rounded-md" />
                <div className="preview-bone h-4 w-4/5 rounded-md" />
              </div>

              <div className="space-y-4 pb-5 md:pb-6">
                <div className="flex flex-wrap items-baseline gap-x-2.5">
                  <span className="text-[28px] font-semibold leading-[1.14] tracking-[-0.022em] text-gray-900 tabular-nums md:text-[34px]">
                    ${pending.price.toFixed(2)}
                    <span className="ml-1 text-[17px] font-normal tracking-[-0.022em] text-gray-600">USD</span>
                  </span>
                  {onSale && (
                    <span className="t-body text-gray-600 line-through tabular-nums">${pending.listPrice!.toFixed(2)}</span>
                  )}
                </div>
                <div className={paymentCard.grid}>
                  <div className={cn('preview-bone', paymentCard.wide)} />
                  <div className={cn('preview-bone', paymentCard.small)} />
                  <div className={cn('preview-bone', paymentCard.small)} />
                </div>
              </div>

              <div className="space-y-3">
                <div className="preview-bone h-5 w-24 rounded-md" />
                <div className="flex gap-2">
                  <div className="preview-bone h-12 w-16 rounded-xl" />
                  <div className="preview-bone h-12 w-16 rounded-xl" />
                  <div className="preview-bone h-12 w-16 rounded-xl" />
                </div>
                <div className="preview-bone h-[52px] w-full rounded-full" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";
import { Count, Pesos, Usd } from '@/components/ui/Money';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useCartStore } from '@/store/cart';
import { useUIStore } from '@/store/ui';
import { cn, sizeLabel } from '@/lib/utils';
import { useDolarRate } from '@/components/DolarRateProvider';
import { useSwipeToDismiss } from '@/lib/useSwipeToDismiss';
import { Clock, AlertTriangle, X, ShoppingBag, Minus, Plus, ShieldCheck, CreditCard } from 'lucide-react';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { getCardPriceMultiplier } from '@/lib/promo';
import { trackEvent } from '@/lib/analytics/track';

const QUICK_PICKS = [
  { label: 'Nuevos ingresos', href: '/nuevos-ingresos' },
  { label: 'Sneakers', href: '/productos?sneakers' },
  { label: 'Remeras', href: '/productos?streetwear&sub=remeras' },
  { label: 'Hoodies', href: '/productos?streetwear&sub=hoodies' },
  { label: 'Ofertas', href: '/ofertas' },
];

export function CartDrawer() {
  const { items, updateQty, removeItem, checkExpiry, getRemainingSeconds } = useCartStore();
  const { rate: dolarOficial } = useDolarRate();
  const subtotalUSD = items.reduce((acc, it) => acc + it.price * it.quantity, 0);
  const subtotalARS = subtotalUSD * dolarOficial;
  const { active: promoOn } = useInstallmentsPromo();
  // 3 cuotas con tarjeta: mismo cálculo que la ficha y el checkout
  const installmentArs = (subtotalARS * getCardPriceMultiplier(promoOn)) / 3;
  const isOpen = useUIStore((s) => s.isCartOpen);
  const close = useUIStore((s) => s.closeCart);
  const pathname = usePathname();
  // Deslizarlo hacia la derecha con el dedo lo cierra, como una hoja de iOS
  const { panelRef, backdropRef } = useSwipeToDismiss<HTMLDivElement, HTMLDivElement>(close, isOpen);

  // Al cambiar de página el carrito se cierra: si no, quedaba abierto encima
  // del checkout y tapaba el botón para continuar.
  useEffect(() => {
    close();
  }, [pathname, close]);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [expired, setExpired] = useState(false);
  // Renglones que se están cerrando antes de salir del carrito
  const [leaving, setLeaving] = useState<string[]>([]);
  const removeLine = (productId: string, size: string) => {
    const key = `${productId}-${size}`;
    if (leaving.includes(key)) return;
    setLeaving((l) => [...l, key]);
    setTimeout(() => {
      removeItem(productId, size);
      setLeaving((l) => l.filter((k) => k !== key));
    }, 240);
  };

  // Timer tick every second
  useEffect(() => {
    if (!isOpen) return;
    const tick = () => {
      if (checkExpiry()) {
        setExpired(true);
        setRemainingSeconds(0);
        return;
      }
      setRemainingSeconds(getRemainingSeconds());
      setExpired(false);
    };
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [isOpen, items.length, checkExpiry, getRemainingSeconds]);

  // Clear expired state when new items are added
  useEffect(() => {
    if (items.length > 0) setExpired(false);
  }, [items.length]);

  // ESC to close + lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, close]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const isLowTime = remainingSeconds !== null && remainingSeconds <= 30;

  return (
    <>
      <div
        ref={backdropRef}
        aria-hidden="true"
        onClick={close}
        className={cn(
          'fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity duration-300',
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
      />
      <div
        ref={panelRef}
        className={cn(
          'touch-pan-y fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white transition-transform md:w-[420px] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pr-[env(safe-area-inset-right)]',
          // Curva de los paneles de iOS (Emil): entra con cuerpo, sale rápido
          isOpen
            ? 'translate-x-0 duration-500 ease-[var(--ease-drawer)]'
            : 'translate-x-full duration-300 ease-[var(--ease-out)]'
        )}
        role="dialog"
        aria-modal="true"
        aria-label="Carrito"
      >
        <div className="flex h-full flex-col">
          <div className="flex min-h-[60px] items-center justify-between border-b border-[#d6d6d6] pl-5 pr-2">
            <h2 className="t-tagline text-gray-900">
              Carrito
              {items.length > 0 && <span className="ml-1.5 font-normal text-gray-600">({items.reduce((s, it) => s + it.quantity, 0)})</span>}
            </h2>
            <div className="flex items-center gap-1.5">
              {/* Cuánto queda la reserva */}
              {items.length > 0 && remainingSeconds !== null && (
                <span
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold tabular-nums',
                    isLowTime ? 'bg-red-50 text-red-600' : 'bg-parchment text-gray-700'
                  )}
                >
                  <Clock className="h-3.5 w-3.5" aria-hidden />
                  {formatTime(remainingSeconds)}
                </span>
              )}
              <button
                onClick={close}
                aria-label="Cerrar carrito"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-gray-900 transition-colors hover:bg-gray-100 active:bg-gray-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Expired warning */}
          {expired && items.length === 0 && (
            <div className="mx-5 mt-4 flex items-start gap-3 rounded-[16px] bg-parchment px-4 py-3.5">
              <AlertTriangle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-gray-900" aria-hidden />
              <p className="text-[14px] leading-[1.4] text-gray-700">Se venció la reserva y los productos volvieron al stock. Si los querés, agregalos de nuevo.</p>
            </div>
          )}

          <div className="touch-pan-y flex-1 overflow-y-auto overscroll-contain px-5">
            {items.length === 0 && !expired && (
              <div className="flex flex-col items-center py-14 text-center">
                <ShoppingBag className="h-9 w-9 text-gray-900" strokeWidth={1.4} aria-hidden />
                <p className="mt-4 t-tagline text-gray-900">Tu carrito está vacío</p>
                <p className="mt-1.5 text-[15px] leading-[1.4] text-gray-600">Lo que agregues queda reservado unos minutos.</p>
                <Link prefetch={false} href="/productos" onClick={close} className="btn-apple mt-6">
                  Ver productos
                </Link>
                {/* Atajos: el carrito vacío no es un callejón sin salida */}
                <ul className="mt-7 flex flex-wrap justify-center gap-2">
                  {QUICK_PICKS.map((c) => (
                    <li key={c.href}>
                      <Link prefetch={false} href={c.href} onClick={close} className="pill-apple">
                        {c.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {items.map((it) => (
              <div
                key={`${it.productId}-${it.size}`}
                className="cart-line"
                data-leaving={leaving.includes(`${it.productId}-${it.size}`) || undefined}
              >
              <div>
              <div className="flex gap-4 border-b border-[#e5e5ea] py-4">
                <Link prefetch={false} href={`/producto/${it.slug}`} onClick={close} tabIndex={-1} aria-hidden className="h-[92px] w-[92px] shrink-0 overflow-hidden rounded-[16px] bg-parchment">
                  {it.imageUrl && <img src={it.imageUrl} alt="" loading="lazy" className="h-full w-full object-contain mix-blend-multiply" />}
                </Link>
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link prefetch={false} href={`/producto/${it.slug}`} onClick={close} className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.016em] text-gray-900">
                    {it.title}
                  </Link>
                  <p className="mt-0.5 text-[13px] text-gray-600">{sizeLabel(it.size)}</p>
                  <div className="mt-auto flex items-end justify-between gap-3 pt-2">
                    <div className="flex items-center rounded-full bg-parchment">
                      <button
                        type="button"
                        aria-label="Disminuir cantidad"
                        disabled={it.quantity <= 1}
                        onClick={() => updateQty(it.productId, it.size, it.quantity - 1)}
                        className="hit-44 relative flex h-9 w-9 items-center justify-center rounded-full text-gray-900 transition-colors active:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden />
                      </button>
                      <span className="w-6 text-center text-[15px] font-semibold text-gray-900 tabular-nums" aria-live="polite">
                        <Count value={it.quantity} />
                      </span>
                      <button
                        type="button"
                        aria-label="Aumentar cantidad"
                        onClick={() => updateQty(it.productId, it.size, it.quantity + 1)}
                        className="hit-44 relative flex h-9 w-9 items-center justify-center rounded-full text-gray-900 transition-colors active:bg-gray-200"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>
                    <p className="text-right text-[15px] font-semibold leading-tight text-gray-900 tabular-nums">
                      <Usd value={it.price * it.quantity} />
                      <span className="ml-0.5 text-[12px] font-normal text-gray-600">USD</span>
                      <span className="mt-0.5 block text-[13px] font-normal text-gray-600">
                        <Pesos value={it.price * it.quantity * dolarOficial} />
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeLine(it.productId, it.size)}
                    className="-mb-2.5 -ml-1 mt-0.5 inline-flex min-h-[40px] items-center self-start px-1 text-[14px] text-primary active:opacity-60"
                  >
                    Quitar
                  </button>
                </div>
              </div>
              </div>
              </div>
            ))}
          </div>
          <div className="border-t border-[#d6d6d6] px-5 pb-3 pt-4">
            {items.length > 0 ? (
              <>
                <div className="flex items-baseline justify-between gap-4">
                  <span className="text-[19px] font-semibold tracking-[-0.02em] text-gray-900">Total</span>
                  <span className="text-right text-[21px] font-semibold leading-tight tracking-[-0.02em] text-gray-900 tabular-nums">
                    <Usd value={subtotalUSD} />
                    <span className="ml-0.5 text-[13px] font-normal tracking-normal text-gray-600">USD</span>
                  </span>
                </div>
                <p className="mt-0.5 text-right text-[14px] text-gray-600 tabular-nums">
                  <Pesos value={subtotalARS} /> por transferencia o efectivo
                </p>

                {/* Lo que termina de convencer, justo arriba del botón */}
                <ul className={cn('mt-3 grid gap-px overflow-hidden rounded-[16px]', promoOn ? 'grid-cols-[1.15fr_1fr] bg-[#48484a]' : 'grid-cols-1')}>
                  {promoOn && (
                    <li className="bg-black px-3.5 py-2.5 text-white">
                      {/* Alto fijo: los números que ruedan ocupan más que el texto y desalineaban las dos mitades */}
                      <span className="flex h-5 items-center gap-1 text-[15px] font-semibold tracking-[-0.016em] tabular-nums">
                        3 × <Pesos value={installmentArs} />
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-tight text-white/70">sin interés con tarjeta</span>
                    </li>
                  )}
                  <li className="bg-black px-3.5 py-2.5 text-white">
                    <span className="flex h-5 items-center text-[15px] font-semibold tracking-[-0.016em]">Envío gratis</span>
                    <span className="mt-0.5 block text-[13px] leading-tight text-white/70">a todo el país</span>
                  </li>
                </ul>
                {!promoOn && (
                  <p className="mt-2 text-[13px] text-gray-600 tabular-nums">
                    O 3 cuotas de <Pesos value={installmentArs} /> con tarjeta
                  </p>
                )}

                <Link
                  href="/checkout"
                  onClick={() => {
                    trackEvent('cart_checkout_click', 'ecommerce', { items: items.length, total_usd: subtotalUSD });
                    close();
                  }}
                  className="btn-apple mt-3 min-h-[50px] w-full"
                >
                  Finalizar compra
                </Link>
                <button type="button" onClick={close} className="min-h-[44px] w-full text-[15px] text-primary active:opacity-60">
                  Seguir mirando
                </button>

                {/* En celulares bajos se guarda el lugar para los productos */}
                <ul className="space-y-1.5 border-t border-[#e5e5ea] pt-3 text-[13px] text-gray-600 [@media(max-height:700px)]:hidden">
                  <li className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-gray-900" aria-hidden /> 100% original, con comprobante de compra
                  </li>
                  <li className="flex items-center gap-2">
                    <CreditCard className="h-4 w-4 shrink-0 text-gray-900" aria-hidden /> Transferencia, efectivo o tarjeta en hasta 6 cuotas
                  </li>
                </ul>
                {remainingSeconds !== null && (
                  <p className="mt-2 pb-1 text-[12px] text-gray-600 [@media(max-height:700px)]:hidden">
                    Reservado por {formatTime(remainingSeconds)}. En el checkout el tiempo no corre.
                  </p>
                )}
              </>
            ) : (
              <p className="py-1 text-center text-[14px] text-gray-600">{promoOn ? 'Envío gratis y 3 cuotas sin interés' : 'Envío gratis a todo el país'}</p>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

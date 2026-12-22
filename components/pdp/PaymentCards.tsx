"use client";
import { Banknote, CreditCard, Truck } from 'lucide-react';
import { Ars, useDolarRate } from '@/components/DolarRateProvider';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { getCardPriceMultiplier } from '@/lib/promo';
import { cn, formatARS } from '@/lib/utils';

/**
 * Cómo se paga, debajo del precio en dólares: las 3 cuotas arriba y, en las dos
 * de abajo, transferencia y envío. Con la promo activa la de cuotas va en negro,
 * el mismo color de la franja y del banner de campaña: es lo primero que se ve
 * después del precio. Sin la promo es gris como las otras y dice el recargo.
 *
 * La vista previa (components/ProductPreview.tsx) reserva este mismo lugar con
 * `paymentCard`: si cambia el alto acá, se cambia allá.
 */
export const paymentCard = {
  grid: 'grid grid-cols-2 gap-2.5',
  wide: 'col-span-2 min-h-[118px] rounded-[20px] px-5 py-4',
  small: 'min-h-[104px] rounded-[20px] px-4 py-3.5',
};

export function PaymentCards({ priceUsd }: { priceUsd: number }) {
  const { rate } = useDolarRate();
  const { active: promoOn } = useInstallmentsPromo();
  const transferArs = priceUsd * rate;
  const cardArs = transferArs * getCardPriceMultiplier(promoOn);

  return (
    <div className={paymentCard.grid}>
      <div className={cn(paymentCard.wide, promoOn ? 'bg-black text-white' : 'bg-parchment text-[#1d1d1f]')}>
        <p className="flex items-center gap-2 text-[15px] font-semibold leading-tight tracking-[-0.016em]">
          <CreditCard className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} aria-hidden />
          {promoOn ? '3 cuotas sin interés' : '3 cuotas con tarjeta'}
        </p>
        <p className="mt-1.5 text-[30px] font-semibold leading-[1.12] tracking-[-0.03em] tabular-nums">
          <Ars>3 × {formatARS(cardArs / 3)}</Ars>
        </p>
        <p className={cn('mt-1 text-[14px] leading-[1.35] tracking-[-0.016em]', promoOn ? 'text-white/70' : 'text-gray-600')}>
          {promoOn ? (
            'Con tarjeta de crédito, sin recargo'
          ) : (
            <>
              Con 10% de recargo, total <Ars>{formatARS(cardArs)}</Ars>
            </>
          )}
        </p>
      </div>

      {[
        { Icon: Banknote, title: <Ars>{formatARS(transferArs)}</Ars>, sub: 'Transferencia o efectivo' },
        { Icon: Truck, title: 'Envío gratis', sub: 'A todo el país' },
      ].map(({ Icon, title, sub }) => (
        <div key={sub} className={cn(paymentCard.small, 'bg-parchment text-[#1d1d1f]')}>
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden />
          <p className="mt-2 text-[18px] font-semibold leading-tight tracking-[-0.022em] tabular-nums sm:text-[20px]">{title}</p>
          <p className="mt-0.5 text-[13px] leading-[1.35] tracking-[-0.01em] text-gray-600 [text-wrap:balance]">{sub}</p>
        </div>
      ))}
    </div>
  );
}

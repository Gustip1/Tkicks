"use client";
import type { ReactNode } from 'react';
import { Pesos } from '@/components/ui/Money';
import { Clock } from '@/components/subastas/Clock';
import { formatWhen, minBid, type Phase, type PublicAuction, type Standing } from '@/lib/auctions/shared';
import { cn, formatARS } from '@/lib/utils';
import calco from '@/public/marca/logo-calco.svg';

const people = (n: number) => `${n} ${n === 1 ? 'participante' : 'participantes'}`;

/** Qué se lee debajo del precio, según cómo viene quien mira */
function status(a: PublicAuction, phase: Phase, standing: Standing, settled: boolean): string {
  const top = a.bids[0];
  if (phase === 'cancelled') return 'Esta subasta se canceló. Las pujas quedaron sin efecto.';
  if (phase === 'over') {
    if (!settled) return 'Estamos confirmando la última puja.';
    if (!top) return 'Terminó sin pujas.';
    if (standing === 'winning') return 'Te escribimos por WhatsApp para coordinar el pago y el envío.';
    return standing === 'outbid' ? 'Esta vez ganó otra persona.' : `Ganó el participante ${top.who}.`;
  }
  if (!top) return 'Todavía no pujó nadie. La primera puja puede ser la tuya.';
  if (standing === 'winning') return 'Tu puja es la más alta. Si alguien te supera, lo ves acá.';
  if (standing === 'outbid') return `Te superaron. Volvé a pujar desde ${formatARS(minBid(a))}.`;
  return `Va ganando el participante ${top.who}.`;
}

/**
 * El marcador de la subasta: negro, con el logo de Tkicks como calco, el reloj y
 * la puja más alta en gigante. Es la pieza de la sección, como el ticket en las rifas.
 */
export function AuctionBoard({
  auction, now, phase, standing, settled, notice, children,
}: {
  auction: PublicAuction;
  now: number;
  phase: Phase;
  standing: Standing;
  /** Ya terminó y se volvió a preguntar: el resultado es el definitivo */
  settled: boolean;
  /** Algo que acaba de pasar («el reloj volvió a 5 minutos») */
  notice?: string | null;
  /** El botón */
  children?: ReactNode;
}) {
  const stamp = standing === 'winning' ? (phase === 'live' ? 'Vas ganando' : phase === 'over' && settled ? 'Ganaste' : null) : null;
  return (
    <section className="auction-board" aria-label="Cómo viene la subasta">
      <div className="flex items-center justify-between gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={calco.src} alt="Tkicks" width={calco.width} height={calco.height} className="h-auto w-[104px] -rotate-[5deg]" />
        {auction.bidCount > 0 && (
          <p className="text-right text-[14px] leading-tight tracking-[-0.016em] tabular-nums text-[#a1a1a6]">
            {auction.bidCount} {auction.bidCount === 1 ? 'puja' : 'pujas'}
            <span className="block">{people(auction.bidders)}</span>
          </p>
        )}
      </div>

      {phase === 'live' ? (
        <>
          <p className="mt-6 text-[15px] leading-tight tracking-[-0.016em] text-[#a1a1a6]">Termina {formatWhen(auction.endAt, now)}</p>
          <div className="mt-2.5">
            <Clock ms={new Date(auction.endAt).getTime() - now} />
          </div>
        </>
      ) : (
        <p className="mt-7 text-[28px] font-semibold leading-[1.1] tracking-[-0.025em] text-white">
          {phase === 'cancelled' ? 'Se canceló' : 'Terminó'}
          {phase === 'over' && <span className="mt-1.5 block text-[15px] font-normal tracking-[-0.016em] text-[#a1a1a6]">{formatWhen(auction.endAt, now).replace(/^./, (c) => c.toUpperCase())}</span>}
        </p>
      )}

      <div className="relative mt-6">
        <p className="text-[15px] leading-tight tracking-[-0.016em] text-[#a1a1a6]">{auction.bidCount === 0 ? 'Precio de salida' : phase === 'over' && settled ? 'Puja ganadora' : 'Puja más alta'}</p>
        <p className={cn('mt-1 font-semibold leading-none tracking-[-0.045em] tabular-nums text-white', auction.price >= 1_000_000 ? 'text-[50px]' : 'text-[60px] max-[379px]:text-[54px]')}>
          <Pesos value={auction.price} />
        </p>
        {stamp && (
          <span key={stamp} className="raffle-stamp auction-stamp">
            {stamp}
          </span>
        )}
      </div>

      <p className="mt-3 min-h-[2.8em] text-[15px] leading-[1.4] tracking-[-0.016em] text-[#f5f5f7]" aria-live="polite">
        {notice ?? status(auction, phase, standing, settled)}
      </p>
      {children}
    </section>
  );
}

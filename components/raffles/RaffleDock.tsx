"use client";
import type { ReactNode } from 'react';
import Image from 'next/image';
import { Pesos } from '@/components/ui/Money';
import { formatARS } from '@/lib/utils';
import { padNumber } from '@/lib/raffles/shared';

/**
 * El ticket chico del celular: aparece abajo cuando el grande sale de pantalla y
 * acompaña la elección, igual que el de la derecha en escritorio. Un toque lleva
 * de vuelta al grande.
 */
export function RaffleDock({ shown, numbers, digits, image, price, total, onOpen, children }: { shown: boolean; numbers: number[]; digits: number; image?: string | null; price: number; total: number; onOpen: () => void; children: ReactNode }) {
  // Lo que entra en 360 de ancho sin achicar la letra; el resto se cuenta
  const fit = numbers.slice(0, digits > 2 ? 1 : 2);
  const more = numbers.length - fit.length;

  return (
    <div className="raffle-dock" data-shown={shown}>
      <button type="button" onClick={onOpen} aria-label="Ver tu ticket" className="flex min-w-0 flex-1 items-center gap-2.5 py-3 pl-3 max-[379px]:gap-2 max-[379px]:pl-2.5 text-left">
        {image && (
          <span key={image} className="raffle-number-in relative h-12 w-12 shrink-0 overflow-hidden rounded-[13px] max-[379px]:h-10 max-[379px]:w-10 bg-[#f5f5f7]">
            <Image src={image} alt="" fill sizes="48px" className="object-contain mix-blend-multiply" />
          </span>
        )}
        <span className="min-w-0">
          <span className="flex items-baseline gap-x-[0.3em] whitespace-nowrap text-[27px] max-[379px]:text-[23px] font-semibold leading-none tracking-[-0.045em] tabular-nums text-white">
            {fit.map((n) => (
              <span key={n} className="raffle-number-in">
                {padNumber(n, digits)}
              </span>
            ))}
            {more > 0 && <span className="text-[15px] tracking-[-0.02em] text-[#a1a1a6]">+{more}</span>}
            {!fit.length && <span className="text-white/25">{'0'.repeat(digits)}</span>}
          </span>
          <span className="mt-1 block truncate text-[13px] leading-snug tabular-nums text-[#a1a1a6]">{numbers.length ? <Pesos value={total} /> : `${formatARS(price)} c/u`}</span>
        </span>
      </button>
      <span className="raffle-dock-tear" aria-hidden>
        <span />
        <span />
      </span>
      <div className="flex shrink-0 items-center pl-2 pr-3">{children}</div>
    </div>
  );
}

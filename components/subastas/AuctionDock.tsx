"use client";
import type { ReactNode } from 'react';
import Image from 'next/image';
import { Pesos } from '@/components/ui/Money';
import { timeLabel, type Standing } from '@/lib/auctions/shared';
import { cn } from '@/lib/utils';

/**
 * El marcador chico del celular: pegado abajo mientras el botón del grande no se
 * ve, con la puja, el tiempo y el paso que falta. Un toque lleva al grande.
 * `light`: el grande todavía asoma, así que va claro para no fundirse con él.
 */
export function AuctionDock({ shown, light, image, price, ms, standing, onOpen, children }: { shown: boolean; light: boolean; image: string | null; price: number; ms: number; standing: Standing; onOpen: () => void; children?: ReactNode }) {
  const lead = standing === 'outbid' ? 'Te superaron, ' : standing === 'winning' ? 'Vas ganando, ' : '';
  return (
    <div className={cn('auction-dock lg:hidden', light && 'material-buybar')} data-shown={shown}>
      <button type="button" onClick={onOpen} aria-label="Ver el marcador" className="flex min-w-0 flex-1 items-center gap-2.5 py-3 pl-3 text-left max-[379px]:gap-2 max-[379px]:pl-2.5">
        {image && (
          <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[13px] bg-[#f5f5f7] max-[379px]:h-10 max-[379px]:w-10">
            <Image src={image} alt="" fill sizes="48px" className="object-contain mix-blend-multiply" />
          </span>
        )}
        <span className="min-w-0">
          <span className="block whitespace-nowrap text-[23px] font-semibold leading-none tracking-[-0.04em] tabular-nums max-[379px]:text-[20px]">
            <Pesos value={price} />
          </span>
          <span className={cn('mt-1 block truncate text-[13px] leading-snug tabular-nums max-[379px]:text-[12px]', light ? 'text-gray-600' : 'text-[#a1a1a6]')}>
            {lead}
            {timeLabel(ms)}
          </span>
        </span>
      </button>
      {children && <div className="flex shrink-0 items-center pl-2 pr-3">{children}</div>}
    </div>
  );
}

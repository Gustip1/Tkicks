"use client";
import { useRef, type PointerEvent, type ReactNode } from 'react';
import Image from 'next/image';
import { cn, sizeLabel } from '@/lib/utils';
import calco from '@/public/marca/logo-calco.svg';

/**
 * El ticket: negro, con el logo de Tkicks como calco, el número gigante y el
 * premio elegido en el talón. Con `alive` acompaña al dedo o al mouse, como un
 * papel que tenés en la mano.
 */
export function RaffleTicket({
  numbers,
  digits,
  prize,
  size,
  image,
  label,
  stamp,
  figure,
  alive = false,
  compact = false,
  className,
}: {
  /** Ya con sus ceros adelante. Vacío: todavía no eligió */
  numbers: string[];
  digits: number;
  prize: string | null;
  size?: string | null;
  image?: string | null;
  /** Arriba a la derecha: «Rifa», el estado */
  label?: string;
  /** Sello que cae cuando el pago está confirmado */
  stamp?: string | null;
  /** Reemplaza a los números (el que gira) */
  figure?: ReactNode;
  alive?: boolean;
  /** Más bajo en el celular: cuando lo que importa está abajo (los datos para transferir) */
  compact?: boolean;
  className?: string;
}) {
  const card = useRef<HTMLDivElement>(null);

  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const el = card.current;
    if (!alive || !el) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width - 0.5;
    const y = (e.clientY - box.top) / box.height - 0.5;
    el.style.transition = 'transform 90ms linear';
    el.style.transform = `perspective(900px) rotateX(${(-y * 10).toFixed(2)}deg) rotateY(${(x * 12).toFixed(2)}deg)`;
  };
  const release = () => {
    const el = card.current;
    if (!el) return;
    el.style.transition = 'transform 520ms var(--ease-out)';
    el.style.transform = '';
  };

  const count = Math.max(1, numbers.length);
  // El número ocupa lo que puede: uno solo es gigante, diez entran en tres renglones
  const numberSize = count === 1 ? (digits > 3 ? 'text-[92px]' : digits > 2 ? 'text-[124px]' : 'text-[152px]') : count === 2 ? (digits > 2 ? 'text-[68px]' : 'text-[92px]') : count <= 4 ? 'text-[56px]' : 'text-[34px]';

  return (
    <div className={cn('raffle-tilt', className)} onPointerMove={follow} onPointerLeave={release} onPointerUp={release} onPointerCancel={release}>
      <div ref={card} className="raffle-ticket">
        <div className={cn('relative px-6 pb-6 pt-5', compact && 'max-md:pb-2 max-md:pt-4')}>
          <div className="flex items-start justify-between gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={calco.src} alt="Tkicks" width={calco.width} height={calco.height} className="h-auto w-[104px] -rotate-[5deg]" draggable={false} />
            {label && <p className="pt-1.5 text-right text-[14px] font-semibold leading-tight tracking-[-0.016em] text-[#f5f5f7]">{label}</p>}
          </div>
          <div className={cn('mt-5 flex min-h-[132px] flex-wrap items-center gap-x-[0.34em] gap-y-1 font-semibold tracking-[-0.045em] tabular-nums text-white', numberSize, compact && 'max-md:mt-1 max-md:min-h-[92px]', compact && count === 1 && digits < 4 && 'max-md:text-[92px]', compact && count === 2 && digits < 3 && 'max-md:text-[72px]', 'leading-[0.95] max-md:leading-[0.95]')}>
            {figure ?? (numbers.length ? numbers.map((n) => <span key={n} className="raffle-number-in">{n}</span>) : <span className="text-white/25">{'0'.repeat(digits)}</span>)}
          </div>
          {stamp && <span className="raffle-stamp">{stamp}</span>}
        </div>

        {/* Troquel: de acá para abajo es el talón */}
        <div className="raffle-tear" aria-hidden>
          <span />
          <span />
        </div>

        <div className={cn('flex min-h-[104px] items-center gap-4 px-6 pb-6 pt-5', compact && 'max-md:min-h-0 max-md:pb-4 max-md:pt-2')}>
          <span className={cn('relative h-[68px] w-[68px] shrink-0 overflow-hidden rounded-[16px]', image ? 'bg-[#f5f5f7]' : 'bg-white/[0.14]', compact && 'max-md:h-[52px] max-md:w-[52px] max-md:rounded-[14px]')}>
            {image && <Image key={image} src={image} alt="" fill sizes="68px" className="raffle-number-in object-contain mix-blend-multiply" draggable={false} />}
          </span>
          <span className="min-w-0">
            <span className={cn('line-clamp-2 text-[17px] font-semibold leading-snug tracking-[-0.022em]', prize ? 'text-white' : 'text-[#a1a1a6]')}>{prize ?? 'Tu premio'}</span>
            {size && <span className="mt-0.5 block text-[14px] text-[#a1a1a6]">{sizeLabel(size)}</span>}
          </span>
        </div>
      </div>
    </div>
  );
}

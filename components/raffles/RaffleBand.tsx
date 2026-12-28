import Link from 'next/link';
import { formatARS } from '@/lib/utils';
import { formatDraw } from '@/lib/raffles/shared';
import type { RaffleTeaser } from '@/lib/raffles/server';
import calco from '@/public/marca/logo-calco.svg';

/**
 * La rifa en la portada: un ticket negro con el logo de Tkicks. Solo aparece con
 * la sección prendida en /admin/rifas y una rifa a la venta. Sin fotos de los
 * premios: en banners va la marca (regla del dueño, dic 2026).
 */
export function RaffleBand({ raffle }: { raffle: RaffleTeaser | null }) {
  if (!raffle) return null;
  return (
    <section className="bleed tile-parchment py-10 [--ticket-behind:#f5f5f7] md:py-[72px]" aria-labelledby="rifa-portada">
      <div className="tile-inner">
        <Link prefetch={false} href={`/rifas/${raffle.slug}`} className="raffle-band">
          <div className="raffle-band-stub">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={calco.src} alt="Tkicks" width={calco.width} height={calco.height} loading="lazy" decoding="async" className="h-auto w-[min(230px,62%)] -rotate-[5deg] md:w-[min(300px,78%)]" />
          </div>
          <span className="raffle-band-tear" aria-hidden>
            <span />
            <span />
          </span>
          <div className="raffle-band-copy">
            <h2 id="rifa-portada" className="text-[30px] font-semibold leading-[1.06] tracking-[-0.03em] text-white md:text-[44px]">
              {raffle.title}
            </h2>
            <span className="mt-2 block text-[17px] leading-snug text-[#a1a1a6] md:mt-3 md:text-[21px]">
              {formatARS(raffle.priceArs)} cada número{raffle.drawsAt && `. Se sortea el ${formatDraw(raffle.drawsAt)}`}
            </span>
            <span className="mt-5 inline-flex min-h-[44px] items-center rounded-full bg-white px-[22px] text-[17px] text-black md:mt-7">Elegir mi número</span>
          </div>
        </Link>
      </div>
    </section>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Ticket } from 'lucide-react';
import { LiveCard } from '@/components/live/LiveCard';
import { PreviewNotice } from '@/components/raffles/PreviewNotice';
import { leftText } from '@/lib/live/shared';
import { listPublicRaffles, rafflesAccess } from '@/lib/raffles/server';
import { digitsOf, formatDraw, isOnSale, padNumber, type PublicRaffle } from '@/lib/raffles/shared';
import { formatARS } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export const metadata: Metadata = {
  title: 'Rifas | Tkicks',
  description: 'Elegís el premio, comprás tu número y participás por sneakers y streetwear originales.',
  alternates: { canonical: '/rifas' },
};

function OpenRaffle({ raffle, priority }: { raffle: PublicRaffle; priority: boolean }) {
  const photos = raffle.prizes.flatMap((p) => (p.image ? [p.image] : []));
  // Con tres, el mosaico de cuatro quedaría con un hueco
  const shown = photos.slice(0, photos.length === 3 ? 2 : 4);
  const left = raffle.totalNumbers - raffle.taken.length;
  const onSale = isOnSale(raffle);
  return (
    <LiveCard
      ticket
      href={`/rifas/${raffle.slug}`}
      photos={shown}
      more={photos.length - shown.length}
      heading="h2"
      title={raffle.title}
      lines={[
        `${formatARS(raffle.priceArs)} cada número`,
        <>
          {onSale ? `${leftText(left)}. ` : 'Ya no se venden números. '}
          {raffle.drawsAt ? `Se sortea el ${formatDraw(raffle.drawsAt)}.` : 'Se sortea cuando se vendan todos.'}
        </>,
      ]}
      cta={onSale ? 'Elegir número' : 'Ver la rifa'}
      priority={priority}
      sizes="(max-width: 767px) 50vw, 320px"
    />
  );
}

export default async function RifasPage() {
  const access = await rafflesAccess();
  if (!access) notFound();
  const { open, past } = await listPublicRaffles();

  return (
    <div className="pb-12 pt-3 md:pt-0">
      {access === 'preview' && <PreviewNotice />}
      <h1 className="t-display text-gray-900">Rifas</h1>
      <p className="mt-2 max-w-[44ch] text-[17px] leading-[1.4] tracking-[-0.022em] text-gray-600">Elegís el premio y comprás tu número.</p>

      {open.length > 0 && (
        <div className="live-grid live-grid--page mt-6 [--live-cell:#f5f5f7] md:mt-9" data-count={Math.min(open.length, 3)}>
          {open.map((r, i) => (
            <OpenRaffle key={r.id} raffle={r} priority={i < 2} />
          ))}
        </div>
      )}
      {open.length === 0 && (
          <div className="mt-6 rounded-[22px] bg-parchment px-6 py-10 text-center md:rounded-[28px] md:py-16">
            <Ticket className="mx-auto h-9 w-9 text-gray-900" strokeWidth={1.4} aria-hidden />
            <p className="mt-4 t-tagline text-gray-900">Ahora no hay rifas a la venta</p>
            <p className="mx-auto mt-1.5 max-w-[32ch] text-[15px] leading-[1.43] text-gray-600">Cuando abramos una, la vas a ver en esta página.</p>
            <Link href="/productos" className="btn-apple mt-6">
              Ver catálogo
            </Link>
          </div>
      )}

      {past.length > 0 && (
        <section aria-labelledby="sorteadas" className="pt-12 md:pt-20">
          <h2 id="sorteadas" className="t-section text-gray-900">
            Ya sorteadas
          </h2>
          <ul className="mt-4 divide-y divide-[#d6d6d6] border-y border-[#d6d6d6] md:mt-6">
            {past.map((r) => (
              <li key={r.id}>
                <Link href={`/rifas/${r.slug}`} className="flex items-center gap-5 py-4">
                  <span className="min-w-[2.2em] text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-gray-900">{padNumber(r.winnerNumber ?? 0, digitsOf(r))}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[17px] font-semibold tracking-[-0.022em] text-gray-900">{r.title}</span>
                    {r.winnerPrize && <span className="block truncate text-[15px] text-gray-600">Se llevó {r.winnerPrize}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

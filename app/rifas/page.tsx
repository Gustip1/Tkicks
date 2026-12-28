import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Ticket } from 'lucide-react';
import { PreviewNotice } from '@/components/raffles/PreviewNotice';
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
  const photos = raffle.prizes.filter((p) => p.image).slice(0, 4);
  const left = raffle.totalNumbers - raffle.taken.length;
  const onSale = isOnSale(raffle);
  return (
    <Link href={`/rifas/${raffle.slug}`} className="block transition-transform duration-200 ease-apple active:scale-[0.985] md:grid md:grid-cols-2 md:items-center md:gap-14">
      <span className={`grid gap-2.5 md:gap-5 ${photos.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {photos.map((p, i) => (
          <span key={p.id} className={`store-media relative overflow-hidden ${photos.length === 3 && i === 0 ? 'col-span-2 aspect-[2/1]' : 'aspect-square'}`}>
            <Image src={p.image!} alt={p.title} fill priority={priority} sizes="(max-width: 767px) 50vw, 320px" className="object-contain mix-blend-multiply" />
          </span>
        ))}
      </span>
      <div className="pt-5 md:p-0">
        <h2 className="text-[24px] font-semibold leading-[1.1] tracking-[-0.025em] text-gray-900 md:text-[40px]">{raffle.title}</h2>
        <span className="mt-2 block text-[17px] leading-snug text-gray-600 md:mt-3 md:text-[21px]">{formatARS(raffle.priceArs)} cada número</span>
        <span className="mt-1 block text-[15px] leading-snug text-gray-600 md:text-[17px]">
          {onSale ? `${left === 1 ? 'Queda' : 'Quedan'} ${left} de ${raffle.totalNumbers}. ` : 'Ya no se venden números. '}
          {raffle.drawsAt ? `Se sortea el ${formatDraw(raffle.drawsAt)}.` : 'Se sortea cuando se vendan todos.'}
        </span>
        <span className="btn-apple mt-5">{onSale ? 'Elegir mi número' : 'Ver la rifa'}</span>
      </div>
    </Link>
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
      <p className="mt-2 max-w-[44ch] text-[17px] leading-[1.4] tracking-[-0.022em] text-gray-600">Elegís el premio que querés, comprás tu número y participás.</p>

      <div className="mt-6 space-y-12 md:mt-9 md:space-y-20">
        {open.map((r, i) => (
          <OpenRaffle key={r.id} raffle={r} priority={i === 0} />
        ))}
        {open.length === 0 && (
          <div className="rounded-[22px] bg-parchment px-6 py-10 text-center md:rounded-[28px] md:py-16">
            <Ticket className="mx-auto h-9 w-9 text-gray-900" strokeWidth={1.4} aria-hidden />
            <p className="mt-4 t-tagline text-gray-900">Ahora no hay rifas a la venta</p>
            <p className="mx-auto mt-1.5 max-w-[32ch] text-[15px] leading-[1.43] text-gray-600">Cuando abramos una, la vas a ver en esta página.</p>
            <Link href="/productos" className="btn-apple mt-6">
              Ver catálogo
            </Link>
          </div>
        )}
      </div>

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

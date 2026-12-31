import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PreviewNotice } from '@/components/raffles/PreviewNotice';
import { RaffleBuy } from '@/components/raffles/RaffleBuy';
import { RaffleResult } from '@/components/raffles/RaffleResult';
import { getPublicRaffle, rafflesAccess } from '@/lib/raffles/server';
import { calmText } from '@/lib/raffles/shared';
import { formatARS } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

type Props = { params: { slug: string } };

const load = async (slug: string) => {
  const access = await rafflesAccess();
  const raffle = access ? await getPublicRaffle(slug) : null;
  return raffle ? { raffle, access } : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await load(params.slug);
  if (!found) return { title: 'Rifas | Tkicks', robots: { index: false } };
  const { raffle } = found;
  return {
    title: `${raffle.title} | Tkicks`,
    description: (raffle.description && calmText(raffle.description, raffle.prizes)) || `${formatARS(raffle.priceArs)} cada número. Elegís el premio y tu número.`,
    alternates: { canonical: `/rifas/${raffle.slug}` },
    robots: raffle.status === 'active' ? undefined : { index: false },
  };
}

export default async function RifaPage({ params }: Props) {
  const found = await load(params.slug);
  if (!found) notFound();
  const { raffle, access } = found;

  return (
    <>
      {(access === 'preview' || raffle.status === 'draft') && <PreviewNotice draft={raffle.status === 'draft'} />}
      {raffle.status === 'drawn' ? (
        <RaffleResult raffle={raffle} />
      ) : raffle.status === 'cancelled' ? (
        <div className="py-16 text-center">
          <h1 className="t-display text-gray-900">Esta rifa se canceló</h1>
          <p className="mx-auto mt-2 max-w-[40ch] text-[17px] leading-[1.4] text-gray-600">Si habías pagado un número, te devolvemos el total.</p>
          <Link href="/rifas" className="btn-apple mt-6">
            Ver otras rifas
          </Link>
        </div>
      ) : (
        <RaffleBuy raffle={raffle} />
      )}
    </>
  );
}

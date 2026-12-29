import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuctionRoom } from '@/components/subastas/AuctionRoom';
import { getPublicAuction } from '@/lib/auctions/server';
import { phaseOf } from '@/lib/auctions/shared';
import { formatARS, sizeLabel } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

type Props = { params: { id: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getPublicAuction(params.id).catch(() => null);
  if (!a) return { title: 'Subastas | Tkicks', robots: { index: false } };
  const title = `Subasta: ${a.title} | Tkicks`;
  const description = `${sizeLabel(a.size)}. ${a.bidCount ? `La puja más alta es ${formatARS(a.price)}` : `Arranca en ${formatARS(a.price)}`}. Ofrecé el tuyo antes de que termine el reloj.`;
  return {
    title,
    description,
    alternates: { canonical: `/subastas/${a.id}` },
    openGraph: { title, description, ...(a.image ? { images: [a.image] } : {}) },
    robots: phaseOf(a, Date.now()) === 'live' ? undefined : { index: false },
  };
}

export default async function SubastaPage({ params }: Props) {
  const auction = await getPublicAuction(params.id);
  if (!auction) notFound();
  return <AuctionRoom initial={auction} serverNow={Date.now()} />;
}

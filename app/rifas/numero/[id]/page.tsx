import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PurchaseView } from '@/components/raffles/PurchaseView';
import { getPurchase, raffleDb } from '@/lib/raffles/server';
import { isExpired } from '@/lib/raffles/shared';
import { loadPaymentAccount } from '@/lib/paymentAccount';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

// Link privado: ni buscadores ni la dirección completa a otros sitios
export const metadata: Metadata = { title: 'Tu número | Tkicks', robots: { index: false, follow: false }, referrer: 'no-referrer' };

/** Sigue funcionando con la sección apagada: quien pagó tiene que poder ver su ticket */
export default async function NumeroPage({ params }: { params: { id: string } }) {
  const found = await getPurchase(params.id);
  if (!found) notFound();
  const { purchase, raffle, won } = found;
  const account = purchase.status === 'pending' && !isExpired(purchase) ? await loadPaymentAccount(raffleDb()) : null;
  return <PurchaseView purchase={purchase} raffle={raffle} won={won} account={account} serverNow={Date.now()} />;
}

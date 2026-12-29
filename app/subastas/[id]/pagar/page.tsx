import type { Metadata } from 'next';
import Link from 'next/link';
import { AuctionCheckout } from '@/components/subastas/AuctionCheckout';
import { auctionDb, getPublicAuction, isUuid } from '@/lib/auctions/server';
import { createServerSupabase } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export const metadata: Metadata = { title: 'Pagar la subasta | Tkicks', robots: { index: false } };

function Message({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <div className="py-16 text-center md:py-24">
      <h1 className="t-display text-gray-900">{title}</h1>
      <p className="mx-auto mt-2 max-w-[38ch] text-[17px] leading-[1.4] text-gray-600">{text}</p>
      <Link href={href} className="btn-apple mt-6">
        {action}
      </Link>
    </div>
  );
}

/** Solo para quien ganó con su cuenta. Se comprueba acá y otra vez al crear el pedido. */
export default async function PagarSubastaPage({ params }: { params: { id: string } }) {
  const back = `/subastas/${params.id}`;
  const { data } = await (await createServerSupabase()).auth.getUser();
  if (!data.user) return <Message title="Ingresá para pagar" text="Entrá con la cuenta con la que pujaste." href={`/login?redirect=${encodeURIComponent(`${back}/pagar`)}`} action="Ingresar" />;

  const auction = await getPublicAuction(params.id);
  const { data: row } = isUuid(params.id) ? await auctionDb().from('auctions').select('winner_user_id, winner_order_id').eq('id', params.id).maybeSingle() : { data: null };
  if (!auction || !row) return <Message title="No encontramos esta subasta" text="Puede que el link sea viejo o que la hayamos sacado." href="/subastas" action="Ver subastas" />;
  const winner = row.winner_user_id === data.user.id;
  if (winner && row.winner_order_id) return <Message title="Ya hiciste este pedido" text="Lo encontrás en tu cuenta, con su estado y el comprobante." href="/account" action="Ver mis pedidos" />;
  if (!winner || auction.status !== 'ended') return <Message title="Esta página es para quien ganó" text="Todavía no terminó, o la ganó otra persona." href={back} action="Ver la subasta" />;

  return <AuctionCheckout auction={{ id: auction.id, title: auction.title, size: auction.size, image: auction.image, price: auction.price }} email={data.user.email ?? ''} />;
}

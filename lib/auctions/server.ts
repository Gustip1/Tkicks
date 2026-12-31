import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import { toWhatsAppNumber } from '@/lib/leads';
import { readSneakerSize, sizeLineFor, sizeSummary } from '@/lib/sneakerSizes';
import { numberBidders, type AuctionSummary, type PublicAuction } from '@/lib/auctions/shared';
import type { AuctionStatus } from '@/types/db';

/** Solo servidor: usa la clave de servicio. El nombre y el teléfono de quien puja no salen de acá. */
export function auctionDb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
}

/** Etiqueta de caché de los accesos (lib/live/server.ts): se renueva al abrir, cerrar o pujar */
export const AUCTIONS_TAG = 'auctions';

export const isUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const COLUMNS =
  'id, status, starting_price, min_increment, end_at, anti_snipe_window_seconds, anti_snipe_extend_seconds, product:products(title, description, category, images), variant:product_variants(size)';

/* eslint-disable @typescript-eslint/no-explicit-any */
const one = (v: any) => (Array.isArray(v) ? v[0] : v) ?? null;

function photos(images: unknown, title: string): { url: string; alt: string }[] {
  if (!Array.isArray(images)) return [];
  return images.map((i) => ({ url: typeof i === 'string' ? i : i?.url, alt: (typeof i === 'object' && i?.alt) || title })).filter((i) => typeof i.url === 'string' && i.url);
}

/** El precio sale de las pujas, no de `auctions.current_price`: es la única fuente */
function summary(a: any, amounts: number[]): AuctionSummary {
  const product = one(a.product);
  const title: string = product?.title ?? 'Producto';
  const size: string = one(a.variant)?.size ?? '';
  const sneaker = product?.category === 'sneakers' ? readSneakerSize(size, sizeLineFor(title)) : null;
  const startingPrice = Number(a.starting_price) || 0;
  return {
    id: a.id,
    status: a.status as AuctionStatus,
    title,
    image: photos(product?.images, title)[0]?.url ?? null,
    sneaker: product?.category === 'sneakers',
    size,
    sizeInfo: sneaker ? sizeSummary(sneaker) : null,
    startingPrice,
    price: amounts.length ? Math.max(...amounts) : startingPrice,
    minIncrement: Number(a.min_increment) || 0,
    endAt: a.end_at,
    bidCount: amounts.length,
  };
}

/** Las que se pueden pujar ahora, primero la que termina antes. Lanza si la base no responde. */
export async function listOpenAuctions(): Promise<AuctionSummary[]> {
  const db = auctionDb();
  const { data, error } = await db.from('auctions').select(COLUMNS).eq('status', 'active').gt('end_at', new Date().toISOString()).order('end_at', { ascending: true });
  if (error) throw new Error(error.message);
  if (!data?.length) return [];
  const { data: bids, error: bidsError } = await db.from('bids').select('auction_id, amount').in('auction_id', data.map((a) => a.id));
  // Sin las pujas se mostraría el precio de salida como si nadie hubiera ofrecido
  if (bidsError) throw new Error(bidsError.message);
  return data.map((a) => summary(a, (bids ?? []).filter((b) => b.auction_id === a.id).map((b) => Number(b.amount))));
}

/** Una subasta para la tienda. null: no existe. `cache`: la pide la página y también su título. */
export const getPublicAuction = cache(async (id: string): Promise<PublicAuction | null> => {
  if (!isUuid(id)) return null;
  const db = auctionDb();
  const [{ data: a, error }, { data: rows, error: bidsError }] = await Promise.all([
    db.from('auctions').select(COLUMNS).eq('id', id).maybeSingle(),
    db.from('bids').select('id, amount, created_at, bidder_phone').eq('auction_id', id).order('amount', { ascending: false }).order('created_at', { ascending: false }),
  ]);
  if (error || bidsError) throw new Error((error ?? bidsError)!.message);
  if (!a) return null;
  const bids = (rows ?? []).map((b) => ({ id: b.id as string, amount: Number(b.amount), at: b.created_at as string, key: toWhatsAppNumber(b.bidder_phone ?? '') || b.id }));
  const numbers = numberBidders(bids);
  const base = summary(a, bids.map((b) => b.amount));
  return {
    ...base,
    description: one((a as any).product)?.description?.trim() || null,
    images: photos(one((a as any).product)?.images, base.title),
    snipeWindow: Number(a.anti_snipe_window_seconds) || 0,
    snipeExtend: Number(a.anti_snipe_extend_seconds) || 0,
    bidders: numbers.size,
    bids: bids.map(({ key, ...b }) => ({ ...b, who: numbers.get(key)! })),
  };
});

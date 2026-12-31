import { cache } from 'react';
import { AUCTIONS_TAG } from '@/lib/auctions/server';
import { framedPhoto } from '@/lib/images/framed';
import { RAFFLES_TAG } from '@/lib/raffles/server';
import { parseRafflesVisible, RAFFLES_SETTING } from '@/lib/raffles/shared';
import type { LiveAuction, LiveNow, LiveRaffle } from '@/lib/live/shared';

/* eslint-disable @typescript-eslint/no-explicit-any */
const one = (v: any) => (Array.isArray(v) ? v[0] : v) ?? null;

/**
 * Lo que está abierto, para el menú, la portada y el catálogo. Va con caché
 * porque se lee en todas las páginas; las rutas que cambian una rifa o una
 * subasta la renuevan en el momento. Si la base no responde, no hay accesos: las
 * páginas de rifas y subastas siguen leyendo todo por su cuenta.
 */
export const getLiveNow = cache(async (): Promise<LiveNow> => {
  const at = Date.now();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { at, raffles: [], auctions: [] };

  const read = async (path: string, tag: string) => {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      next: { revalidate: 300, tags: [tag] },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as any[];
  };

  const raffles = async (): Promise<LiveRaffle[]> => {
    // Apagada en el panel: no se anuncia, aunque haya una rifa a la venta
    const [setting] = await read(`settings?select=value&key=eq.${RAFFLES_SETTING}`, RAFFLES_TAG);
    if (!parseRafflesVisible(setting?.value)) return [];
    const rows = await read('raffles?select=id,slug,price_ars,total_numbers,draws_at,raffle_prizes(image,position,product:products(category))&status=eq.active&order=created_at.desc&limit=6', RAFFLES_TAG);
    const current = rows.filter((r) => !r.draws_at || new Date(r.draws_at).getTime() > at);
    return Promise.all(
      current.map(async (r) => {
        const taken = await read(`rpc/raffle_taken_numbers?p_raffle_id=${r.id}`, RAFFLES_TAG);
        const prizes = [...(r.raffle_prizes ?? [])].sort((a: any, b: any) => a.position - b.position);
        return {
          slug: r.slug,
          priceArs: r.price_ars,
          left: Math.max(0, r.total_numbers - (Array.isArray(taken) ? taken.length : 0)),
          drawsAt: r.draws_at,
          sneakers: prizes.length > 0 && prizes.every((p: any) => one(p.product)?.category === 'sneakers'),
          photos: prizes.map((p: any) => p.image).filter(Boolean).slice(0, 4).map(framedPhoto),
        };
      })
    );
  };

  const auctions = async (): Promise<LiveAuction[]> => {
    // Las vencidas siguen «active» hasta que se cierran en el panel: se descartan acá y
    // no en el pedido, que con la hora adentro sería distinto cada vez y no tendría caché
    const rows = await read('auctions?select=id,end_at,starting_price,product:products(images,category)&status=eq.active&order=end_at.asc&limit=30', AUCTIONS_TAG);
    const open = rows.filter((a) => new Date(a.end_at).getTime() > at);
    if (!open.length) return [];
    const bids = await read(`bids?select=auction_id,amount&auction_id=in.(${open.map((a) => a.id).join(',')})`, AUCTIONS_TAG);
    return open.map((a) => {
      const first = one(one(a.product)?.images);
      const photo = typeof first === 'string' ? first : first?.url;
      return {
        id: a.id,
        endAt: a.end_at,
        price: Math.max(Number(a.starting_price) || 0, ...bids.filter((b) => b.auction_id === a.id).map((b) => Number(b.amount))),
        photo: typeof photo === 'string' && photo ? framedPhoto(photo) : null,
        sneaker: one(a.product)?.category === 'sneakers',
      };
    });
  };

  // Que falle una no esconde la otra
  const [r, a] = await Promise.all([raffles().catch(() => []), auctions().catch(() => [])]);
  return { at, raffles: r, auctions: a };
});

import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import { getServerProfile } from '@/lib/supabase/server';
import { parseRafflesVisible, RAFFLES_SETTING, type PublicPurchase, type PublicRaffle, type PurchaseStatus, type RafflePrize, type RaffleStatus } from '@/lib/raffles/shared';

/** Solo servidor: usa la clave de servicio. Las tablas de rifas están cerradas para el navegador. */
export function raffleDb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
}

/** Etiqueta de caché del menú y la portada: se renueva al cambiar una rifa en el panel */
export const RAFFLES_TAG = 'raffles';

/** Falta correr supabase/migration-rifas.sql */
export const isMissingTable = (error: { code?: string; message?: string } | null | undefined) =>
  Boolean(error && (['42P01', 'PGRST205', 'PGRST202', '42883'].includes(error.code ?? '') || /could not find the (table|function)/i.test(error.message ?? '')));

export async function isAdminRequest(): Promise<boolean> {
  const { profile } = await getServerProfile();
  return profile?.role === 'admin';
}

/** ¿Está prendida la sección? Leído en el momento. Si la base no responde, apagada. */
export const rafflesVisible = cache(async (): Promise<boolean> => {
  const { data, error } = await raffleDb().from('settings').select('value').eq('key', RAFFLES_SETTING).maybeSingle();
  return !error && parseRafflesVisible(data?.value);
});

/** Quién puede entrar a la sección: todos si está prendida; si no, solo el dueño, para configurarla */
export const rafflesAccess = cache(async (): Promise<'public' | 'preview' | null> => {
  if (await rafflesVisible()) return 'public';
  return (await isAdminRequest()) ? 'preview' : null;
});

/* eslint-disable @typescript-eslint/no-explicit-any */
const toPrize = (p: any): RafflePrize => ({ id: p.id, title: p.title, productSlug: p.product_slug, image: p.image, sizes: p.sizes ?? [] });

const COLUMNS =
  'id, slug, title, description, status, price_ars, total_numbers, first_number, draws_at, draw_info, permit, rules, winner_number, winner_purchase_id, drawn_at, raffle_prizes(id, title, product_slug, image, sizes, position)';

async function toPublic(db: ReturnType<typeof raffleDb>, r: any): Promise<PublicRaffle> {
  const [{ data: taken }, winner] = await Promise.all([
    db.rpc('raffle_taken_numbers', { p_raffle_id: r.id }),
    r.winner_purchase_id ? db.from('raffle_purchases').select('prize_title').eq('id', r.winner_purchase_id).maybeSingle() : null,
  ]);
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    description: r.description,
    status: r.status as RaffleStatus,
    priceArs: r.price_ars,
    totalNumbers: r.total_numbers,
    firstNumber: r.first_number,
    drawsAt: r.draws_at,
    drawInfo: r.draw_info,
    permit: r.permit,
    rules: r.rules,
    winnerNumber: r.winner_number,
    winnerPrize: (winner?.data as any)?.prize_title ?? null,
    drawnAt: r.drawn_at,
    prizes: [...(r.raffle_prizes ?? [])].sort((a: any, b: any) => a.position - b.position).map(toPrize),
    taken: (taken as number[] | null) ?? [],
  };
}

/** Las que están a la venta y las últimas sorteadas. Sin la migración, ninguna. */
export async function listPublicRaffles(): Promise<{ open: PublicRaffle[]; past: PublicRaffle[] }> {
  const db = raffleDb();
  const [open, past] = await Promise.all([
    db.from('raffles').select(COLUMNS).in('status', ['active', 'closed']).order('created_at', { ascending: false }).limit(20),
    db.from('raffles').select(COLUMNS).eq('status', 'drawn').order('drawn_at', { ascending: false }).limit(6),
  ]);
  if (open.error) {
    if (!isMissingTable(open.error)) throw new Error(open.error.message);
    return { open: [], past: [] };
  }
  const all = await Promise.all([...(open.data ?? []), ...(past.data ?? [])].map((r) => toPublic(db, r)));
  return { open: all.filter((r) => r.status !== 'drawn'), past: all.filter((r) => r.status === 'drawn') };
}

/** Una rifa por su dirección. Los borradores solo los ve el dueño. */
export const getPublicRaffle = cache(async (slug: string): Promise<PublicRaffle | null> => {
  const db = raffleDb();
  const { data, error } = await db.from('raffles').select(COLUMNS).eq('slug', slug).maybeSingle();
  if (error && !isMissingTable(error)) throw new Error(error.message);
  if (!data) return null;
  if ((data as any).status === 'draft' && !(await isAdminRequest())) return null;
  return toPublic(db, data);
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** Una compra por su link privado (el id no se puede adivinar), con su rifa */
export const getPurchase = cache(async (id: string): Promise<{ purchase: PublicPurchase; raffle: PublicRaffle; won: boolean } | null> => {
  if (!isUuid(id)) return null;
  const db = raffleDb();
  const { data: p, error } = await db.from('raffle_purchases').select('*, raffle_prizes(image)').eq('id', id).maybeSingle();
  if (error && !isMissingTable(error)) throw new Error(error.message);
  if (!p) return null;
  const { data: r } = await db.from('raffles').select(COLUMNS).eq('id', p.raffle_id).maybeSingle();
  if (!r) return null;
  return {
    purchase: {
      id: p.id,
      status: p.status as PurchaseStatus,
      numbers: p.numbers,
      numbersLost: p.numbers_lost,
      prizeTitle: p.prize_title,
      prizeImage: (p.raffle_prizes as any)?.image ?? null,
      size: p.size,
      firstName: String(p.name).split(' ')[0],
      amountArs: p.amount_ars,
      expiresAt: p.expires_at,
      hasProof: Boolean(p.proof_url),
    },
    raffle: await toPublic(db, r),
    won: (r as any).winner_purchase_id === p.id,
  };
});

export interface RaffleTeaser {
  slug: string;
  title: string;
  priceArs: number;
  totalNumbers: number;
  prizes: number;
  drawsAt: string | null;
}

/**
 * La rifa que se anuncia en el menú y en la portada. Va con caché porque se lee
 * en todas las páginas; el panel la renueva al publicar o cerrar una.
 */
export const getRaffleTeaser = cache(async (): Promise<RaffleTeaser | null> => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const read = async (path: string) => {
    const res = await fetch(`${url}/rest/v1/${path}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      next: { revalidate: 300, tags: [RAFFLES_TAG] },
      signal: AbortSignal.timeout(2000),
    });
    return res.ok ? ((await res.json()) as any[]) : [];
  };
  try {
    // Apagada en el panel: no se anuncia, aunque haya una rifa a la venta
    const [setting] = await read(`settings?select=value&key=eq.${RAFFLES_SETTING}`);
    if (!parseRafflesVisible(setting?.value)) return null;
    const rows = await read('raffles?select=slug,title,price_ars,total_numbers,draws_at,raffle_prizes(id)&status=eq.active&order=created_at.desc&limit=5');
    const r = rows.find((x) => !x.draws_at || new Date(x.draws_at).getTime() > Date.now());
    if (!r) return null;
    return { slug: r.slug, title: r.title, priceArs: r.price_ars, totalNumbers: r.total_numbers, prizes: r.raffle_prizes?.length ?? 0, drawsAt: r.draws_at };
  } catch {
    return null;
  }
});

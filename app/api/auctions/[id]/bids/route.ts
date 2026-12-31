import { revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { AUCTIONS_TAG, auctionDb, isUuid } from '@/lib/auctions/server';
import { bidError, MAX_BID } from '@/lib/auctions/shared';
import { toWhatsAppNumber, validPhone } from '@/lib/leads';
import { bidLimiter } from '@/lib/security/rate-limiter';
import { getClientIp } from '@/lib/security/get-client-ip';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const name = z.string().trim().min(1).max(80).transform((v) => v.replace(/<[^>]*>/g, ''));
const schema = z.object({
  amount: z.number().int().min(1).max(MAX_BID),
  firstName: name,
  lastName: name,
  phone: z.string().trim().max(30).refine(validPhone),
});

/**
 * Registra una puja. El mínimo, quién va primero y si ya terminó lo decide
 * `place_bid` en la base, con la subasta bloqueada: dos pujas a la vez no se pisan.
 */
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const ip = getClientIp(req);
  if (bidLimiter.isBlocked(ip)) {
    return NextResponse.json({ error: 'Hiciste muchas pujas seguidas. Esperá un minuto y probá de nuevo.' }, { status: 429 });
  }
  if (!isUuid(params.id)) return NextResponse.json({ error: 'No encontramos esta subasta.', code: 'gone' }, { status: 404 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Revisá los datos y probá de nuevo.', code: 'data' }, { status: 400 });

  const d = parsed.data;
  const { data, error } = await auctionDb().rpc('place_bid', {
    p_auction_id: params.id,
    p_amount: d.amount,
    p_first_name: d.firstName,
    p_last_name: d.lastName,
    // Siempre escrito igual: la base reconoce por el teléfono a quien ya va ganando
    p_phone: toWhatsAppNumber(d.phone),
  });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) {
    const known = bidError(error?.message);
    if (known) return NextResponse.json({ error: known.text, code: known.code }, { status: 409 });
    console.error('[SUBASTAS] No se pudo pujar:', params.id, error?.message);
    return NextResponse.json({ error: 'No pudimos registrar tu puja. Probá de nuevo.' }, { status: 500 });
  }
  bidLimiter.recordFailedAttempt(ip);
  revalidateTag(AUCTIONS_TAG);
  return NextResponse.json({ bidId: row.bid_id, amount: Number(row.new_current_price), endAt: row.new_end_at });
}

import { revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { validPhone, phoneDigits } from '@/lib/leads';
import { HOLD_MINUTES, MAX_NUMBERS_PER_PURCHASE, raffleError } from '@/lib/raffles/shared';
import { raffleDb, rafflesAccess, RAFFLES_TAG } from '@/lib/raffles/server';
import { raffleLimiter } from '@/lib/security/rate-limiter';
import { getClientIp } from '@/lib/security/get-client-ip';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  raffleId: z.string().uuid(),
  prizeId: z.string().uuid(),
  size: z.string().trim().max(40).nullish(),
  numbers: z.array(z.number().int().min(0).max(1000)).min(1).max(MAX_NUMBERS_PER_PURCHASE),
  name: z.string().trim().min(3).max(80),
  phone: z.string().trim().max(30).refine(validPhone),
  email: z.string().trim().email().max(120).or(z.literal('')).nullish(),
  accept: z.literal(true),
});

/** Reserva números. El precio y si están libres lo decide la base, no el navegador. */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (raffleLimiter.isBlocked(ip)) {
    return NextResponse.json({ error: 'Hiciste muchos intentos seguidos. Probá de nuevo en unos minutos.' }, { status: 429 });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Revisá los datos y probá de nuevo.' }, { status: 400 });
  raffleLimiter.recordFailedAttempt(ip);
  // Con la sección apagada solo compra el dueño, para probarla
  if (!(await rafflesAccess())) return NextResponse.json({ error: 'Esta rifa ya no está a la venta.', code: 'NO_DISPONIBLE' }, { status: 409 });

  const d = parsed.data;
  const { data, error } = await raffleDb()
    .rpc('raffle_reserve', {
      p_raffle_id: d.raffleId,
      p_prize_id: d.prizeId,
      p_size: d.size || null,
      p_numbers: d.numbers,
      p_name: d.name.replace(/<[^>]*>/g, ''),
      p_phone: phoneDigits(d.phone),
      p_email: d.email || null,
      p_hold_minutes: HOLD_MINUTES,
    })
    .single();

  if (error || !data) {
    const known = raffleError(error?.message);
    if (!known) {
      console.error('[RIFAS] No se pudo reservar:', error?.message);
      return NextResponse.json({ error: 'No pudimos reservar tus números. Probá de nuevo.' }, { status: 500 });
    }
    const busy = known.code === 'NUMEROS_OCUPADOS' ? String(error?.details ?? '').split(',').filter(Boolean).map(Number) : undefined;
    return NextResponse.json({ error: known.text, code: known.code, busy }, { status: 409 });
  }
  // Los accesos de la portada y el menú dicen cuántos quedan
  revalidateTag(RAFFLES_TAG);
  return NextResponse.json({ id: (data as { id: string }).id });
}

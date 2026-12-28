import { randomInt } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { phoneDigits, validPhone } from '@/lib/leads';
import { raffleError } from '@/lib/raffles/shared';
import { isAdminRequest, isMissingTable, isUuid, raffleDb, RAFFLES_TAG } from '@/lib/raffles/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

/** Todo lo de una rifa para el panel: datos, premios, compras y números ocupados */
export async function GET(_req: NextRequest, { params }: Ctx) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  if (!isUuid(params.id)) return NextResponse.json({ error: 'No existe' }, { status: 404 });
  const db = raffleDb();
  const [raffle, live, old, taken] = await Promise.all([
    db.from('raffles').select('*, raffle_prizes(*)').eq('id', params.id).maybeSingle(),
    db.from('raffle_purchases').select('*').eq('raffle_id', params.id).in('status', ['pending', 'review', 'paid']).order('created_at', { ascending: false }).limit(1000),
    db.from('raffle_purchases').select('*').eq('raffle_id', params.id).in('status', ['expired', 'cancelled']).order('created_at', { ascending: false }).limit(200),
    db.rpc('raffle_taken_numbers', { p_raffle_id: params.id }),
  ]);
  if (raffle.error) return NextResponse.json({ error: isMissingTable(raffle.error) ? 'Falta correr supabase/migration-rifas.sql en Supabase.' : 'No se pudo leer la rifa.' }, { status: 500 });
  if (!raffle.data) return NextResponse.json({ error: 'No existe' }, { status: 404 });
  return NextResponse.json({ raffle: raffle.data, purchases: [...(live.data ?? []), ...(old.data ?? [])], taken: taken.data ?? [] });
}

const number = z.number().int().min(0).max(1000);
const action = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status'), status: z.enum(['draft', 'active', 'closed', 'cancelled']) }),
  z.object({ action: z.literal('delete') }),
  z.object({ action: z.literal('confirm'), purchaseId: z.string().uuid(), numbers: z.array(number).max(1000).nullish() }),
  z.object({ action: z.literal('cancel'), purchaseId: z.string().uuid() }),
  z.object({
    action: z.literal('manual'),
    prizeId: z.string().uuid(),
    size: z.string().trim().max(40).nullish(),
    numbers: z.array(number).min(1).max(1000),
    name: z.string().trim().min(2).max(80),
    phone: z.string().trim().max(30).refine(validPhone),
  }),
  // Sin número: lo elige el servidor entre los pagados. Con número: el que salió (quiniela, bolillero)
  z.object({ action: z.literal('draw'), number: number.nullish() }),
]);

export async function POST(req: NextRequest, { params }: Ctx) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  if (!isUuid(params.id)) return NextResponse.json({ error: 'No existe' }, { status: 404 });
  const parsed = action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Revisá los datos.' }, { status: 400 });
  const a = parsed.data;
  const db = raffleDb();

  const fail = (error: { message: string; details?: string | null }) => {
    const known = raffleError(error.message);
    if (!known) console.error('[RIFAS] Falló una acción del panel:', a.action, error.message);
    return NextResponse.json({ error: known?.text ?? 'No se pudo hacer. Probá de nuevo.', code: known?.code, details: error.details }, { status: known ? 409 : 500 });
  };
  const refresh = () => {
    revalidateTag(RAFFLES_TAG);
    revalidatePath('/');
  };

  if (a.action === 'status') {
    const { error } = await db.rpc('raffle_set_status', { p_raffle_id: params.id, p_status: a.status });
    if (error) return fail(error);
    refresh();
    return NextResponse.json({ ok: true });
  }
  if (a.action === 'delete') {
    const { error } = await db.rpc('raffle_delete', { p_raffle_id: params.id });
    if (error) return fail(error);
    refresh();
    return NextResponse.json({ ok: true });
  }
  if (a.action === 'draw') {
    let winner = a.number ?? null;
    if (winner === null) {
      const { data, error } = await db.from('raffle_purchases').select('numbers').eq('raffle_id', params.id).eq('status', 'paid').limit(1000);
      if (error) return fail(error);
      const paid = (data ?? []).flatMap((p) => p.numbers as number[]);
      if (paid.length === 0) return NextResponse.json({ error: 'Todavía no hay números pagados.' }, { status: 409 });
      // Azar del sistema, no Math.random: el resultado no se puede predecir
      winner = paid[randomInt(paid.length)];
    }
    const { data, error } = await db.rpc('raffle_draw', { p_raffle_id: params.id, p_number: winner, p_method: a.number == null ? 'web' : 'manual' }).single();
    if (error) return fail(error);
    refresh();
    return NextResponse.json({ number: winner, purchase: data });
  }

  // Lo demás es sobre una compra: tiene que ser de esta rifa
  if (a.action === 'confirm' || a.action === 'cancel') {
    const { data: own } = await db.from('raffle_purchases').select('id').eq('id', a.purchaseId).eq('raffle_id', params.id).maybeSingle();
    if (!own) return NextResponse.json({ error: 'No encontramos esa compra.' }, { status: 404 });
    const { error } =
      a.action === 'confirm'
        ? await db.rpc('raffle_confirm', { p_purchase_id: a.purchaseId, p_numbers: a.numbers?.length ? a.numbers : null })
        : await db.rpc('raffle_cancel_purchase', { p_purchase_id: a.purchaseId });
    if (error) return fail(error);
    return NextResponse.json({ ok: true });
  }

  // Venta por fuera de la web (WhatsApp, showroom): se reserva y se confirma en el momento
  const { data, error } = await db
    .rpc('raffle_reserve', { p_raffle_id: params.id, p_prize_id: a.prizeId, p_size: a.size || null, p_numbers: a.numbers, p_name: a.name, p_phone: phoneDigits(a.phone), p_email: null, p_hold_minutes: 10, p_manual: true })
    .single();
  if (error || !data) return fail(error ?? { message: '' });
  const { error: failed } = await db.rpc('raffle_confirm', { p_purchase_id: (data as { id: string }).id });
  if (failed) return fail(failed);
  return NextResponse.json({ ok: true, id: (data as { id: string }).id });
}

import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { slugify } from '@/lib/utils';
import { firstNumberFor, MAX_NUMBERS, MAX_PRICE_ARS, MAX_PRIZES, MIN_NUMBERS, raffleError, RAFFLES_SETTING } from '@/lib/raffles/shared';
import { isAdminRequest, isMissingTable, raffleDb, RAFFLES_TAG, rafflesVisible } from '@/lib/raffles/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Las rifas con lo que juntó cada una */
export async function GET() {
  if (!(await isAdminRequest())) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  const db = raffleDb();
  const { data: raffles, error } = await db
    .from('raffles')
    .select('id, slug, title, status, price_ars, total_numbers, first_number, draws_at, permit, winner_number, created_at, raffle_prizes(title, image, position)')
    .order('created_at', { ascending: false })
    .limit(100);
  const visible = await rafflesVisible();
  if (error) {
    if (isMissingTable(error)) return NextResponse.json({ ready: false, visible, raffles: [] });
    return NextResponse.json({ error: 'No se pudieron leer las rifas.' }, { status: 500 });
  }
  const rows = await Promise.all(
    (raffles ?? []).map(async (r) => {
      const { data } = await db.from('raffle_purchases').select('numbers, amount_ars, status').eq('raffle_id', r.id).in('status', ['review', 'paid']).limit(1000);
      const paid = (data ?? []).filter((p) => p.status === 'paid');
      return {
        ...r,
        sold: paid.reduce((n, p) => n + p.numbers.length, 0),
        collected: paid.reduce((n, p) => n + p.amount_ars, 0),
        review: (data ?? []).length - paid.length,
      };
    })
  );
  return NextResponse.json({ ready: true, visible, raffles: rows });
}

const text = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);
const schema = z.object({
  id: z.string().uuid().nullish(),
  title: z.string().trim().min(4).max(90),
  description: text(400),
  price: z.number().int().min(1).max(MAX_PRICE_ARS),
  total: z.number().int().min(MIN_NUMBERS).max(MAX_NUMBERS),
  drawsAt: z.string().datetime().nullish(),
  drawInfo: text(200),
  permit: text(120),
  rules: text(3000),
  prizes: z
    .array(
      z.object({
        id: z.string().uuid().or(z.literal('')),
        productId: z.string().uuid().nullable(),
        title: z.string().trim().min(1).max(200),
        productSlug: z.string().max(250).nullable(),
        image: z.string().url().max(600).nullable(),
        sizes: z.array(z.string().trim().min(1).max(40)).max(40),
      })
    )
    .min(1)
    .max(MAX_PRIZES),
});

/** Crea una rifa (queda en borrador) o guarda los cambios de una */
export async function POST(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Revisá los datos de la rifa.' }, { status: 400 });
  const d = parsed.data;
  const db = raffleDb();
  const payload = {
    title: d.title,
    description: d.description,
    price_ars: d.price,
    total_numbers: d.total,
    first_number: firstNumberFor(d.total),
    draws_at: d.drawsAt ?? null,
    draw_info: d.drawInfo,
    permit: d.permit,
    rules: d.rules,
    prizes: d.prizes.map((p) => ({ id: p.id, product_id: p.productId ?? '', title: p.title, product_slug: p.productSlug, image: p.image, sizes: p.sizes })),
  };
  const base = slugify(d.title).slice(0, 60) || 'rifa';
  // Dos rifas pueden llamarse igual: la segunda lleva un número en la dirección
  for (let i = 0; i < 6; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const { data, error } = await db.rpc('raffle_save', { p_id: d.id ?? null, p: { ...payload, slug } });
    if (!error) {
      refreshRaffles();
      return NextResponse.json({ id: data });
    }
    if (error.code === '23505' && !d.id) continue;
    if (isMissingTable(error)) return NextResponse.json({ error: 'Falta correr supabase/migration-rifas.sql en Supabase.' }, { status: 409 });
    const known = raffleError(error.message);
    if (!known) console.error('[RIFAS] No se pudo guardar:', error.message);
    return NextResponse.json({ error: known?.text ?? 'No se pudo guardar la rifa.', code: known?.code }, { status: known ? 409 : 500 });
  }
  return NextResponse.json({ error: 'Ya hay varias rifas con ese nombre. Cambialo.' }, { status: 409 });
}

/** Prende o apaga la sección entera en la web */
export async function PATCH(req: NextRequest) {
  if (!(await isAdminRequest())) return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  const parsed = z.object({ visible: z.boolean() }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Revisá los datos.' }, { status: 400 });
  const { error } = await raffleDb().from('settings').upsert({ key: RAFFLES_SETTING, value: { visible: parsed.data.visible } }, { onConflict: 'key' });
  if (error) return NextResponse.json({ error: 'No se pudo guardar.' }, { status: 500 });
  refreshRaffles();
  return NextResponse.json({ visible: parsed.data.visible });
}

/** El link del menú y la franja de la portada se leen con caché */
function refreshRaffles() {
  revalidateTag(RAFFLES_TAG);
  revalidatePath('/');
}

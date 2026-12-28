import { NextRequest, NextResponse } from 'next/server';
import { raffleDb, rafflesVisible } from '@/lib/raffles/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Qué números están ocupados, para que la grilla abierta se ponga al día sola.
 * La respuesta se comparte unos segundos entre todos los que miran: no es una
 * consulta a la base por persona. Si queda vieja, igual decide la base al reservar.
 */
export async function GET(_req: NextRequest, { params }: { params: { slug: string } }) {
  // El dueño, que puede estar probándola apagada, ve la grilla como cargó
  if (!(await rafflesVisible())) return NextResponse.json({ error: 'No existe' }, { status: 404 });
  const db = raffleDb();
  const { data: r, error } = await db.from('raffles').select('id, status').eq('slug', params.slug).maybeSingle();
  if (error) return NextResponse.json({ error: 'No disponible' }, { status: 503 });
  if (!r || r.status === 'draft') return NextResponse.json({ error: 'No existe' }, { status: 404 });
  const { data: taken, error: failed } = await db.rpc('raffle_taken_numbers', { p_raffle_id: r.id });
  if (failed) return NextResponse.json({ error: 'No disponible' }, { status: 503 });
  return NextResponse.json({ status: r.status, taken: taken ?? [] }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=5, stale-while-revalidate=10' } });
}

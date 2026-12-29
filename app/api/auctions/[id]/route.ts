import { NextRequest, NextResponse } from 'next/server';
import { getPublicAuction } from '@/lib/auctions/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

/** Una subasta con sus pujas, sin nombres ni teléfonos. La página la pide cada pocos segundos. */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const auction = await getPublicAuction(params.id);
    if (!auction) return NextResponse.json({ error: 'No encontramos esta subasta.' }, { status: 404 });
    return NextResponse.json({ auction, now: Date.now() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[SUBASTAS] No se pudo leer:', params.id, (e as Error).message);
    return NextResponse.json({ error: 'No pudimos cargar la subasta.' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import { listOpenAuctions } from '@/lib/auctions/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

/** Las subastas en marcha, con la hora del servidor: el reloj de la página no depende del de la persona */
export async function GET() {
  try {
    return NextResponse.json({ auctions: await listOpenAuctions(), now: Date.now() }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[SUBASTAS] No se pudieron listar:', (e as Error).message);
    return NextResponse.json({ error: 'No pudimos cargar las subastas.' }, { status: 500 });
  }
}

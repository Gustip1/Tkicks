import { randomUUID } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { raffleError } from '@/lib/raffles/shared';
import { isUuid, raffleDb } from '@/lib/raffles/server';
import { raffleLimiter } from '@/lib/security/rate-limiter';
import { getClientIp } from '@/lib/security/get-client-ip';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };
const MAX_BYTES = 4 * 1024 * 1024;

/** El comprobante de una compra de números. Lo sube quien tiene el link de su compra. */
export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (raffleLimiter.isBlocked(ip)) return NextResponse.json({ error: 'Hiciste muchos intentos seguidos. Probá en unos minutos.' }, { status: 429 });
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const id = form?.get('id');
  if (!isUuid(id) || !(file instanceof File)) return NextResponse.json({ error: 'Falta el archivo.' }, { status: 400 });
  const ext = EXTENSIONS[file.type];
  if (!ext) return NextResponse.json({ error: 'Ese tipo de archivo no se puede subir. Mandá una foto, una captura o el PDF del comprobante.' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'El archivo es muy pesado. Probá con una captura de pantalla.' }, { status: 413 });
  raffleLimiter.recordFailedAttempt(ip);

  const db = raffleDb();
  const { data: purchase } = await db.from('raffle_purchases').select('id, status').eq('id', id).maybeSingle();
  if (!purchase || purchase.status === 'cancelled') return NextResponse.json({ error: 'No encontramos esa compra.' }, { status: 404 });

  const path = `payment-proofs/rifa-${id}-${randomUUID()}.${ext}`;
  const { error: upErr } = await db.storage.from('payment-proofs').upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (upErr) {
    console.error('[RIFAS] No se pudo subir el comprobante:', upErr.message);
    return NextResponse.json({ error: 'No se pudo subir el archivo.' }, { status: 500 });
  }
  const url = db.storage.from('payment-proofs').getPublicUrl(path).data.publicUrl;
  const { error } = await db.rpc('raffle_attach_proof', { p_purchase_id: id, p_url: url });
  if (error) {
    console.error('[RIFAS] No se pudo guardar el comprobante:', error.message);
    return NextResponse.json({ error: raffleError(error.message)?.text ?? 'No se pudo guardar el comprobante.' }, { status: 409 });
  }
  return NextResponse.json({ ok: true });
}

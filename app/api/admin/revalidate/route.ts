import { NextResponse } from 'next/server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getServerProfile } from '@/lib/supabase/server';
import { INSTALLMENTS_PROMO_TAG } from '@/lib/installmentsPromo';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Fuerza a regenerar las páginas cacheadas (home, nosotros) apenas el admin
 * guarda un cambio en /admin/portada, /admin/ajustes u /admin/opiniones —
 * sin esto, el home (revalidate=300) puede tardar varios minutos y varias
 * visitas hasta mostrar el cambio.
 */
export async function POST() {
  const { profile } = await getServerProfile();
  if (profile?.role !== 'admin') {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  }

  revalidatePath('/');
  revalidatePath('/nosotros');
  revalidatePath('/api/instagram/posts');
  // La promo de 3 cuotas va en el HTML de todas las páginas (banner de arriba)
  revalidateTag(INSTALLMENTS_PROMO_TAG);

  return NextResponse.json({ revalidated: true });
}

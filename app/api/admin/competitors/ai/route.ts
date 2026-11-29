import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { AI_MODEL, AiRequestSchema, aiEnabled, judgeListings } from '@/lib/competitorAI';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// La IA puede tardar unos segundos en analizar todas las publicaciones
export const maxDuration = 60;

async function requireAdmin() {
  const supabase = await createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, status: 401, error: 'No autorizado' };
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single();
  if (profile?.role !== 'admin') return { ok: false as const, status: 403, error: 'Sólo admin' };
  return { ok: true as const };
}

/**
 * POST { product, listings } → qué publicaciones son el mismo producto, cuáles
 * parecidas y cuáles otro, más una lectura corta del precio.
 */
export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  if (!aiEnabled()) return NextResponse.json({ enabled: false });

  const body = await req.json().catch(() => null);
  const parsed = AiRequestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 });

  const result = await judgeListings(parsed.data);
  if (!result.ok) return NextResponse.json({ enabled: true, error: result.error }, { status: 502 });
  return NextResponse.json({ enabled: true, model: AI_MODEL, ...result.judgement });
}

/** ¿Está activa la comparación con IA? (para la página Competencia) */
export async function GET() {
  const auth = await requireAdmin();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json({ enabled: aiEnabled(), model: AI_MODEL });
}

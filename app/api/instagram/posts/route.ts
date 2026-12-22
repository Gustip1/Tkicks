import { NextResponse } from 'next/server';
import { getInstagramPosts } from '@/lib/instagram';

export const runtime = 'nodejs';
// Sin esto Next generaba la respuesta una sola vez, al compilar, y quedaba
// {"posts":[]} para siempre aunque después se cargara el token.
export const revalidate = 3600;

/**
 * Los últimos posts en JSON. La portada y /nosotros ya no la piden: leen lo mismo
 * en el servidor (lib/instagram.ts).
 */
export async function GET() {
  const posts = await getInstagramPosts(8);
  return NextResponse.json({ posts });
}

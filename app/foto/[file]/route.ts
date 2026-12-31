import { FRAMED_SIZES } from '@/lib/images/framed';
import { framePhoto } from '@/lib/images/framePhoto';

/**
 * La foto de un producto lista para un marco cuadrado, sin las bandas blancas
 * que trae cuando era apaisada (lib/images/framed.ts).
 *
 * Solo sirve fotos de productos de la tienda: el nombre se valida y la
 * dirección de origen se arma acá, nunca se recibe una dirección de afuera.
 * Cada foto se arma una vez y queda en el CDN (los nombres no se reutilizan).
 */
export const runtime = 'nodejs';

const EXTENSIONS = ['webp', 'jpg', 'jpeg', 'png'];

export async function GET(req: Request, { params }: { params: { file: string } }) {
  const m = /^([\w-]{1,80})\.webp$/.exec(params.file);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!m || !base) return new Response('No encontrada', { status: 404 });
  const asked = Number(new URL(req.url).searchParams.get('w'));
  const side = FRAMED_SIZES.find((s) => s === asked) ?? FRAMED_SIZES[0];

  let source: Buffer | null = null;
  for (const ext of EXTENSIONS) {
    try {
      const res = await fetch(`${base}/storage/v1/object/public/product-images/${m[1]}.${ext}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (res.ok) {
        source = Buffer.from(await res.arrayBuffer());
        break;
      }
    } catch {
      /* se prueba la extensión siguiente */
    }
  }
  if (!source) return new Response('No encontrada', { status: 404, headers: { 'Cache-Control': 'public, s-maxage=300' } });

  try {
    const out = await framePhoto(source, side);
    return new Response(new Uint8Array(out), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' },
    });
  } catch {
    return new Response('No se pudo preparar la foto', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

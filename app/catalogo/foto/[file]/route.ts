import sharp from 'sharp';

/**
 * Las fotos del catálogo de anuncios, en JPG. Las fotos de la tienda están
 * guardadas en WebP y Meta solo asegura JPG y PNG en los catálogos, así que
 * /catalogo.xml apunta acá (lib/productFeed.ts → feedImageUrl).
 *
 * Solo sirve fotos de productos de la tienda: el nombre se valida y la
 * dirección de origen se arma acá, nunca se recibe una dirección de afuera.
 * Cada foto se convierte una vez y queda guardada en el CDN (los nombres de
 * archivo no se reutilizan).
 */
export const runtime = 'nodejs';

const EXTENSIONS = ['webp', 'jpg', 'jpeg', 'png'];

export async function GET(_req: Request, { params }: { params: { file: string } }) {
  const m = /^([\w-]{1,80})\.jpg$/.exec(params.file);
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!m || !base) return new Response('No encontrada', { status: 404 });

  let source: ArrayBuffer | null = null;
  for (const ext of EXTENSIONS) {
    try {
      const res = await fetch(`${base}/storage/v1/object/public/product-images/${m[1]}.${ext}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
      if (res.ok) {
        source = await res.arrayBuffer();
        break;
      }
    } catch {
      /* se prueba la extensión siguiente */
    }
  }
  if (!source) return new Response('No encontrada', { status: 404, headers: { 'Cache-Control': 'public, s-maxage=300' } });

  try {
    const jpg = await sharp(Buffer.from(source))
      .rotate()
      // Fondo blanco donde la foto tenga transparencia; nunca se agranda
      .flatten({ background: '#ffffff' })
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    return new Response(new Uint8Array(jpg), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' },
    });
  } catch {
    return new Response('No se pudo convertir la foto', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

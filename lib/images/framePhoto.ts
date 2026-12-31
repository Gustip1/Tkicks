import sharp, { type Sharp } from 'sharp';
import { cleanEdge, findBands } from './framed';

/** Solo servidor. La foto cuadrada sin bandas blancas, en WebP (ver framed.ts) */
export async function framePhoto(source: Buffer, side: number): Promise<Buffer> {
  const { data, info } = await sharp(source).rotate().flatten({ background: '#ffffff' }).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  const b = findBands(data, info.width, info.height);
  const webp = (s: Sharp) => s.webp({ quality: 82 }).toBuffer();
  const whole = sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } });
  if (!(b.top || b.bottom || b.left || b.right)) return webp(whole.resize(side, side, { fit: 'inside', withoutEnlargement: true }));

  const width = info.width - b.left - b.right;
  const height = info.height - b.top - b.bottom;
  const cut = await whole.extract({ left: b.left, top: b.top, width, height }).raw().toBuffer();
  const photo = () => sharp(cut, { raw: { width, height, channels: 3 } });

  // Fondo de estudio: sigue desde su propio borde hasta completar el cuadrado
  const tall = height > width;
  const missing = Math.abs(width - height);
  const length = tall ? height : width;
  const line = (at: number) => {
    const out = new Uint8Array(length * 3);
    for (let i = 0; i < length; i++) {
      const from = (tall ? i * width + at : at * width + i) * 3;
      out.set(cut.subarray(from, from + 3), i * 3);
    }
    return cleanEdge(out);
  };
  const first = line(0);
  const last = line(tall ? width - 1 : height - 1);
  if (first && last && missing > 1) {
    const before = Math.floor(missing / 2);
    const after = missing - before;
    const strip = (edge: Uint8Array, n: number) =>
      sharp(Buffer.from(edge), { raw: { width: tall ? 1 : length, height: tall ? length : 1, channels: 3 } })
        .resize(tall ? n : length, tall ? length : n, { fit: 'fill', kernel: 'nearest' })
        .png()
        .toBuffer();
    const square = await sharp({ create: { width: length, height: length, channels: 3, background: '#ffffff' } })
      .composite([
        { input: await strip(first, before), left: 0, top: 0 },
        { input: await strip(last, after), left: tall ? length - after : 0, top: tall ? 0 : length - after },
        { input: cut, raw: { width, height, channels: 3 }, left: tall ? before : 0, top: tall ? 0 : before },
      ])
      .removeAlpha()
      .raw()
      .toBuffer();
    return webp(sharp(square, { raw: { width: length, height: length, channels: 3 } }).resize(side, side, { withoutEnlargement: true }));
  }

  // Foto sacada con el celular: no hay fondo parejo que continuar, llena el cuadrado
  return webp(photo().resize(side, side, { fit: 'cover' }));
}

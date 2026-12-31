/**
 * Fotos sin franjas para los marcos cuadrados (rifas y accesos de la portada).
 *
 * Al cargar un producto, la foto se guarda cuadrada: si era apaisada queda con
 * dos bandas blancas arriba y abajo, y en un marco gris se ve como un recuadro
 * adentro de otro. `/foto/<archivo>.webp` (app/foto/[file]/route.ts) saca las
 * bandas y continúa el fondo de la propia foto hasta el borde.
 */
const PRODUCT_PHOTO = /\/storage\/v1\/object\/public\/product-images\/([\w-]{1,80})\.(?:webp|jpe?g|png)(?:\?.*)?$/i;

/** Solo fotos de productos de la tienda; cualquier otra dirección queda como está */
export function framedPhoto(url: string): string {
  const m = PRODUCT_PHOTO.exec(url);
  return m ? `/foto/${m[1]}.webp` : url;
}

export const FRAMED_SIZES = [640, 1200] as const;

/** Para el loader de next/image. null: no es una de estas fotos */
export const framedSrc = (src: string, width: number): string | null =>
  src.startsWith('/foto/') ? `${src}?w=${width <= FRAMED_SIZES[0] ? FRAMED_SIZES[0] : FRAMED_SIZES[1]}` : null;

export interface Bands {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Desde acá un píxel cuenta como blanco: las bandas traen algo de ruido de la compresión */
const WHITE = 246;
/** Una banda es angosta como mínimo el 2% del lado: menos no se nota */
const MIN_BAND = 0.02;
/** El borde de la foto de verdad es una línea entera de color. Un producto sobre fondo blanco no llega. */
const FULL_LINE = 0.94;

/**
 * Las bandas blancas alrededor de una foto con fondo propio, en píxeles. Un
 * producto recortado sobre blanco no tiene bandas: su fondo es ese blanco.
 * `data`: RGB, tres valores por píxel.
 */
export function findBands(data: Uint8Array, width: number, height: number): Bands {
  const isWhite = (x: number, y: number) => {
    const i = (y * width + x) * 3;
    return data[i] >= WHITE && data[i + 1] >= WHITE && data[i + 2] >= WHITE;
  };
  /** Cuánto de una línea tiene color, de 0 a 1 */
  const ink = (n: number, length: number, at: (i: number, n: number) => boolean) => {
    let c = 0;
    for (let i = 0; i < length; i++) if (!at(i, n)) c++;
    return c / length;
  };
  const row = (i: number, y: number) => isWhite(i, y);
  const col = (i: number, x: number) => isWhite(x, i);

  /** Avanza mientras la línea sea blanca y mira si lo que sigue la llena de punta a punta */
  const scan = (from: number, step: 1 | -1, lines: number, length: number, at: typeof row): number => {
    let n = 0;
    while (n < lines / 2 && ink(from + step * n, length, at) < 0.02) n++;
    if (n < lines * MIN_BAND || n >= lines / 2) return 0;
    // Dos líneas más adentro: la primera suele venir mezclada con el blanco
    return ink(from + step * (n + 2), length, at) >= FULL_LINE ? n + 2 : 0;
  };

  const top = scan(0, 1, height, width, row);
  const bottom = scan(height - 1, -1, height, width, row);
  const left = scan(0, 1, width, height, col);
  const right = scan(width - 1, -1, width, height, col);
  return { top, bottom, left, right };
}

/** Diferencia de color, por canal, desde la que un píxel del borde ya no es fondo */
const OFF_BACKGROUND = 22;
/** Con más de esto fuera del fondo, el borde no es de estudio */
const MAX_OFF = 0.4;

/**
 * La línea del borde de una foto de estudio, sin el producto: donde la prenda
 * llega hasta el borde va el color del fondo, para que al continuarlo no queden
 * rayas. null: el borde no es un fondo parejo (una foto sacada en un piso).
 */
export function cleanEdge(line: Uint8Array): Uint8Array | null {
  const n = line.length / 3;
  const middle = [0, 1, 2].map((c) => {
    const values = Array.from({ length: n }, (_, i) => line[i * 3 + c]).sort((a, b) => a - b);
    return values[Math.floor(n / 2)];
  });
  const off = Array.from({ length: n }, (_, i) => middle.some((m, c) => Math.abs(line[i * 3 + c] - m) > OFF_BACKGROUND));
  if (off.filter(Boolean).length > n * MAX_OFF) return null;
  const out = Uint8Array.from(line);
  // El filo de la prenda es una mezcla: se limpian también los píxeles de al lado
  const near = Math.max(2, Math.round(n * 0.006));
  for (let i = 0; i < n; i++) {
    let dirty = false;
    for (let j = Math.max(0, i - near); j <= Math.min(n - 1, i + near); j++) if (off[j]) dirty = true;
    if (dirty) out.set(middle, i * 3);
  }
  return out;
}

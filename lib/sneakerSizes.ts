/**
 * Tabla de talles de zapatillas: la de Nike, usada como tabla global de la tienda.
 *
 * El dueño carga los talles en US (como vienen en la caja). Con esta tabla cada
 * talle trae solo su equivalencia: talle argentino, EU, UK y los centímetros.
 * No se carga a mano en ningún lado: un talle nuevo ya sale con sus datos.
 *
 * Fuentes (bajadas el 8/12/2026):
 * - US, UK, EU, CM y largo del pie: las tablas oficiales de Nike, copiadas tal cual
 *   (nike.com/size-fit/mens-footwear, /womens-footwear y /kids-footwear).
 *   "CM" es el número que figura en la etiqueta y en la caja; Nike aclara que NO
 *   es el largo del pie. El largo del pie viene en pulgadas y acá se pasa a cm.
 * - Talle argentino: Nike no lo publica en esas tablas. Sale de cómo lo publican
 *   las tiendas que venden Nike y Jordan en el país (catálogo público de Grid,
 *   más de 150 modelos de hombre, mujer y niños): es el EU de Nike menos 1.
 *   La única excepción observada es el 4.5 de hombre (36).
 *
 * Adidas coincide con esta tabla entre el US 7 y el 11 (mismo talle argentino y
 * mismos cm); por debajo y por encima difiere en medio punto.
 */

export type SizeLine = 'men' | 'women' | 'kids';

export interface SneakerSize {
  line: SizeLine;
  /** Talle US como lo escribe Nike: "9", "9.5", "5Y", "10C" */
  us: string;
  /** Talle argentino */
  arg: number;
  eu: number;
  uk: number;
  /** Centímetros de la etiqueta y la caja (CM / JP) */
  cm: number;
  /** Largo del pie para ese talle, en cm; null donde Nike no lo informa */
  footCm: number | null;
}

const list = (s: string) => s.split('|').map((x) => x.trim());
const nums = (s: string) => list(s).map(Number);

/** "10 5/16" (pulgadas) → centímetros con un decimal */
function inchesToCm(v: string | undefined): number | null {
  const m = /^(\d+)(?:\s+(\d+)\/(\d+))?$/.exec((v ?? '').trim());
  if (!m) return null;
  const inches = Number(m[1]) + (m[2] ? Number(m[2]) / Number(m[3]) : 0);
  return Math.round(inches * 2.54 * 10) / 10;
}

/** Excepciones a "EU menos 1" vistas en las tiendas del país */
const ARG_EXCEPTIONS: Record<SizeLine, Record<string, number>> = {
  men: { '4.5': 36 },
  women: {},
  kids: {},
};

function build(line: SizeLine, t: { us: string; uk: string; cm: string; eu: string; foot: string }): SneakerSize[] {
  const us = list(t.us);
  const uk = nums(t.uk);
  const cm = nums(t.cm);
  const eu = nums(t.eu);
  const foot = list(t.foot);
  return us.map((size, i) => ({
    line,
    us: size,
    arg: ARG_EXCEPTIONS[line][size] ?? eu[i] - 1,
    eu: eu[i],
    uk: uk[i],
    cm: cm[i],
    footCm: inchesToCm(foot[i]),
  }));
}

/** Hombre (y unisex): es la tabla con la que se cargan casi todos los pares */
export const NIKE_MEN: SneakerSize[] = build('men', {
  us: '3.5 | 4 | 4.5 | 5 | 5.5 | 6 | 6.5 | 7 | 7.5 | 8 | 8.5 | 9 | 9.5 | 10 | 10.5 | 11 | 11.5 | 12 | 12.5 | 13 | 13.5 | 14 | 14.5 | 15 | 15.5 | 16 | 16.5 | 17 | 17.5 | 18 | 18.5 | 19 | 19.5 | 20 | 20.5 | 21 | 21.5 | 22',
  uk: '3 | 3.5 | 4 | 4.5 | 5 | 5.5 | 6 | 6 | 6.5 | 7 | 7.5 | 8 | 8.5 | 9 | 9.5 | 10 | 10.5 | 11 | 11.5 | 12 | 12.5 | 13 | 13.5 | 14 | 14.5 | 15 | 15.5 | 16 | 16.5 | 17 | 17.5 | 18 | 18.5 | 19 | 19.5 | 20 | 20.5 | 21',
  cm: '22.5 | 23 | 23.5 | 23.5 | 24 | 24 | 24.5 | 25 | 25.5 | 26 | 26.5 | 27 | 27.5 | 28 | 28.5 | 29 | 29.5 | 30 | 30.5 | 31 | 31.5 | 32 | 32.5 | 33 | 33.5 | 34 | 34.5 | 35 | 35.5 | 36 | 36.5 | 37 | 37.5 | 38 | 38.5 | 39 | 39.5 | 40',
  eu: '35.5 | 36 | 36.5 | 37.5 | 38 | 38.5 | 39 | 40 | 40.5 | 41 | 42 | 42.5 | 43 | 44 | 44.5 | 45 | 45.5 | 46 | 47 | 47.5 | 48 | 48.5 | 49 | 49.5 | 50 | 50.5 | 51 | 51.5 | 52 | 52.5 | 53 | 53.5 | 54 | 54.5 | 55 | 55.5 | 56 | 56.5',
  foot: '8 1/2 | 8 11/16 | 8 13/16 | 9 | 9 3/16 | 9 5/16 | 9 1/2 | 9 11/16 | 9 13/16 | 10 | 10 3/16 | 10 5/16 | 10 1/2 | 10 11/16 | 10 13/16 | 11 | 11 3/16 | 11 5/16 | 11 1/2 | 11 11/16 | 11 13/16 | 12 | 12 3/16 | 12 5/16 | 12 1/2 | 12 11/16 | 12 13/16 | 13 | 13 3/16 | 13 5/16 | 13 1/2 | 13 11/16 | 13 13/16 | 14 | 14 3/16 | 14 5/16 | 14 1/2 | 14 11/16',
});

/** Mujer: talles que terminan en W ("8.5W") o modelos de mujer */
export const NIKE_WOMEN: SneakerSize[] = build('women', {
  us: '3.5 | 4 | 4.5 | 5 | 5.5 | 6 | 6.5 | 7 | 7.5 | 8 | 8.5 | 9 | 9.5 | 10 | 10.5 | 11 | 11.5 | 12 | 12.5 | 13 | 13.5 | 14 | 14.5 | 15 | 15.5 | 16 | 16.5 | 17 | 17.5 | 18 | 18.5 | 19 | 19.5 | 20 | 20.5 | 21 | 21.5 | 22 | 22.5',
  uk: '1.5 | 1.5 | 2 | 2.5 | 3 | 3.5 | 4 | 4.5 | 5 | 5.5 | 6 | 6.5 | 7 | 7.5 | 8 | 8.5 | 9 | 9.5 | 10 | 10.5 | 11 | 11.5 | 12 | 12.5 | 13 | 13.5 | 14 | 14.5 | 15 | 15.5 | 16 | 16.5 | 17 | 17.5 | 18 | 18.5 | 19 | 19.5 | 20',
  cm: '21 | 21 | 21.5 | 22 | 22.5 | 23 | 23.5 | 24 | 24.5 | 25 | 25.5 | 26 | 26.5 | 27 | 27.5 | 28 | 28.5 | 29 | 29.5 | 30 | 30.5 | 31 | 31.5 | 32 | 32.5 | 33 | 33.5 | 34 | 34.5 | 35 | 35.5 | 36 | 36.5 | 37 | 37.5 | 38 | 38.5 | 39 | 39.5',
  eu: '33.5 | 34.5 | 35 | 35.5 | 36 | 36.5 | 37.5 | 38 | 38.5 | 39 | 40 | 40.5 | 41 | 42 | 42.5 | 43 | 44 | 44.5 | 45 | 45.5 | 46 | 47 | 47.5 | 48 | 48.5 | 49 | 50 | 50.5 | 51 | 51.5 | 52 | 52.5 | 53 | 53.5 | 54 | 54.5 | 55 | 55.5 | 56',
  // Nike informa el largo del pie solo hasta el 17 de mujer
  foot: '8 3/16 | 8 5/16 | 8 1/2 | 8 11/16 | 8 13/16 | 9 | 9 3/16 | 9 5/16 | 9 1/2 | 9 11/16 | 9 13/16 | 10 | 10 3/16 | 10 5/16 | 10 1/2 | 10 11/16 | 10 13/16 | 11 | 11 3/16 | 11 5/16 | 11 1/2 | 11 11/16 | 11 13/16 | 12 | 12 3/16 | 12 5/16 | 12 1/2 | 12 11/16',
});

/** Niños: bebés (1C–7C), chicos (8C–13.5C) y grandes (1Y–7Y, los "GS") */
export const NIKE_KIDS: SneakerSize[] = [
  ...build('kids', {
    us: '1C | 2C | 3C | 4C | 5C | 6C | 7C',
    uk: '0.5 | 1.5 | 2.5 | 3.5 | 4.5 | 5.5 | 6.5',
    cm: '7 | 8 | 9 | 10 | 11 | 12 | 13',
    eu: '16 | 17 | 18.5 | 19.5 | 21 | 22 | 23.5',
    foot: '3 9/16 | 3 15/16 | 4 4/16 | 4 9/16 | 4 15/16 | 5 4/16 | 5 9/16',
  }),
  ...build('kids', {
    us: '8C | 9C | 10C | 10.5C | 11C | 11.5C | 12C | 12.5C | 13C | 13.5C',
    uk: '7.5 | 8.5 | 9.5 | 10 | 10.5 | 11 | 11.5 | 12 | 12.5 | 13',
    cm: '14 | 15 | 16 | 16.5 | 17 | 17.5 | 18 | 18.5 | 19 | 19.5',
    eu: '25 | 26 | 27 | 27.5 | 28 | 28.5 | 29.5 | 30 | 31 | 31.5',
    foot: '5 15/16 | 6 4/16 | 6 9/16 | 6 12/16 | 6 15/16 | 7 1/16 | 7 4/16 | 7 7/16 | 7 9/16 | 7 12/16',
  }),
  ...build('kids', {
    us: '1Y | 1.5Y | 2Y | 2.5Y | 3Y | 3.5Y | 4Y | 4.5Y | 5Y | 5.5Y | 6Y | 6.5Y | 7Y',
    uk: '13.5 | 1 | 1.5 | 2 | 2.5 | 3 | 3.5 | 4 | 4.5 | 5 | 5.5 | 6 | 6',
    cm: '20 | 20.5 | 21 | 21.5 | 22 | 22.5 | 23 | 23.5 | 23.5 | 24 | 24 | 24.5 | 25',
    eu: '32 | 33 | 33.5 | 34 | 35 | 35.5 | 36 | 36.5 | 37.5 | 38 | 38.5 | 39 | 40',
    foot: '7 15/16 | 8 1/16 | 8 4/16 | 8 7/16 | 8 9/16 | 8 12/16 | 8 13/16 | 8 15/16 | 9 2/16 | 9 4/16 | 9 6/16 | 9 9/16 | 9 11/16',
  }),
];

export const SIZE_TABLES: Record<SizeLine, SneakerSize[]> = { men: NIKE_MEN, women: NIKE_WOMEN, kids: NIKE_KIDS };

/**
 * Qué tabla corresponde según el nombre del producto: "(W)", "WMNS" o "Mujer"
 * es de mujer; "(GS)", "(PS)", "(TD)" o "Niños", de niños. El resto, hombre.
 */
export function sizeLineFor(title: string | null | undefined): SizeLine {
  const t = title ?? '';
  if (/\((gs|ps|td)\)|\b(gs|grade school|preschool|toddler)\b|\bni[ñn]os?\b|\bkids?\b/i.test(t)) return 'kids';
  if (/\(w\)|\bwmns\b|\bwomen'?s?\b|\bmujer\b/i.test(t)) return 'women';
  return 'men';
}

/**
 * Lee un talle como lo carga el dueño y devuelve su fila de la tabla.
 * Acepta "9", "9.5", "9,5", "US 9", "9 US", "8.5W", "5Y", "10C" y también un
 * talle con texto atrás ("9 FIT 8 8.5": vale el primer número). Un número que
 * no es un talle US (un 42, que es EU o argentino) no se adivina: null.
 */
export function readSneakerSize(label: string | null | undefined, line: SizeLine = 'men'): SneakerSize | null {
  const m = /^\s*(?:us\s*)?(\d{1,2})(?:[.,](5|0))?\s*([ycwm])?(?![a-z0-9.,])/i.exec(label ?? '');
  if (!m) return null;
  const n = `${Number(m[1])}${m[2] === '5' ? '.5' : ''}`;
  const suffix = (m[3] ?? '').toUpperCase();
  const table: SizeLine = suffix === 'Y' || suffix === 'C' ? 'kids' : suffix === 'W' ? 'women' : suffix === 'M' ? 'men' : line;
  // En niños, un número sin letra es un talle "Y" (los GS)
  const key = table === 'kids' ? `${n}${suffix === 'C' ? 'C' : 'Y'}` : n;
  return SIZE_TABLES[table].find((r) => r.us === key) ?? null;
}

/** 41.5 → "41,5" */
export function formatSize(n: number): string {
  return String(n).replace('.', ',');
}

/** "ARG 41,5 · 27 cm": lo que se ve junto al talle elegido */
export function sizeSummary(s: SneakerSize): string {
  return `ARG ${formatSize(s.arg)} · ${formatSize(s.cm)} cm`;
}

/**
 * Las filas para mostrar en la guía de un producto: sus talles y dos de margen
 * para cada lado, así se puede comparar con el de al lado sin una tabla eterna.
 */
export function tableWindow(sizes: SneakerSize[], line: SizeLine, margin = 2): SneakerSize[] {
  const table = SIZE_TABLES[line];
  const idx = sizes.filter((s) => s.line === line).map((s) => table.indexOf(s)).filter((i) => i >= 0);
  if (idx.length === 0) return [];
  const from = Math.max(0, Math.min(...idx) - margin);
  const to = Math.min(table.length - 1, Math.max(...idx) + margin);
  return table.slice(from, to + 1);
}

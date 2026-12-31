import { timeLabel } from '@/lib/auctions/shared';
import { formatARS } from '@/lib/utils';

/**
 * Lo que está abierto ahora: rifas a la venta y subastas en marcha. Es la
 * prioridad del dueño (dic 2026): mientras haya algo abierto tiene su acceso en
 * la portada, en el catálogo y arriba de todo en el menú; si no, no aparece.
 *
 * Sin red: textos y cuentas. La lectura está en lib/live/server.ts.
 */
export interface LiveRaffle {
  slug: string;
  priceArs: number;
  /** Números sin vender ni reservar */
  left: number;
  drawsAt: string | null;
  photos: string[];
  /** Todos los premios son zapatillas */
  sneakers: boolean;
}

export interface LiveAuction {
  id: string;
  endAt: string;
  /** La puja más alta, o el precio de salida */
  price: number;
  photo: string | null;
  sneaker: boolean;
}

export interface LiveNow {
  /** Cuándo se leyó: el servidor y el navegador dibujan lo mismo hasta que arranca el reloj */
  at: number;
  /** A la venta, incluso las que ya no tienen números */
  raffles: LiveRaffle[];
  auctions: LiveAuction[];
}

export const NOTHING_LIVE: LiveNow = { at: 0, raffles: [], auctions: [] };

export interface Shortcut {
  kind: 'rifa' | 'subasta';
  href: string;
  title: string;
  price: string;
  left: string;
  cta: string;
  photos: string[];
  /** Dos fotos de zapatillas van una arriba de la otra: al lado se cortaban a la mitad */
  stack: boolean;
  /** Para la tira del catálogo: se entiende sola */
  short: string;
  /** Para el menú, al lado de «Rifas» o «Subastas» */
  note: string;
}

export const leftText = (n: number) => (n === 1 ? 'Queda 1 número' : `Quedan ${n} números`);

/** Con tres fotos el mosaico quedaría con un hueco: van dos */
const mosaic = (photos: (string | null)[]) => {
  const list = Array.from(new Set(photos.filter((p): p is string => Boolean(p)))).slice(0, 4);
  return list.length === 3 ? list.slice(0, 2) : list;
};

/** Los accesos que corresponden en este momento, primero la rifa. Una sola: directo a ella. */
export function shortcutsOf(live: LiveNow, now: number): Shortcut[] {
  const out: Shortcut[] = [];

  const raffles = live.raffles.filter((r) => r.left > 0 && (!r.drawsAt || new Date(r.drawsAt).getTime() > now));
  if (raffles.length) {
    const one = raffles.length === 1;
    const price = formatARS(Math.min(...raffles.map((r) => r.priceArs)));
    const left = raffles.reduce((n, r) => n + r.left, 0);
    out.push({
      kind: 'rifa',
      href: one ? `/rifas/${raffles[0].slug}` : '/rifas',
      title: one ? 'Rifa' : `${raffles.length} rifas`,
      price: one ? `${price} el número` : `Desde ${price}`,
      left: leftText(left),
      cta: one ? 'Elegir número' : 'Ver rifas',
      // Primero una de cada rifa; el resto se completa con las demás
      photos: mosaic([...raffles.map((r) => r.photos[0] ?? null), ...raffles.flatMap((r) => r.photos.slice(1))]),
      stack: raffles.every((r) => r.sneakers),
      short: one ? 'Rifa abierta' : `${raffles.length} rifas abiertas`,
      note: leftText(left),
    });
  }

  const auctions = live.auctions.filter((a) => new Date(a.endAt).getTime() > now).sort((a, b) => new Date(a.endAt).getTime() - new Date(b.endAt).getTime());
  if (auctions.length) {
    const one = auctions.length === 1;
    out.push({
      kind: 'subasta',
      href: one ? `/subastas/${auctions[0].id}` : '/subastas',
      title: one ? 'Subasta' : `${auctions.length} subastas`,
      price: `${one ? 'Va en' : 'Desde'} ${formatARS(Math.min(...auctions.map((a) => a.price)))}`,
      left: `Cierre en ${timeLabel(new Date(auctions[0].endAt).getTime() - now)}`,
      cta: 'Pujar',
      photos: mosaic(auctions.map((a) => a.photo)),
      stack: auctions.every((a) => a.sneaker),
      short: one ? 'Subasta abierta' : `${auctions.length} subastas abiertas`,
      note: one ? '1 abierta' : `${auctions.length} abiertas`,
    });
  }
  return out;
}

/** Cada cuánto mirar el reloj: en la última hora se ven los segundos */
export function tickEvery(live: LiveNow, now: number): number {
  return live.auctions.some((a) => {
    const ms = new Date(a.endAt).getTime() - now;
    return ms > 0 && ms < 3_660_000;
  })
    ? 1000
    : 15_000;
}

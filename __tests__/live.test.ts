import { describe, expect, it } from 'vitest';
import { shortcutsOf, tickEvery, type LiveNow } from '@/lib/live/shared';
import { cleanEdge, findBands, framedPhoto, framedSrc } from '@/lib/images/framed';
import { calmText } from '@/lib/raffles/shared';

const NOW = Date.parse('2026-12-31T15:00:00Z');
const inHours = (h: number) => new Date(NOW + h * 3_600_000).toISOString();
const raffle = (over: Partial<LiveNow['raffles'][number]> = {}) => ({ slug: 'cuatro-pares', priceArs: 8300, left: 35, drawsAt: inHours(200), photos: ['a', 'b', 'c', 'd'], sneakers: true, ...over });
const auction = (id: string, hours: number, price: number) => ({ id, endAt: inHours(hours), price, photo: `foto-${id}`, sneaker: false });
const live = (over: Partial<LiveNow>): LiveNow => ({ at: NOW, raffles: [], auctions: [], ...over });
const plain = (s: string) => s.replace(/\s/g, ' ');

describe('accesos a rifas y subastas', () => {
  it('sin nada abierto no hay accesos', () => {
    expect(shortcutsOf(live({}), NOW)).toEqual([]);
  });

  it('una sola lleva directo; varias, a la lista', () => {
    const one = shortcutsOf(live({ raffles: [raffle()], auctions: [auction('x', 5, 5000)] }), NOW);
    expect(one.map((s) => s.href)).toEqual(['/rifas/cuatro-pares', '/subastas/x']);
    const many = shortcutsOf(live({ raffles: [raffle(), raffle({ slug: 'otra', priceArs: 5000 })], auctions: [auction('x', 5, 9000), auction('y', 3, 5000)] }), NOW);
    expect(many.map((s) => [s.href, s.title, plain(s.price)])).toEqual([
      ['/rifas', '2 rifas', 'Desde $ 5.000'],
      ['/subastas', '2 subastas', 'Desde $ 5.000'],
    ]);
  });

  it('el cierre es el de la que termina primero', () => {
    const [s] = shortcutsOf(live({ auctions: [auction('x', 30, 5000), auction('y', 3, 5000)] }), NOW);
    expect(s.left).toBe('Cierre en 3 h 0 min');
  });

  it('una subasta vencida, una rifa sin números o ya sorteada no se anuncian', () => {
    const all = live({ raffles: [raffle({ left: 0 }), raffle({ drawsAt: inHours(-1) })], auctions: [auction('x', -0.01, 5000)] });
    expect(shortcutsOf(all, NOW)).toEqual([]);
    // Con la página abierta, desaparece cuando llega la hora
    const open = live({ auctions: [auction('x', 1, 5000)] });
    expect(shortcutsOf(open, NOW)).toHaveLength(1);
    expect(shortcutsOf(open, NOW + 3_600_001)).toHaveLength(0);
  });

  it('con tres fotos van dos, y nunca más de cuatro ni repetidas', () => {
    const photos = (list: string[]) => shortcutsOf(live({ raffles: [raffle({ photos: list })] }), NOW)[0].photos;
    expect(photos(['a', 'b', 'c'])).toEqual(['a', 'b']);
    expect(photos(['a', 'a', 'b'])).toEqual(['a', 'b']);
    expect(photos(['a', 'b', 'c', 'd', 'e'])).toHaveLength(4);
  });

  it('dice «Queda 1 número»', () => {
    expect(shortcutsOf(live({ raffles: [raffle({ left: 1 })] }), NOW)[0].left).toBe('Queda 1 número');
  });

  it('el reloj corre por segundo solo en la última hora', () => {
    expect(tickEvery(live({ auctions: [auction('x', 20, 1)] }), NOW)).toBe(15_000);
    expect(tickEvery(live({ auctions: [auction('x', 0.5, 1)] }), NOW)).toBe(1000);
    expect(tickEvery(live({ auctions: [auction('x', -1, 1)] }), NOW)).toBe(15_000);
  });
});

describe('fotos sin franjas', () => {
  const base = 'https://x.supabase.co/storage/v1/object/public/product-images';

  it('solo toca fotos de productos de la tienda', () => {
    expect(framedPhoto(`${base}/1766-abc.webp`)).toBe('/foto/1766-abc.webp');
    expect(framedPhoto(`${base}/1766-abc.jpg`)).toBe('/foto/1766-abc.webp');
    for (const url of ['https://otra.com/a.webp', `${base}/../../etc/passwd`, `${base}/sm/a.webp`]) expect(framedPhoto(url)).toBe(url);
    expect(framedSrc('/foto/a.webp', 390)).toBe('/foto/a.webp?w=640');
    expect(framedSrc('/foto/a.webp', 828)).toBe('/foto/a.webp?w=1200');
    expect(framedSrc('/logo.png', 390)).toBeNull();
  });

  /** Una foto de 100 × 100 pintada con la función */
  const paint = (at: (x: number, y: number) => number) => Uint8Array.from({ length: 30_000 }, (_, i) => at(Math.floor(i / 3) % 100, Math.floor(i / 300)));

  it('encuentra las bandas de una foto apaisada con fondo gris', () => {
    const b = findBands(paint((_, y) => (y < 20 || y >= 80 ? 255 : 210)), 100, 100);
    expect(b).toEqual({ top: 22, bottom: 22, left: 0, right: 0 });
  });

  it('un producto recortado sobre blanco no tiene bandas', () => {
    const b = findBands(paint((x, y) => (x > 20 && x < 80 && y > 20 && y < 80 ? 30 : 255)), 100, 100);
    expect(b).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });

  it('limpia la prenda que toca el borde y descarta un piso', () => {
    const line = Uint8Array.from({ length: 300 }, (_, i) => (i >= 120 && i < 150 ? 20 : 220));
    expect(new Set(cleanEdge(line))).toEqual(new Set([220]));
    const floor = Uint8Array.from({ length: 300 }, (_, i) => (Math.floor(i / 3) * 67) % 255);
    expect(cleanEdge(floor)).toBeNull();
  });
});

describe('textos en mayúsculas', () => {
  const prizes = [{ title: 'ADIDAS ORIGINALS Gray Bad Bunny Edition' }];
  it('se leen como una oración, con los nombres propios de los premios', () => {
    expect(calmText('ELEGI EL PAR QUE VOS QUIERAS DE BAD BUNNY', prizes)).toBe('Elegi el par que vos quieras de Bad Bunny');
  });
  it('lo que ya está bien escrito no se toca', () => {
    expect(calmText('Elegí el par de Bad Bunny', prizes)).toBe('Elegí el par de Bad Bunny');
  });
});

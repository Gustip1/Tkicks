import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import {
  adminPhase, auctionFormErrors, auctionRules, bidError, createError, emptyAuctionForm, formatWhen, looksTooHigh, minBid, numberBidders, parseAmount, phaseOf, phoneText, quickBids, standingOf, timeLabel, timeParts,
} from '@/lib/auctions/shared';
import { formatARS } from '@/lib/utils';

const now = Date.parse('2026-12-29T20:00:00Z'); // 17:00 en Argentina
const at = (ms: number) => new Date(now + ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const auction = (over = {}) => ({ bidCount: 3, price: 80_000, startingPrice: 50_000, minIncrement: 1000, ...over });

describe('cómo está la subasta', () => {
  it('manda el reloj: vencida sigue «active» en la base, pero para la gente terminó', () => {
    expect(phaseOf({ status: 'active', endAt: at(1) }, now)).toBe('live');
    expect(phaseOf({ status: 'active', endAt: at(0) }, now)).toBe('over');
    expect(phaseOf({ status: 'ended', endAt: at(HOUR) }, now)).toBe('over');
    expect(phaseOf({ status: 'cancelled', endAt: at(HOUR) }, now)).toBe('cancelled');
  });

  it('sabe si quien mira va ganando por las pujas de este navegador', () => {
    const bids = [{ id: 'c' }, { id: 'b' }, { id: 'a' }];
    expect(standingOf(bids, [])).toBe('none');
    expect(standingOf(bids, ['a'])).toBe('outbid');
    expect(standingOf(bids, ['a', 'c'])).toBe('winning');
  });

  it('numera a la gente por orden de llegada, sin nombres', () => {
    const map = numberBidders([{ key: 'ana', at: at(3) }, { key: 'leo', at: at(2) }, { key: 'ana', at: at(1) }]);
    expect([map.get('ana'), map.get('leo'), map.size]).toEqual([1, 2, 2]);
  });
});

describe('montos', () => {
  it('la primera puja iguala la salida y las demás suman', () => {
    expect(minBid(auction({ bidCount: 0, price: 50_000 }))).toBe(50_000);
    expect(minBid(auction())).toBe(81_000);
    expect(minBid(auction({ price: 80_000.5 }))).toBe(81_001);
  });

  it('los montos rápidos siempre superan el mínimo', () => {
    for (const minIncrement of [1, 500, 1000, 2000, 10_000]) for (const bidCount of [0, 4]) {
      const a = auction({ minIncrement, bidCount });
      expect(quickBids(a)).toHaveLength(3);
      expect(quickBids(a).every((v) => v > minBid(a))).toBe(true);
    }
  });

  it('lee lo que se escribe y avisa si sobra un cero', () => {
    expect(parseAmount('$ 151.000')).toBe(151_000);
    expect(parseAmount('')).toBe(0);
    expect(looksTooHigh(810_000, 81_000)).toBe(true);
    expect(looksTooHigh(100_000, 81_000)).toBe(false);
    expect(looksTooHigh(9000, 3000)).toBe(false);
  });
});

describe('reloj', () => {
  it('redondea para arriba: marca 0 recién cuando terminó', () => {
    expect(timeParts(1).seconds).toBe(1);
    expect(timeParts(0)).toEqual({ days: 0, hours: 0, minutes: 0, seconds: 0 });
    expect(timeParts(-5000).seconds).toBe(0);
  });

  it('dice lo que queda sin datos de más', () => {
    expect(timeLabel(52 * HOUR)).toBe('2 d 4 h');
    expect(timeLabel(3 * HOUR + 12 * MIN)).toBe('3 h 12 min');
    expect(timeLabel(8 * MIN + 5000)).toBe('8 min 05 s');
    expect(timeLabel(42_000)).toBe('42 s');
  });

  it('escribe la hora de cierre en hora argentina', () => {
    expect(formatWhen('2026-12-30T00:00:00Z', now)).toBe('hoy a las 21:00');
    expect(formatWhen('2026-12-30T04:00:00Z', now)).toBe('mañana a las 01:00');
    expect(formatWhen('2026-12-29T00:00:00Z', now)).toBe('ayer a las 21:00');
    expect(formatWhen('2027-01-01T00:00:00Z', now)).toBe('el jueves 31 de diciembre a las 21:00');
  });
});

describe('textos', () => {
  it('las reglas salen de los números de esa subasta', () => {
    const text = auctionRules({ minIncrement: 2000, snipeWindow: 120, snipeExtend: 300 }, formatARS).join(' ');
    expect(text).toContain('2.000');
    expect(text).toContain('últimos 2 minutos, el reloj vuelve a 5 minutos');
    expect(auctionRules({ minIncrement: 2000, snipeWindow: 0, snipeExtend: 0 }, formatARS).join(' ')).not.toContain('reloj vuelve');
  });

  it('entiende todos los errores de la función que registra las pujas', () => {
    const sql = readFileSync('supabase/migration-anonymous-bidding-v2.sql', 'utf8');
    const raised = [...sql.matchAll(/raise exception '([^']+)'/g)].map((m) => m[1]);
    expect(raised.length).toBeGreaterThan(4);
    for (const m of raised) expect(bidError(m), m).not.toBeNull();
    expect(bidError('connection refused')).toBeNull();
  });

  it('al dueño le explica por qué no se creó', () => {
    expect(createError('variant already has an active auction')).toContain('ya tiene una subasta');
    expect(createError(undefined)).toContain('Probá de nuevo');
    expect(phoneText('5492644802994')).toBe('+54 9 2644802994');
    expect(phoneText(null)).toBe('');
  });
});

describe('panel', () => {
  it('separa lo que espera algo del dueño', () => {
    const row = (status: 'active' | 'ended' | 'paid', ms: number, bid_count: number) => adminPhase({ status, end_at: at(ms), bid_count }, now);
    expect(row('active', HOUR, 0)).toBe('live');
    expect(row('active', -HOUR, 2)).toBe('close');
    expect(row('active', -HOUR, 0)).toBe('nobids');
    expect(row('ended', -HOUR, 2)).toBe('won');
    expect(row('paid', -HOUR, 2)).toBe('paid');
  });

  it('no deja publicar sin producto, sin precio o con horas raras', () => {
    expect(Object.keys(auctionFormErrors(emptyAuctionForm()))).toEqual(['variantId', 'price']);
    const good = { ...emptyAuctionForm(), variantId: 'v', price: '80000' };
    expect(auctionFormErrors(good)).toEqual({});
    for (const hours of ['', '0', '1.5', '721']) expect(auctionFormErrors({ ...good, hours }).hours).toBeTruthy();
    expect(auctionFormErrors({ ...good, increment: '' }).increment).toBeTruthy();
  });
});

describe('los datos de quien puja', () => {
  it('la base no los deja leer ni tocar desde afuera', () => {
    const sql = readFileSync('supabase/migration-subastas-permisos.sql', 'utf8');
    expect(sql).toMatch(/revoke all on table public\.bids from public, anon, authenticated/);
    expect(sql).toMatch(/revoke all on table public\.auctions from public, anon, authenticated/);
    for (const f of ['migration-bids-grants.sql', 'migration-anonymous-bidding-v2.sql']) expect(readFileSync(`supabase/${f}`, 'utf8')).not.toMatch(/grant [^;]*to anon/i);
  });
});

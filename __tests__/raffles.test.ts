import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import {
  allNumbers, DEFAULT_RULES, digitsOf, emptyRaffleForm, firstNumberFor, formatDraw, formatLeft, formatNumbers, fromLocalInput, joinNumbers, isExpired, isOnSale, lastNumber, numberPages, numbersToCover, padNumber, pageOf,
  parsePesos, parseRafflesVisible, pickRandom, raffleError, RAFFLE_ERRORS, raffleFormErrors, rulesList, suggestTitle, toLocalInput,
} from '@/lib/raffles/shared';

const shape = (totalNumbers: number) => ({ totalNumbers, firstNumber: firstNumberFor(totalNumbers) });

describe('la sección nace apagada', () => {
  it('solo se prende con un true guardado', () => {
    for (const v of [undefined, null, {}, true, 'true', { visible: 'true' }, { visible: 1 }, { visible: false }]) expect(parseRafflesVisible(v)).toBe(false);
    expect(parseRafflesVisible({ visible: true })).toBe(true);
  });
});

describe('numeración', () => {
  it('100 y 1000 van desde cero, como la quiniela; el resto desde uno', () => {
    expect([shape(100), shape(1000), shape(50), shape(200)].map((s) => [padNumber(s.firstNumber, digitsOf(s)), padNumber(lastNumber(s), digitsOf(s))])).toEqual([['00', '99'], ['000', '999'], ['01', '50'], ['001', '200']]);
    expect(allNumbers(shape(50))).toHaveLength(50);
    expect(formatNumbers([7, 23], 3)).toBe('007, 023');
    expect([[7], [7, 21], [7, 21, 40]].map((n) => joinNumbers(n, 2))).toEqual(['07', '07 y 21', '07, 21 y 40']);
    expect(joinNumbers([7, 21], 2, true)).toBe('el 07 y el 21');
  });
  it('las páginas cubren todos los números una sola vez', () => {
    for (const total of [2, 50, 100, 101, 105, 150, 200, 500, 999, 1000]) {
      const s = shape(total);
      const seen = numberPages(s).flatMap((p) => Array.from({ length: p.to - p.from + 1 }, (_, i) => p.from + i));
      expect(seen).toEqual(allNumbers(s));
      for (const n of [s.firstNumber, lastNumber(s)]) {
        const page = numberPages(s)[pageOf(s, n)];
        expect(n >= page.from && n <= page.to).toBe(true);
      }
    }
    expect(numberPages(shape(105))).toHaveLength(1);
    expect(numberPages(shape(1000))).toHaveLength(10);
  });
  it('el azar siempre cae en uno libre', () => {
    expect(pickRandom([])).toBeNull();
    expect(pickRandom([4, 9], () => 0)).toBe(4);
    expect(pickRandom([4, 9], () => 0.9999)).toBe(9);
    expect(pickRandom([4, 9], () => 1)).toBe(9);
  });
});

describe('fechas y plazos', () => {
  it('van en hora argentina', () => {
    const iso = fromLocalInput('2027-01-15T21:00')!;
    expect(iso).toBe('2027-01-16T00:00:00.000Z');
    expect(toLocalInput(iso)).toBe('2027-01-15T21:00');
    expect(formatDraw(iso)).toBe('viernes 15 de enero a las 21:00');
    expect(fromLocalInput('mañana')).toBeNull();
    expect(toLocalInput(null)).toBe('');
  });
  it('una reserva vence sola, un pago no', () => {
    const now = 1_000_000;
    const past = new Date(now - 1).toISOString();
    expect(isExpired({ status: 'pending', expiresAt: past }, now)).toBe(true);
    expect(isExpired({ status: 'review', expiresAt: null }, now)).toBe(false);
    expect(isExpired({ status: 'paid', expiresAt: past }, now)).toBe(false);
    expect([formatLeft(6_120_000), formatLeft(485_000), formatLeft(-5)]).toEqual(['1 h 42 min', '8 min 05 s', '0 min 00 s']);
  });
  it('no se vende un borrador, ni pasada la fecha, ni sin números', () => {
    const r = { status: 'active' as const, drawsAt: null, totalNumbers: 2, taken: [1] };
    expect(isOnSale(r)).toBe(true);
    expect(isOnSale({ ...r, status: 'draft' })).toBe(false);
    expect(isOnSale({ ...r, taken: [1, 2] })).toBe(false);
    expect(isOnSale({ ...r, drawsAt: new Date(5).toISOString() }, 10)).toBe(false);
  });
});

describe('panel', () => {
  const ok = { ...emptyRaffleForm(), title: 'Cuatro pares', price: '$ 5.000', prizes: [{ id: '', productId: null, title: 'Dunk', productSlug: null, image: null, sizes: [] }] };
  it('pide lo que falta y nada más', () => {
    expect(raffleFormErrors(ok)).toEqual({});
    expect(Object.keys(raffleFormErrors(emptyRaffleForm())).sort()).toEqual(['price', 'prizes', 'title']);
    expect(raffleFormErrors({ ...ok, total: '1' }).total).toBeTruthy();
    expect(raffleFormErrors({ ...ok, total: '1001' }).total).toBeTruthy();
    expect(raffleFormErrors({ ...ok, drawsAt: '2020-01-01T10:00' }).drawsAt).toBeTruthy();
  });
  it('entiende el precio escrito de cualquier forma', () => {
    expect(['5000', '5.000', '$ 5.000', '5.000,50'].map(parsePesos)).toEqual([5000, 5000, 5000, 5000]);
    expect(parsePesos('')).toBeNaN();
  });
  it('propone nombre y cuenta cuántos números cubren el premio', () => {
    expect(suggestTitle([])).toBe('');
    expect(suggestTitle([{ title: 'Dunk Panda' }])).toBe('Rifa Dunk Panda');
    expect(suggestTitle([{ title: 'a' }, { title: 'b' }])).toBe('Rifa: 2 premios, elegís el tuyo');
    expect(numbersToCover(301_000, 5000)).toBe(61);
    expect(numbersToCover(0, 5000)).toBeNull();
  });
  it('las bases salen una por renglón', () => {
    expect(rulesList('- Una\n\n• Dos')).toEqual(['Una', 'Dos']);
    expect(rulesList(null)).toEqual(DEFAULT_RULES.split('\n'));
    expect(DEFAULT_RULES).toContain('2 horas');
  });
});

describe('base de datos', () => {
  const sql = readFileSync('supabase/migration-rifas.sql', 'utf8');
  it('todo lo que la base puede contestar tiene su texto', () => {
    const codes = Array.from(sql.matchAll(/raise exception '([A-Z_]+)'/g), (m) => m[1]);
    expect(codes.length).toBeGreaterThan(20);
    for (const c of codes) expect(RAFFLE_ERRORS[c], c).toBeTruthy();
    expect(raffleError('NUMEROS_OCUPADOS')?.code).toBe('NUMEROS_OCUPADOS');
    expect(raffleError('otra cosa')).toBeNull();
  });
  it('ninguna función queda abierta para el navegador', () => {
    const names = Array.from(sql.matchAll(/create or replace function public\.(\w+)/g), (m) => m[1]);
    const closed = sql.slice(sql.indexOf('p.proname in ('));
    for (const n of names) expect(closed, n).toContain(`'${n}'`);
  });
});

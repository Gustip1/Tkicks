import { describe, it, expect } from 'vitest';
import { summarizeVitals, rateVital, formatVital, VITALS_MIN_SAMPLES } from '@/lib/analytics/vitals';

const rows = (values: Record<string, unknown>[]) => values.map((event_data) => ({ event_data }));

describe('fluidez (web vitals)', () => {
  it('califica con los límites de Google', () => {
    expect(rateVital('lcp', 2500)).toBe('good');
    expect(rateVital('lcp', 2501)).toBe('fair');
    expect(rateVital('lcp', 4001)).toBe('poor');
    expect(rateVital('inp', 200)).toBe('good');
    expect(rateVital('inp', 501)).toBe('poor');
    expect(rateVital('cls', 0.1)).toBe('good');
    expect(rateVital('cls', 0.3)).toBe('poor');
  });

  it('no informa nada con pocas mediciones', () => {
    const few = rows(Array.from({ length: VITALS_MIN_SAMPLES - 1 }, () => ({ lcp: 1000 })));
    const lcp = summarizeVitals(few).find((v) => v.key === 'lcp')!;
    expect(lcp.samples).toBe(VITALS_MIN_SAMPLES - 1);
    expect(lcp.p75).toBeNull();
    expect(lcp.rating).toBeNull();
  });

  it('informa el valor que cumplen 3 de cada 4 visitas, no el promedio', () => {
    // 100 visitas: 1 s, 2 s, ... 100 s en centésimas → el percentil 75 es la número 75
    const data = rows(Array.from({ length: 100 }, (_, i) => ({ lcp: (i + 1) * 100 })));
    const lcp = summarizeVitals(data).find((v) => v.key === 'lcp')!;
    expect(lcp.p75).toBe(7500);
    expect(lcp.rating).toBe('poor');
    expect(lcp.goodShare).toBe(25);
  });

  it('descarta valores que no son mediciones', () => {
    const data = rows([
      ...Array.from({ length: 20 }, () => ({ inp: 150 })),
      { inp: 'rápido' }, { inp: -5 }, { inp: Infinity }, { inp: 9_000_000 }, {},
    ]);
    const inp = summarizeVitals(data).find((v) => v.key === 'inp')!;
    expect(inp.samples).toBe(20);
    expect(inp.p75).toBe(150);
    expect(inp.rating).toBe('good');
  });

  it('separa celular de computadora', () => {
    const data = rows([
      ...Array.from({ length: 20 }, () => ({ lcp: 3000, device: 'mobile' })),
      ...Array.from({ length: 20 }, () => ({ lcp: 900, device: 'desktop' })),
    ]);
    expect(summarizeVitals(data, 'mobile')[0].p75).toBe(3000);
    expect(summarizeVitals(data, 'desktop')[0].p75).toBe(900);
    expect(summarizeVitals(data)[0].samples).toBe(40);
  });

  it('tolera filas sin datos', () => {
    expect(summarizeVitals([{ event_data: null }])[0].samples).toBe(0);
  });

  it('escribe las medidas como se leen en Argentina', () => {
    expect(formatVital('lcp', 2440)).toBe('2,4 s');
    expect(formatVital('inp', 180.4)).toBe('180 ms');
    expect(formatVital('cls', 0.05)).toBe('0,05');
  });
});

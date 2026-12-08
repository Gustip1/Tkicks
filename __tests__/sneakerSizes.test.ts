import { describe, it, expect } from 'vitest';
import { NIKE_MEN, NIKE_WOMEN, NIKE_KIDS, readSneakerSize, sizeLineFor, sizeSummary, tableWindow } from '@/lib/sneakerSizes';
import { fitOptions, fitText, parseSizeFit, parseSizeGuide, sizeGuideValue } from '@/lib/sizeGuide';

describe('tabla de talles de Nike', () => {
  it('tiene todas las filas de las tablas oficiales, sin huecos', () => {
    expect(NIKE_MEN).toHaveLength(38);
    expect(NIKE_WOMEN).toHaveLength(39);
    expect(NIKE_KIDS).toHaveLength(30);
    for (const r of [...NIKE_MEN, ...NIKE_WOMEN, ...NIKE_KIDS]) {
      expect(Number.isFinite(r.eu) && Number.isFinite(r.uk) && Number.isFinite(r.cm) && Number.isFinite(r.arg)).toBe(true);
    }
  });

  it('da la equivalencia de los talles de hombre que hay en stock', () => {
    // US → [ARG, EU, CM de la etiqueta, largo del pie]
    const expected: Record<string, [number, number, number, number]> = {
      '8': [40, 41, 26, 25.4],
      '9': [41.5, 42.5, 27, 26.2],
      '9.5': [42, 43, 27.5, 26.7],
      '10': [43, 44, 28, 27.1],
      '10.5': [43.5, 44.5, 28.5, 27.5],
      '11': [44, 45, 29, 27.9],
    };
    for (const [us, [arg, eu, cm, foot]] of Object.entries(expected)) {
      const s = readSneakerSize(us)!;
      expect([s.arg, s.eu, s.cm, s.footCm]).toEqual([arg, eu, cm, foot]);
    }
  });

  it('el talle argentino es el que publican las tiendas Nike del país', () => {
    // Visto en el catálogo de Grid: hombre, mujer y niños
    expect(readSneakerSize('7')!.arg).toBe(39);
    expect(readSneakerSize('8.5')!.arg).toBe(41);
    expect(readSneakerSize('12')!.arg).toBe(45);
    expect(readSneakerSize('4.5')!.arg).toBe(36);
    expect(readSneakerSize('8W')!.arg).toBe(38);
    expect(readSneakerSize('10W')!.arg).toBe(41);
    expect(readSneakerSize('5Y')!.arg).toBe(36.5);
    expect(readSneakerSize('7Y')!.arg).toBe(39);
    expect(readSneakerSize('13C')!.arg).toBe(30);
  });

  it('lee el talle como lo carga el dueño', () => {
    expect(readSneakerSize(' 9 ')!.us).toBe('9');
    expect(readSneakerSize('9,5')!.us).toBe('9.5');
    expect(readSneakerSize('10.0')!.us).toBe('10');
    expect(readSneakerSize('US 9')!.us).toBe('9');
    expect(readSneakerSize('9 US')!.us).toBe('9');
    expect(readSneakerSize('9 FIT 8 8.5')!.us).toBe('9');
    expect(readSneakerSize('8.5w')!.line).toBe('women');
    expect(readSneakerSize('5y')!.us).toBe('5Y');
    expect(readSneakerSize('10C')!.us).toBe('10C');
  });

  it('no adivina lo que no es un talle US', () => {
    expect(readSneakerSize('42')).toBeNull();
    expect(readSneakerSize('M')).toBeNull();
    expect(readSneakerSize('Único')).toBeNull();
    expect(readSneakerSize('')).toBeNull();
    expect(readSneakerSize(null)).toBeNull();
    expect(readSneakerSize('9.25')).toBeNull();
    expect(readSneakerSize('3')).toBeNull();
  });

  it('elige la tabla por el nombre del producto', () => {
    expect(sizeLineFor('Jordan 1 High "Lost and Found"')).toBe('men');
    expect(sizeLineFor('Jordan 4 "Seafoam" (W)')).toBe('women');
    expect(sizeLineFor('Nike Dunk Low WMNS "Rose Whisper"')).toBe('women');
    expect(sizeLineFor('Jordan 1 Low "Panda" (GS)')).toBe('kids');
    expect(readSneakerSize('8', sizeLineFor('Dunk (W)'))!.arg).toBe(38);
    expect(readSneakerSize('5', 'kids')!.us).toBe('5Y');
  });

  it('resume el talle y arma la tabla alrededor de los talles del producto', () => {
    expect(sizeSummary(readSneakerSize('9')!)).toBe('ARG 41,5 · 27 cm');
    const rows = tableWindow([readSneakerSize('9')!, readSneakerSize('10.5')!], 'men');
    expect(rows.map((r) => r.us)).toEqual(['8', '8.5', '9', '9.5', '10', '10.5', '11', '11.5']);
    expect(tableWindow([], 'men')).toEqual([]);
  });
});

describe('recomendación de calce', () => {
  it('se guarda junto a las medidas sin pisarlas', () => {
    const guide = parseSizeGuide({ rows: [{ size: 'L', largo: 70, ancho: 52 }] });
    const value = sizeGuideValue(guide, { advice: 'one_down', note: '  Corte   oversize ' });
    expect(value).toEqual({ rows: guide!.rows, fit: { advice: 'one_down', note: 'Corte oversize' } });
    expect(parseSizeGuide(value)).toEqual(guide);
    expect(parseSizeFit(value)).toEqual({ advice: 'one_down', note: 'Corte oversize' });
  });

  it('sin medidas ni recomendación no guarda nada', () => {
    expect(sizeGuideValue(null, null)).toBeNull();
    expect(sizeGuideValue(null, { advice: null, note: '   ' })).toBeNull();
    expect(sizeGuideValue(null, { advice: 'half_up', note: '' })).toEqual({ fit: { advice: 'half_up', note: '' } });
  });

  it('descarta lo que no es una opción válida', () => {
    expect(parseSizeFit({ fit: { advice: 'gigante', note: '' } })).toBeNull();
    expect(parseSizeFit({ fit: { advice: 'gigante', note: 'Horma angosta' } })).toEqual({ advice: null, note: 'Horma angosta' });
    expect(parseSizeFit({ rows: [] })).toBeNull();
    expect(parseSizeFit(null)).toBeNull();
    expect(parseSizeFit({ fit: { advice: 'normal', note: 'x'.repeat(500) } })!.note).toHaveLength(140);
  });

  it('en zapatillas habla de puntos; en ropa, de talles enteros', () => {
    expect(fitOptions(true).map((o) => o.value)).toEqual(['normal', 'half_up', 'one_up', 'half_down', 'one_down']);
    expect(fitOptions(false).map((o) => o.value)).toEqual(['normal', 'one_up', 'one_down']);
    expect(fitText({ advice: 'half_up', note: '' }, true)).toEqual({ title: 'Calza chico', body: 'Pedí medio punto más que tu talle de siempre.' });
    expect(fitText({ advice: 'one_down', note: 'Corte oversize' }, false)).toEqual({ title: 'Calza grande', body: 'Pedí un talle menos que tu talle habitual. Corte oversize.' });
    expect(fitText({ advice: 'half_down', note: '' }, false)!.body).toBe('Pedí un talle menos que tu talle habitual.');
    expect(fitText({ advice: null, note: 'El 9 calza como un 8,5.' }, true)).toEqual({ title: 'Sobre el calce', body: 'El 9 calza como un 8,5.' });
    expect(fitText(null, true)).toBeNull();
  });
});

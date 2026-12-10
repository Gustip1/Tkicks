import { describe, it, expect } from 'vitest';
import { amount, columnLetter, emptySaleEditForm, previewSheet, filterByMonth, formatDay, monthLabel, saleEditErrors, saleEditFormOf, saleEditPayload, saleErrors, saleKind, saleMonths, saleProfit, salesFileName, salesSheet, summarizeSales, todayAR, usd, type Sale, type SaleEditForm, type SaleForm } from '@/lib/sales';

const sale = (over: Partial<Sale>): Sale => ({
  id: 'x', product_id: 'p', product_title: 'Jordan 4 "Flight Club"', size: '10', sold_on: '2026-12-09', channel: 'presencial',
  cost_usd: 200, price_usd: 325, profit_usd: 125, note: null, stock_discounted: true, created_at: '2026-12-09T15:00:00Z', ...over,
});
const form = (over: Partial<SaleForm>): SaleForm => ({ size: '10', soldOn: '2026-12-09', channel: 'online', cost: '200', price: '325', note: '', discountStock: true, ...over });
const opts = { sizes: ['9', '10'], today: '2026-12-09' };

describe('marcar como vendido', () => {
  it('con todo cargado se puede guardar', () => {
    expect(saleErrors(form({}), opts)).toEqual({});
    expect(saleErrors(form({ cost: '199,90', price: '325.5' }), opts)).toEqual({});
  });

  it('todos los datos son obligatorios', () => {
    const e = saleErrors(form({ size: '', soldOn: '', channel: '', cost: '', price: '' }), opts);
    expect(Object.keys(e).sort()).toEqual(['channel', 'cost', 'price', 'size', 'soldOn']);
    expect(e.channel).toBe('Marcá si la venta fue online o presencial.');
  });

  it('rechaza importes que no son importes y fechas imposibles', () => {
    expect(saleErrors(form({ cost: '0' }), opts).cost).toBeDefined();
    expect(saleErrors(form({ cost: '-5' }), opts).cost).toBeDefined();
    expect(saleErrors(form({ price: 'trescientos' }), opts).price).toBeDefined();
    expect(saleErrors(form({ price: '10.999' }), opts).price).toBeDefined();
    expect(saleErrors(form({ soldOn: '2026-12-10' }), opts).soldOn).toBe('La fecha de la venta no puede ser posterior a hoy.');
    expect(saleErrors(form({ soldOn: '2026-13-40' }), opts).soldOn).toBeDefined();
    expect(saleErrors(form({ size: '11' }), opts).size).toBeDefined();
  });

  it('un producto sin talles no pide talle', () => {
    expect(saleErrors(form({ size: '' }), { sizes: [], today: '2026-12-09' })).toEqual({});
  });

  it('calcula la ganancia y el margen sobre el precio de venta', () => {
    expect(saleProfit('200', '325')).toEqual({ profit: 125, margin: 125 / 325 });
    expect(saleProfit('300', '250')!.profit).toBe(-50);
    expect(saleProfit('', '325')).toBeNull();
    expect(amount('1.234,5')).toBeNull();
    expect(amount(' 199,90 ')).toBe(199.9);
  });

  it('el día es el de la Argentina, no el del servidor', () => {
    // 02:30 UTC del 10 todavía es 9 de diciembre en la Argentina
    expect(todayAR(new Date('2026-12-10T02:30:00Z'))).toBe('2026-12-09');
    expect(todayAR(new Date('2026-12-10T03:30:00Z'))).toBe('2026-12-10');
  });
});

describe('planilla de ventas', () => {
  const rows = [
    sale({ id: 'a', sold_on: '2026-12-09', channel: 'presencial', cost_usd: 200, price_usd: 325 }),
    sale({ id: 'b', sold_on: '2026-12-02', channel: 'online', cost_usd: 150, price_usd: 220, size: null, note: 'Seña por transferencia', kind: 'encargo', product_id: null }),
    sale({ id: 'c', sold_on: '2026-11-20', channel: 'online', cost_usd: 100.5, price_usd: 90 }),
  ];

  it('resume ventas, costo, ganancia y canal', () => {
    expect(summarizeSales(rows)).toEqual({ count: 3, revenue: 635, cost: 450.5, profit: 184.5, margin: 184.5 / 635, online: 2, presencial: 1, encargo: 1 });
    expect(summarizeSales([])).toEqual({ count: 0, revenue: 0, cost: 0, profit: 0, margin: 0, online: 0, presencial: 0, encargo: 0 });
  });

  it('filtra por mes', () => {
    expect(saleMonths(rows)).toEqual(['2026-12', '2026-11']);
    expect(filterByMonth(rows, '2026-12').map((r) => r.id)).toEqual(['a', 'b']);
    expect(filterByMonth(rows, 'all')).toHaveLength(3);
    expect(monthLabel('2026-12')).toBe('Diciembre 2026');
    expect(formatDay('2026-12-09')).toBe('09/12/2026');
    expect(usd(-50)).toBe('-US$ 50,00');
    expect(salesFileName('2026-12')).toBe('ventas-tkicks-2026-12.xlsx');
    expect(salesFileName('all')).toBe('ventas-tkicks-todas.xlsx');
  });

  it('arma la hoja con encabezado, una fila por venta en orden de fecha y los totales', () => {
    const sheet = salesSheet(rows);
    expect(sheet).toHaveLength(5);
    expect(sheet[0].map((c: any) => c.value)).toEqual(['Fecha de venta', 'Producto', 'Talle', 'Canal', 'Origen', 'Costo (USD)', 'Vendido a (USD)', 'Ganancia (USD)', 'Margen', 'Nota']);
    // la más vieja primero
    const first = sheet[1] as any[];
    expect(first[0].value.toISOString()).toBe('2026-11-20T00:00:00.000Z');
    expect(first[0].format).toBe('dd/mm/yyyy');
    expect(first[3]).toBe('Online');
    // una venta sin el dato (cargada antes de que existiera la columna) es de stock
    expect(first[4]).toBe('Stock');
    expect([first[5].value, first[6].value, first[7].value]).toEqual([100.5, 90, -10.5]);
    expect((sheet[2] as any[])[2]).toBe('');
    expect((sheet[2] as any[])[4]).toBe('Encargo');
    expect((sheet[2] as any[])[9]).toBe('Seña por transferencia');
    const total = sheet[4] as any[];
    expect([total[5].value, total[6].value, total[7].value]).toEqual([450.5, 635, 184.5]);
    expect(total[1].value).toBe('3 ventas');
    // todas las filas con las mismas columnas
    expect(new Set(sheet.map((r) => r.length))).toEqual(new Set([10]));
  });

  it('la vista previa muestra exactamente la hoja que se descarga', () => {
    const sheet = salesSheet(rows);
    const preview = previewSheet(sheet);
    expect(preview).toHaveLength(sheet.length);
    expect(preview[0].map((c) => c.text)).toEqual(['Fecha de venta', 'Producto', 'Talle', 'Canal', 'Origen', 'Costo (USD)', 'Vendido a (USD)', 'Ganancia (USD)', 'Margen', 'Nota']);
    expect(preview[0].every((c) => c.bold)).toBe(true);
    expect(preview[1].map((c) => c.text)).toEqual(['20/11/2026', 'Jordan 4 "Flight Club"', '10', 'Online', 'Stock', '100,50', '90,00', '-10,50', '-12%', '']);
    expect(preview[1].map((c) => c.align)).toEqual(['right', 'left', 'left', 'left', 'left', 'right', 'right', 'right', 'right', 'left']);
    expect(preview[4].map((c) => c.text)).toEqual(['Total', '3 ventas', '', '', '', '450,50', '635,00', '184,50', '29%', '']);
    expect(columnLetter(0) + columnLetter(9)).toBe('AJ');
  });
});

describe('venta por encargo y corrección de una venta', () => {
  const edit = (over: Partial<SaleEditForm>): SaleEditForm => ({ title: 'Nike SB Dunk Low "Panda"', size: '9.5', soldOn: '2026-12-09', channel: 'presencial', cost: '180', price: '260', note: '', ...over });

  it('con todo cargado se puede guardar, y el talle es opcional', () => {
    expect(saleEditErrors(edit({}), '2026-12-09')).toEqual({});
    expect(saleEditErrors(edit({ size: '' }), '2026-12-09')).toEqual({});
  });

  it('producto, fecha, canal, costo y precio son obligatorios', () => {
    const e = saleEditErrors(emptySaleEditForm('2026-12-09'), '2026-12-09');
    expect(Object.keys(e).sort()).toEqual(['channel', 'cost', 'price', 'title']);
    expect(e.title).toBe('Escribí qué producto se vendió.');
    expect(saleEditErrors(edit({ soldOn: '2026-12-10' }), '2026-12-09').soldOn).toBeDefined();
    expect(saleEditErrors(edit({ price: '0' }), '2026-12-09').price).toBeDefined();
  });

  it('arma las columnas a guardar con los textos limpios y los importes como número', () => {
    expect(saleEditPayload(edit({ title: '  Nike SB   Dunk Low  ', size: ' 9.5 ', cost: '180,50', note: '  seña 50%  ' }))).toEqual({
      product_title: 'Nike SB Dunk Low', size: '9.5', sold_on: '2026-12-09', channel: 'presencial', cost_usd: 180.5, price_usd: 260, note: 'seña 50%',
    });
    expect(saleEditPayload(edit({ size: '', note: '' }))).toMatchObject({ size: null, note: null });
  });

  it('una venta cargada vuelve al formulario tal cual, y corregida cambia la planilla', () => {
    const original = sale({ id: 'a', cost_usd: 200, price_usd: 325, note: 'Efectivo' });
    const f = saleEditFormOf(original);
    expect(f).toEqual({ title: 'Jordan 4 "Flight Club"', size: '10', soldOn: '2026-12-09', channel: 'presencial', cost: '200', price: '325', note: 'Efectivo' });
    expect(saleEditErrors(f, '2026-12-09')).toEqual({});
    const fixed = { ...original, ...saleEditPayload({ ...f, price: '300', soldOn: '2026-12-08' }) };
    const row = salesSheet([fixed])[1] as any[];
    expect(row[0].value.toISOString()).toBe('2026-12-08T00:00:00.000Z');
    expect([row[6].value, row[7].value]).toEqual([300, 100]);
  });

  it('el origen sale de la venta: encargo solo si quedó marcado así', () => {
    expect(saleKind(sale({ kind: 'encargo' }))).toBe('encargo');
    expect(saleKind(sale({ kind: 'stock' }))).toBe('stock');
    expect(saleKind(sale({ kind: null, product_id: null }))).toBe('stock');
    expect(saleKind(sale({}))).toBe('stock');
  });
});

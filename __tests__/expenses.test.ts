import { describe, it, expect } from 'vitest';
import {
  adviceFor, businessResult, emptyExpenseForm, expenseErrors, expenseFormOf, expensePayload, expensesSheet, expenseUsd, filterExpensesByMonth, pesos, resultSheet, summarizeExpenses,
  type Expense, type ExpenseForm,
} from '@/lib/expenses';
import { previewSheet } from '@/lib/sales';

const expense = (over: Partial<Expense>): Expense => ({
  id: 'e', spent_on: '2026-12-05', category: 'publicidad', description: 'Meta Ads', amount_usd: 100, amount_ars: null, dollar_rate: null, created_at: '2026-12-05T12:00:00Z', ...over,
});
const form = (over: Partial<ExpenseForm>): ExpenseForm => ({ spentOn: '2026-12-05', category: 'publicidad', description: 'Meta Ads diciembre', currency: 'usd', amount: '100', rate: '', ...over });
const TODAY = '2026-12-12';
const sales = (revenue: number, cost: number) => ({ revenue, cost, profit: Math.round((revenue - cost) * 100) / 100 });

describe('cargar un gasto', () => {
  it('con todo cargado se puede guardar, en dólares o en pesos', () => {
    expect(expenseErrors(form({}), TODAY)).toEqual({});
    expect(expenseErrors(form({ currency: 'ars', amount: '150.000', rate: '1500' }), TODAY)).toEqual({});
  });

  it('fecha, tipo, detalle e importe son obligatorios; en pesos también el dólar', () => {
    const e = expenseErrors({ ...emptyExpenseForm(TODAY), spentOn: '' }, TODAY);
    expect(Object.keys(e).sort()).toEqual(['amount', 'category', 'description', 'spentOn']);
    expect(expenseErrors(form({ currency: 'ars', amount: '150000', rate: '' }), TODAY).rate).toBe('Cargá a cuánto estaba el dólar.');
    expect(expenseErrors(form({ spentOn: '2026-12-13' }), TODAY).spentOn).toBeDefined();
    expect(expenseErrors(form({ amount: '-3' }), TODAY).amount).toBeDefined();
    expect(expenseErrors(form({ currency: 'ars', amount: '1', rate: '1500' }), TODAY).amount).toBe('Ese importe en pesos no llega a un centavo de dólar.');
  });

  it('lee los pesos como se escriben en la Argentina', () => {
    expect(pesos('150.000')).toBe(150000);
    expect(pesos('1.250.000,50')).toBe(1250000.5);
    expect(pesos('1452,5')).toBe(1452.5);
    expect(pesos('1452.5')).toBe(1452.5);
    expect(pesos('cien')).toBeNull();
    expect(pesos('0')).toBeNull();
  });

  it('convierte los pesos a dólares con la cotización cargada', () => {
    expect(expenseUsd({ currency: 'ars', amount: '150.000', rate: '1500' })).toBe(100);
    expect(expenseUsd({ currency: 'ars', amount: '100000', rate: '1452,5' })).toBe(68.85);
    expect(expenseUsd({ currency: 'usd', amount: '99,90', rate: '' })).toBe(99.9);
    expect(expenseUsd({ currency: 'ars', amount: '100000', rate: '' })).toBeNull();
  });

  it('arma las columnas a guardar y guarda los pesos solo si se pagó en pesos', () => {
    expect(expensePayload(form({ description: '  Meta   Ads  ' }))).toEqual({ spent_on: '2026-12-05', category: 'publicidad', description: 'Meta Ads', amount_usd: 100, amount_ars: null, dollar_rate: null });
    expect(expensePayload(form({ category: 'impuestos', description: 'Monotributo', currency: 'ars', amount: '150.000', rate: '1500' }))).toEqual({
      spent_on: '2026-12-05', category: 'impuestos', description: 'Monotributo', amount_usd: 100, amount_ars: 150000, dollar_rate: 1500,
    });
  });

  it('un gasto cargado vuelve al formulario en la moneda en que se pagó', () => {
    expect(expenseFormOf(expense({ amount_usd: 100, amount_ars: 150000, dollar_rate: 1500 }))).toMatchObject({ currency: 'ars', amount: '150000', rate: '1500' });
    expect(expenseFormOf(expense({ amount_usd: 80.5 }))).toMatchObject({ currency: 'usd', amount: '80.5', rate: '' });
    expect(expenseErrors(expenseFormOf(expense({})), TODAY)).toEqual({});
  });
});

describe('resumen de gastos y resultado del período', () => {
  const rows = [
    expense({ id: 'a', category: 'publicidad', amount_usd: 60 }),
    expense({ id: 'b', category: 'publicidad', amount_usd: 40, spent_on: '2026-12-10' }),
    expense({ id: 'c', category: 'impuestos', amount_usd: 50, description: 'Monotributo', amount_ars: 75000, dollar_rate: 1500 }),
    expense({ id: 'd', category: 'otros', amount_usd: 10, spent_on: '2026-11-28', description: 'Bolsas' }),
  ];

  it('suma por tipo y filtra por mes', () => {
    const s = summarizeExpenses(rows);
    expect(s.total).toBe(160);
    expect(s.byCategory.map((c) => [c.category, c.total])).toEqual([['publicidad', 100], ['impuestos', 50], ['otros', 10]]);
    expect(s.byCategory[0].share).toBeCloseTo(0.625);
    expect(filterExpensesByMonth(rows, '2026-12').map((r) => r.id)).toEqual(['a', 'b', 'c']);
    expect(summarizeExpenses([])).toEqual({ count: 0, total: 0, byCategory: [] });
  });

  it('calcula lo que queda y cuánto pesa la publicidad sobre lo vendido y sobre la ganancia', () => {
    // Vendido 1000, costó 700 → ganancia 300 (margen 30%)
    const r = businessResult(sales(1000, 700), summarizeExpenses(rows));
    expect(r).toMatchObject({ revenue: 1000, productCost: 700, gross: 300, expenses: 160, net: 140, ads: 100, taxes: 50 });
    expect(r.grossMargin).toBeCloseTo(0.3);
    expect(r.netMargin).toBeCloseTo(0.14);
    expect(r.adsOfRevenue).toBeCloseTo(0.1);
    expect(r.adsOfGross).toBeCloseTo(1 / 3);
    expect(r.salesPerAdDollar).toBeCloseTo(10);
    // con 30% de margen hacen falta US$ 3,33 de venta por dólar de publicidad
    expect(r.breakEvenSalesPerAdDollar).toBeCloseTo(3.333, 2);
    expect(r.taxesOfRevenue).toBeCloseTo(0.05);
    expect(r.expensesOfGross).toBeCloseTo(160 / 300);
  });

  it('sin ventas o sin ganancia no inventa porcentajes', () => {
    const r = businessResult(sales(0, 0), summarizeExpenses(rows));
    expect([r.adsOfRevenue, r.adsOfGross, r.netMargin, r.breakEvenSalesPerAdDollar, r.taxesOfRevenue]).toEqual([null, null, null, null, null]);
    expect(r.net).toBe(-160);
    expect(businessResult(sales(1000, 700), summarizeExpenses([])).salesPerAdDollar).toBeNull();
  });
});

describe('recomendación sobre la publicidad', () => {
  const ads = (usd: number, extra: Expense[] = []) => summarizeExpenses([expense({ amount_usd: usd }), ...extra]);
  const level = (revenue: number, cost: number, adUsd: number) => adviceFor(businessResult(sales(revenue, cost), ads(adUsd))).level;

  it('clasifica según cuánto de la ganancia se lleva', () => {
    // ganancia 300
    expect(level(1000, 700, 60)).toBe('holgado'); // 20%
    expect(level(1000, 700, 75)).toBe('cuidar'); // 25%
    expect(level(1000, 700, 149)).toBe('cuidar');
    expect(level(1000, 700, 150)).toBe('alto'); // 50%
    expect(level(1000, 700, 300)).toBe('perdida'); // 100%
    expect(level(1000, 700, 450)).toBe('perdida');
  });

  it('dice con los números del período qué pasó y cuánto hace falta para no perder', () => {
    const a = adviceFor(businessResult(sales(1000, 700), ads(100)));
    expect(a.title).toBe('La publicidad está en un nivel para cuidar');
    expect(a.steps[0]).toBe('La publicidad se llevó el 33% de la ganancia de tus ventas (US$ 100,00 de US$ 300,00).');
    expect(a.steps[1]).toBe('Por cada dólar en publicidad vendiste US$ 10,00; con tu margen de 30% necesitás más de US$ 3,33 para no perder.');
  });

  it('avisa cuando entre todos los gastos el período cierra en pérdida', () => {
    const a = adviceFor(businessResult(sales(1000, 700), ads(60, [expense({ id: 'x', category: 'impuestos', amount_usd: 300 })])));
    expect(a.level).toBe('holgado');
    expect(a.steps.some((s) => s.includes('el período cierra US$ 60,00 abajo'))).toBe(true);
  });

  it('avisa cuando los gastos se llevan casi toda la ganancia aunque no haya pérdida', () => {
    const a = adviceFor(businessResult(sales(1000, 700), ads(60, [expense({ id: 'x', category: 'impuestos', amount_usd: 180 })])));
    expect(a.steps).toContain('Entre todos los gastos se va el 80% de la ganancia de las ventas: de US$ 300,00 te quedan US$ 60,00.');
    const calm = adviceFor(businessResult(sales(1000, 700), ads(60)));
    expect(calm.steps.some((s) => s.startsWith('Entre todos los gastos'))).toBe(false);
  });

  it('casos sin datos: ni ventas ni gastos, gastos sin ventas, ventas sin publicidad, ventas sin ganancia', () => {
    expect(adviceFor(businessResult(sales(0, 0), summarizeExpenses([]))).level).toBe('sin-datos');
    const noSales = adviceFor(businessResult(sales(0, 0), ads(100)));
    expect(noSales.level).toBe('sin-ventas');
    expect(noSales.steps).toHaveLength(2);
    const noAds = adviceFor(businessResult(sales(1000, 700), summarizeExpenses([expense({ category: 'impuestos', amount_usd: 20 })])));
    expect(noAds.level).toBe('sin-publicidad');
    expect(noAds.steps.join(' ')).toContain('más de US$ 3,33');
    expect(adviceFor(businessResult(sales(700, 800), ads(50))).level).toBe('perdida');
  });
});

describe('hojas del Excel', () => {
  const rows = [
    expense({ id: 'b', category: 'impuestos', description: 'Monotributo', amount_usd: 50, amount_ars: 75000, dollar_rate: 1500, spent_on: '2026-12-10' }),
    expense({ id: 'a', category: 'publicidad', amount_usd: 100 }),
  ];

  it('gastos: una fila por gasto en orden de fecha y el total', () => {
    const p = previewSheet(expensesSheet(rows) as any);
    expect(p.map((r) => r.map((c) => c.text))).toEqual([
      ['Fecha', 'Tipo', 'Detalle', 'Importe (USD)', 'Pagado en pesos', 'Dólar'],
      ['05/12/2026', 'Publicidad', 'Meta Ads', '100,00', '', ''],
      ['10/12/2026', 'Impuestos', 'Monotributo', '50,00', '75.000,00', '1.500,00'],
      ['Total', '2 gastos', '', '150,00', '', ''],
    ]);
  });

  it('resultado: de lo vendido a la ganancia final, con cada gasto', () => {
    const s = summarizeExpenses(rows);
    const p = previewSheet(resultSheet(businessResult(sales(1000, 700), s), s) as any);
    expect(p.map((r) => r.map((c) => c.text))).toEqual([
      ['Concepto', 'Importe (USD)', '% de lo vendido'],
      ['Vendido', '1.000,00', '100%'],
      ['Costo de los productos', '700,00', '70%'],
      ['Ganancia de las ventas', '300,00', '30%'],
      ['Gasto: Publicidad', '100,00', '10%'],
      ['Gasto: Impuestos', '50,00', '5%'],
      ['Total de gastos', '150,00', '15%'],
      ['Ganancia final', '150,00', '15%'],
    ]);
  });
});

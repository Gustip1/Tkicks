/**
 * Gastos del negocio (publicidad, impuestos, comisiones…) y el resultado del
 * período: lo que queda de la ganancia de las ventas después de pagarlos.
 * Tabla privada `expenses` (supabase/migration-gastos.sql), se carga en
 * /admin/ventas → Gastos.
 *
 * Todo se guarda en dólares, como las ventas. Un gasto pagado en pesos se
 * convierte con el dólar oficial del día en que se carga y guarda también los
 * pesos y la cotización, para poder revisarlo.
 */

import { amount, type SalesSummary } from './sales';

export const EXPENSE_CATEGORIES = ['publicidad', 'impuestos', 'comisiones', 'envios', 'herramientas', 'fijos', 'otros'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  publicidad: 'Publicidad',
  impuestos: 'Impuestos',
  comisiones: 'Comisiones',
  envios: 'Envíos y packaging',
  herramientas: 'Web y herramientas',
  fijos: 'Alquiler y servicios',
  otros: 'Otros',
};

/** Ejemplo de qué va en cada categoría (ayuda del formulario) */
export const CATEGORY_HINTS: Record<ExpenseCategory, string> = {
  publicidad: 'Anuncios de Meta, TikTok o Google, influencers, sorteos',
  impuestos: 'Monotributo, Ingresos Brutos, IVA, aduana',
  comisiones: 'Lo que retiene la tarjeta, el banco o la plataforma de cobro',
  envios: 'Correo, cajas, bolsas, etiquetas',
  herramientas: 'Dominio, hosting, apps, suscripciones',
  fijos: 'Alquiler del showroom, luz, internet',
  otros: 'Lo que no entra en las demás',
};

export const isExpenseCategory = (c: unknown): c is ExpenseCategory => EXPENSE_CATEGORIES.includes(c as ExpenseCategory);

export interface Expense {
  id: string;
  /** Día del gasto, "2026-12-09" */
  spent_on: string;
  category: ExpenseCategory;
  description: string;
  amount_usd: number;
  /** Si se pagó en pesos: cuántos y a qué dólar se convirtió */
  amount_ars: number | null;
  dollar_rate: number | null;
  created_at: string;
}

export type ExpenseCurrency = 'usd' | 'ars';

/** Lo que se escribe en el formulario, como texto */
export interface ExpenseForm {
  spentOn: string;
  category: ExpenseCategory | '';
  description: string;
  currency: ExpenseCurrency;
  amount: string;
  /** Pesos por dólar; solo cuenta si el gasto es en pesos */
  rate: string;
}

export type ExpenseField = 'spentOn' | 'category' | 'description' | 'amount' | 'rate';

export const emptyExpenseForm = (today: string, rate: number | null = null): ExpenseForm => ({
  spentOn: today,
  category: '',
  description: '',
  currency: 'usd',
  amount: '',
  rate: rate ? String(rate) : '',
});

export function expenseFormOf(e: Expense): ExpenseForm {
  const ars = e.amount_ars != null && e.dollar_rate != null && Number(e.amount_ars) > 0 && Number(e.dollar_rate) > 0;
  return {
    spentOn: e.spent_on,
    category: isExpenseCategory(e.category) ? e.category : '',
    description: e.description ?? '',
    currency: ars ? 'ars' : 'usd',
    amount: String(Number(ars ? e.amount_ars : e.amount_usd)),
    rate: ars ? String(Number(e.dollar_rate)) : '',
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));

/** Importe en pesos: como `amount`, pero admite montos más grandes */
export function pesos(raw: string): number | null {
  const t = String(raw ?? '').trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n < 100_000_000_000 ? round2(n) : null;
}

/** El gasto en dólares según lo escrito; null si falta algo */
export function expenseUsd(form: Pick<ExpenseForm, 'currency' | 'amount' | 'rate'>): number | null {
  if (form.currency === 'usd') return amount(form.amount);
  const ars = pesos(form.amount);
  const rate = pesos(form.rate);
  if (ars === null || rate === null) return null;
  const usd = round2(ars / rate);
  return usd > 0 ? usd : null;
}

/** Qué falta o está mal, por campo. Vacío = se puede guardar. */
export function expenseErrors(form: ExpenseForm, today: string): Partial<Record<ExpenseField, string>> {
  const errors: Partial<Record<ExpenseField, string>> = {};
  if (!validDate(form.spentOn)) errors.spentOn = 'Elegí la fecha del gasto.';
  else if (form.spentOn > today) errors.spentOn = 'La fecha del gasto no puede ser posterior a hoy.';
  if (!isExpenseCategory(form.category)) errors.category = 'Elegí de qué tipo de gasto se trata.';
  if (form.description.trim().length < 2) errors.description = 'Escribí en qué se gastó.';
  if (!form.amount.trim()) errors.amount = 'Cargá cuánto gastaste.';
  else if ((form.currency === 'usd' ? amount(form.amount) : pesos(form.amount)) === null) errors.amount = 'El importe tiene que ser un número mayor a 0.';
  if (form.currency === 'ars') {
    if (!form.rate.trim()) errors.rate = 'Cargá a cuánto estaba el dólar.';
    else if (pesos(form.rate) === null) errors.rate = 'El dólar tiene que ser un número mayor a 0.';
    else if (!errors.amount && expenseUsd(form) === null) errors.amount = 'Ese importe en pesos no llega a un centavo de dólar.';
  }
  return errors;
}

/** Las columnas de `expenses` que salen del formulario (ya validado) */
export function expensePayload(form: ExpenseForm) {
  const ars = form.currency === 'ars';
  return {
    spent_on: form.spentOn,
    category: form.category as ExpenseCategory,
    description: form.description.trim().replace(/\s+/g, ' ').slice(0, 160),
    amount_usd: expenseUsd(form) as number,
    amount_ars: ars ? pesos(form.amount) : null,
    dollar_rate: ars ? pesos(form.rate) : null,
  };
}

export function filterExpensesByMonth(rows: Expense[], month: string): Expense[] {
  return month === 'all' ? rows : rows.filter((r) => r.spent_on.startsWith(month));
}

/** "2026-12" de cada gasto, sin repetir */
export const expenseMonths = (rows: Expense[]): string[] => [...new Set(rows.map((r) => r.spent_on.slice(0, 7)))];

export interface ExpensesSummary {
  count: number;
  total: number;
  /** Total por categoría, en el orden de EXPENSE_CATEGORIES, solo las que tienen gasto */
  byCategory: { category: ExpenseCategory; total: number; share: number }[];
}

export function summarizeExpenses(rows: Expense[]): ExpensesSummary {
  const total = round2(rows.reduce((s, r) => s + Number(r.amount_usd), 0));
  const byCategory = EXPENSE_CATEGORIES.map((category) => {
    const sum = round2(rows.filter((r) => r.category === category).reduce((s, r) => s + Number(r.amount_usd), 0));
    return { category, total: sum, share: total > 0 ? sum / total : 0 };
  }).filter((c) => c.total > 0);
  return { count: rows.length, total, byCategory };
}

// ── Resultado del período ────────────────────────────────────────────────────

export interface BusinessResult {
  /** Lo vendido y lo que costó esa mercadería (de la planilla de ventas) */
  revenue: number;
  productCost: number;
  /** Ganancia de las ventas, antes de gastos */
  gross: number;
  grossMargin: number;
  expenses: number;
  /** Lo que queda después de los gastos */
  net: number;
  /** Ganancia final sobre lo vendido; null sin ventas */
  netMargin: number | null;
  ads: number;
  /** Publicidad sobre lo vendido; null sin ventas */
  adsOfRevenue: number | null;
  /** Publicidad sobre la ganancia de las ventas; null si no hubo ganancia */
  adsOfGross: number | null;
  /** Ventas por cada dólar de publicidad; null sin publicidad */
  salesPerAdDollar: number | null;
  /** Ventas que hacen falta por cada dólar de publicidad para no perder; null sin margen */
  breakEvenSalesPerAdDollar: number | null;
  taxes: number;
  taxesOfRevenue: number | null;
  /** Todos los gastos sobre la ganancia de las ventas; null si no hubo ganancia */
  expensesOfGross: number | null;
}

export function businessResult(sales: Pick<SalesSummary, 'revenue' | 'cost' | 'profit'>, expenses: ExpensesSummary): BusinessResult {
  const of = (cat: ExpenseCategory) => expenses.byCategory.find((c) => c.category === cat)?.total ?? 0;
  const revenue = sales.revenue;
  const gross = sales.profit;
  const ads = of('publicidad');
  const taxes = of('impuestos');
  const net = round2(gross - expenses.total);
  return {
    revenue,
    productCost: sales.cost,
    gross,
    grossMargin: revenue > 0 ? gross / revenue : 0,
    expenses: expenses.total,
    net,
    netMargin: revenue > 0 ? net / revenue : null,
    ads,
    adsOfRevenue: revenue > 0 ? ads / revenue : null,
    adsOfGross: gross > 0 ? ads / gross : null,
    salesPerAdDollar: ads > 0 ? revenue / ads : null,
    breakEvenSalesPerAdDollar: gross > 0 ? revenue / gross : null,
    taxes,
    taxesOfRevenue: revenue > 0 ? taxes / revenue : null,
    expensesOfGross: gross > 0 ? expenses.total / gross : null,
  };
}

/**
 * Cuánto pesa la publicidad sobre la ganancia de las ventas. No existe un
 * número oficial: lo que se puede gastar depende del margen. Estos cortes son
 * un criterio práctico de este panel, no un estándar del rubro:
 * - hasta 25% de la ganancia: holgado
 * - hasta 50%: para cuidar
 * - hasta 100%: alto
 * - más de 100%: la publicidad costó más de lo que dejaron las ventas
 */
export const AD_SHARE_LIMITS = { ok: 0.25, watch: 0.5, high: 1 } as const;

/**
 * Referencia general del comercio online (2026): se considera sano que cada
 * dólar de marketing traiga entre 3 y 5 en ventas. Sale de tiendas de marca
 * propia, con márgenes del 50–70%; con margen de reventa hace falta más.
 * Fuentes: eightx.co/blog/average-ecommerce-mer-by-vertical-2026,
 * practicalecommerce.com/one-metric-for-total-marketing-payoff
 */
export const GENERAL_SALES_PER_AD_DOLLAR = { low: 3, high: 5 } as const;

/** Desde qué parte de la ganancia en gastos (todos sumados) se avisa que queda poco */
export const TIGHT_EXPENSES_SHARE = 0.7;

export type AdLevel = 'sin-datos' | 'sin-publicidad' | 'sin-ventas' | 'holgado' | 'cuidar' | 'alto' | 'perdida';

export interface Advice {
  level: AdLevel;
  /** El veredicto en una línea */
  title: string;
  /** Qué hacer, de lo más importante a lo menos */
  steps: string[];
}

const money = (n: number) => `US$ ${Math.abs(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (f: number) => `${Math.round(f * 100)}%`;

/**
 * El veredicto sobre la publicidad y qué hacer, a partir de los números del
 * período. Son reglas fijas sobre lo cargado: no estima nada que no esté.
 */
export function adviceFor(r: BusinessResult): Advice {
  const steps: string[] = [];
  const be = r.breakEvenSalesPerAdDollar;

  if (r.revenue <= 0 && r.expenses <= 0) {
    return { level: 'sin-datos', title: 'Todavía no hay ventas ni gastos en este período', steps: ['Cargá las ventas y los gastos del mes para ver cuánto te queda de verdad.'] };
  }

  if (r.revenue <= 0) {
    return {
      level: 'sin-ventas',
      title: `Hay ${money(r.expenses)} en gastos y ninguna venta cargada en este período`,
      steps: [
        'Si vendiste, cargá esas ventas: sin ellas no se puede saber si la publicidad rinde.',
        ...(r.ads > 0 ? [`Si de verdad no hubo ventas, los ${money(r.ads)} de publicidad no volvieron: revisá los anuncios antes de seguir invirtiendo.`] : []),
      ],
    };
  }

  // Lo que vale para cualquier nivel: si después de todos los gastos queda plata
  const netLine =
    r.net < 0
      ? `Entre todos los gastos (${money(r.expenses)}) se fue más de lo que dejaron las ventas (${money(r.gross)}): el período cierra ${money(r.net)} abajo.`
      : r.expensesOfGross !== null && r.expensesOfGross >= TIGHT_EXPENSES_SHARE
        ? `Entre todos los gastos se va el ${pct(r.expensesOfGross)} de la ganancia de las ventas: de ${money(r.gross)} te quedan ${money(r.net)}.`
        : null;

  if (r.ads <= 0) {
    if (netLine) steps.push(netLine);
    steps.push('No hay publicidad cargada en este período. Si pagaste anuncios, cargalos para ver cuánto pesan sobre tu ganancia.');
    if (be) steps.push(`Con tu margen de ${pct(r.grossMargin)}, cada dólar que pongas en publicidad tiene que traer más de ${money(be)} en ventas para no perder.`);
    return { level: 'sin-publicidad', title: 'Sin publicidad cargada', steps };
  }

  if (r.gross <= 0) {
    return {
      level: 'perdida',
      title: 'Las ventas del período no dejaron ganancia, y encima hubo publicidad',
      steps: [
        `Vendiste por ${money(r.revenue)} mercadería que te costó ${money(r.productCost)}. Antes de invertir en anuncios, revisá los precios o el costo de compra.`,
        `Los ${money(r.ads)} de publicidad se suman a esa pérdida.`,
      ],
    };
  }

  const share = r.adsOfGross as number;
  const per = r.salesPerAdDollar as number;
  const breakEven = be as number;
  const facts = `La publicidad se llevó el ${pct(share)} de la ganancia de tus ventas (${money(r.ads)} de ${money(r.gross)}).`;
  const perLine = `Por cada dólar en publicidad vendiste ${money(per)}; con tu margen de ${pct(r.grossMargin)} necesitás más de ${money(breakEven)} para no perder.`;

  if (share >= AD_SHARE_LIMITS.high) {
    steps.push(facts, perLine);
    steps.push('Bajá el presupuesto o pausá los anuncios que no venden hasta que cada dólar invertido vuelva: hoy cada venta que trae la publicidad te cuesta plata.');
    steps.push('En Meta → Administrador de anuncios mirá el costo por compra de cada anuncio y dejá solo los que quedan por debajo de tu ganancia por par.');
    if (netLine) steps.push(netLine);
    return { level: 'perdida', title: 'La publicidad costó más de lo que ganaste con las ventas', steps };
  }

  if (share >= AD_SHARE_LIMITS.watch) {
    steps.push(facts, perLine);
    steps.push('Es mucho para un margen de reventa: más de la mitad de lo que ganás se va en anuncios. No subas el presupuesto; concentralo en los anuncios y productos que sí venden.');
    steps.push('Probá sumar ventas que no cuestan publicidad: clientes que ya compraron, WhatsApp, la lista del cupón.');
    if (netLine) steps.push(netLine);
    return { level: 'alto', title: 'La publicidad está alta para tu margen', steps };
  }

  if (share >= AD_SHARE_LIMITS.ok) {
    steps.push(facts, perLine);
    steps.push('Está en un punto razonable, pero no tiene mucho aire: si las ventas bajan con el mismo presupuesto, pasa a alto. Revisalo todos los meses.');
    steps.push('Antes de subir el presupuesto, fijate en Meta qué anuncios traen compras y poné ahí la plata.');
    if (netLine) steps.push(netLine);
    return { level: 'cuidar', title: 'La publicidad está en un nivel para cuidar', steps };
  }

  steps.push(facts, perLine);
  steps.push('Tenés margen para invertir más. Si querés crecer, subí el presupuesto de a poco (un 20% por vez) y mirá que este porcentaje no pase del 25%.');
  if (netLine) steps.push(netLine);
  return { level: 'holgado', title: 'La publicidad está holgada para tu margen', steps };
}

// ── Excel ────────────────────────────────────────────────────────────────────

type Cell = string | number | null | { value: string | number | Date; type?: unknown; format?: string; fontWeight?: 'bold'; align?: 'right' | 'left' | 'center' };

export const EXPENSES_COLUMNS = [
  { width: 14 }, // Fecha
  { width: 22 }, // Tipo
  { width: 44 }, // Detalle
  { width: 16 }, // Importe (USD)
  { width: 18 }, // Pagado en pesos
  { width: 12 }, // Dólar
];

const MONEY = '#,##0.00';

/** Los gastos como hoja de cálculo: encabezado, una fila por gasto (del más viejo al más nuevo) y el total */
export function expensesSheet(rows: Expense[]): Cell[][] {
  const bold = (value: string): Cell => ({ value, fontWeight: 'bold' });
  const header: Cell[] = ['Fecha', 'Tipo', 'Detalle', 'Importe (USD)', 'Pagado en pesos', 'Dólar'].map(bold);
  const ordered = [...rows].sort((a, b) => a.spent_on.localeCompare(b.spent_on) || a.created_at.localeCompare(b.created_at));
  const body: Cell[][] = ordered.map((r) => {
    const [y, m, d] = r.spent_on.split('-').map(Number);
    return [
      { value: new Date(Date.UTC(y, m - 1, d)), type: Date, format: 'dd/mm/yyyy' },
      CATEGORY_LABELS[r.category] ?? r.category,
      r.description ?? '',
      { value: Number(r.amount_usd), type: Number, format: MONEY },
      r.amount_ars != null ? { value: Number(r.amount_ars), type: Number, format: MONEY } : null,
      r.dollar_rate != null ? { value: Number(r.dollar_rate), type: Number, format: MONEY } : null,
    ];
  });
  const t = summarizeExpenses(rows);
  const total: Cell[] = [bold('Total'), bold(`${t.count} ${t.count === 1 ? 'gasto' : 'gastos'}`), null, { value: t.total, type: Number, format: MONEY, fontWeight: 'bold' }, null, null];
  return [header, ...body, total];
}

export const RESULT_COLUMNS = [{ width: 44 }, { width: 18 }, { width: 16 }];

/** El resultado del período como hoja: ventas, costo, gastos por tipo y lo que queda */
export function resultSheet(r: BusinessResult, expenses: ExpensesSummary): Cell[][] {
  const bold = (value: string): Cell => ({ value, fontWeight: 'bold' });
  const usd = (n: number, strong = false): Cell => ({ value: n, type: Number, format: MONEY, ...(strong ? { fontWeight: 'bold' as const } : {}) });
  const share = (f: number | null): Cell => (f === null ? null : { value: f, type: Number, format: '0%' });
  const ofRevenue = (n: number) => (r.revenue > 0 ? n / r.revenue : null);
  return [
    ['Concepto', 'Importe (USD)', '% de lo vendido'].map(bold),
    ['Vendido', usd(r.revenue), share(r.revenue > 0 ? 1 : null)],
    ['Costo de los productos', usd(r.productCost), share(ofRevenue(r.productCost))],
    [bold('Ganancia de las ventas'), usd(r.gross, true), share(ofRevenue(r.gross))],
    ...expenses.byCategory.map((c): Cell[] => [`Gasto: ${CATEGORY_LABELS[c.category]}`, usd(c.total), share(ofRevenue(c.total))]),
    [bold('Total de gastos'), usd(r.expenses, true), share(ofRevenue(r.expenses))],
    [bold('Ganancia final'), usd(r.net, true), share(r.netMargin)],
  ];
}

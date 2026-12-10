/**
 * Planilla de ventas: lo que el dueño carga al marcar un producto como vendido
 * (tabla privada `sales`, supabase/migration-ventas.sql). Todos los datos son
 * obligatorios: fecha de venta, si fue online o presencial, cuánto costó y a
 * cuánto se vendió. La ganancia se calcula sola.
 *
 * Las ventas por encargo (productos que no están en la web) se cargan a mano
 * en /admin/ventas y quedan con `kind = 'encargo'`
 * (supabase/migration-ventas-encargo.sql). Cualquier venta se puede corregir
 * ahí mismo: la planilla y el Excel salen siempre de lo guardado.
 *
 * Los importes van en dólares, como el costo y el precio del producto.
 */

export type SaleChannel = 'online' | 'presencial';

export const CHANNEL_LABELS: Record<SaleChannel, string> = { online: 'Online', presencial: 'Presencial' };

/** De dónde salió lo vendido: del stock de la web o traído por encargo */
export type SaleKind = 'stock' | 'encargo';

export const KIND_LABELS: Record<SaleKind, string> = { stock: 'Stock', encargo: 'Encargo' };

export interface Sale {
  id: string;
  product_id: string | null;
  product_title: string;
  size: string | null;
  /** Día de la venta, "2026-12-09" */
  sold_on: string;
  channel: SaleChannel;
  cost_usd: number;
  price_usd: number;
  profit_usd: number;
  note: string | null;
  stock_discounted: boolean;
  created_at: string;
  /** No viene hasta correr migration-ventas-encargo.sql: sin dato es una venta de stock */
  kind?: SaleKind | null;
}

export const saleKind = (s: Pick<Sale, 'kind'>): SaleKind => (s.kind === 'encargo' ? 'encargo' : 'stock');

/** Lo que se escribe en el formulario, como texto */
export interface SaleForm {
  size: string;
  soldOn: string;
  channel: SaleChannel | '';
  cost: string;
  price: string;
  note: string;
  discountStock: boolean;
}

export type SaleField = 'size' | 'soldOn' | 'channel' | 'cost' | 'price';

/** El día de hoy en la Argentina, "2026-12-09" */
export function todayAR(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Importe positivo a partir de lo escrito (acepta coma decimal), o null */
export function amount(raw: string): number | null {
  const t = String(raw ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t);
  return n > 0 && n < 1_000_000 ? Math.round(n * 100) / 100 : null;
}

const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`));

/** Qué falta o está mal, por campo. Vacío = se puede guardar. */
export function saleErrors(form: SaleForm, opts: { sizes: string[]; today: string }): Partial<Record<SaleField, string>> {
  const errors: Partial<Record<SaleField, string>> = {};
  if (opts.sizes.length > 0 && !opts.sizes.includes(form.size)) errors.size = 'Elegí qué talle se vendió.';
  if (!validDate(form.soldOn)) errors.soldOn = 'Elegí la fecha de la venta.';
  else if (form.soldOn > opts.today) errors.soldOn = 'La fecha de la venta no puede ser posterior a hoy.';
  if (form.channel !== 'online' && form.channel !== 'presencial') errors.channel = 'Marcá si la venta fue online o presencial.';
  if (!form.cost.trim()) errors.cost = 'Cargá cuánto te costó.';
  else if (amount(form.cost) === null) errors.cost = 'El costo tiene que ser un número mayor a 0.';
  if (!form.price.trim()) errors.price = 'Cargá a cuánto lo vendiste.';
  else if (amount(form.price) === null) errors.price = 'El precio de venta tiene que ser un número mayor a 0.';
  return errors;
}

// ── Carga a mano (encargos) y corrección de una venta ────────────────────────

/** Lo que se escribe al cargar un encargo o corregir una venta */
export interface SaleEditForm {
  title: string;
  size: string;
  soldOn: string;
  channel: SaleChannel | '';
  cost: string;
  price: string;
  note: string;
}

export type SaleEditField = 'title' | SaleField;

export const emptySaleEditForm = (today: string): SaleEditForm => ({ title: '', size: '', soldOn: today, channel: '', cost: '', price: '', note: '' });

/** El formulario con los datos de una venta ya cargada */
export function saleEditFormOf(s: Sale): SaleEditForm {
  return {
    title: s.product_title,
    size: s.size ?? '',
    soldOn: s.sold_on,
    channel: s.channel === 'online' || s.channel === 'presencial' ? s.channel : '',
    cost: String(Number(s.cost_usd)),
    price: String(Number(s.price_usd)),
    note: s.note ?? '',
  };
}

/**
 * Qué falta o está mal. El talle es libre y opcional (un encargo puede ser un
 * accesorio); el resto es obligatorio, igual que al marcar un producto.
 */
export function saleEditErrors(form: SaleEditForm, today: string): Partial<Record<SaleEditField, string>> {
  const errors: Partial<Record<SaleEditField, string>> = {};
  if (form.title.trim().length < 2) errors.title = 'Escribí qué producto se vendió.';
  return { ...errors, ...saleErrors({ ...form, discountStock: false }, { sizes: [], today }) };
}

/** Las columnas de `sales` que salen del formulario (ya validado) */
export function saleEditPayload(form: SaleEditForm) {
  return {
    product_title: form.title.trim().replace(/\s+/g, ' ').slice(0, 160),
    size: form.size.trim().slice(0, 30) || null,
    sold_on: form.soldOn,
    channel: form.channel as SaleChannel,
    cost_usd: amount(form.cost) as number,
    price_usd: amount(form.price) as number,
    note: form.note.trim().slice(0, 200) || null,
  };
}

/** Ganancia y margen sobre el precio de venta; null si falta algún importe */
export function saleProfit(cost: string | number, price: string | number): { profit: number; margin: number } | null {
  const c = typeof cost === 'number' ? cost : amount(cost);
  const p = typeof price === 'number' ? price : amount(price);
  if (c === null || p === null || !(c > 0) || !(p > 0)) return null;
  const profit = Math.round((p - c) * 100) / 100;
  return { profit, margin: profit / p };
}

export interface SalesSummary {
  count: number;
  revenue: number;
  cost: number;
  profit: number;
  /** Ganancia sobre lo vendido; 0 si no hay ventas */
  margin: number;
  online: number;
  presencial: number;
  /** Cuántas fueron por encargo */
  encargo: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function summarizeSales(rows: Sale[]): SalesSummary {
  const revenue = round2(rows.reduce((s, r) => s + Number(r.price_usd), 0));
  const cost = round2(rows.reduce((s, r) => s + Number(r.cost_usd), 0));
  const profit = round2(revenue - cost);
  return {
    count: rows.length,
    revenue,
    cost,
    profit,
    margin: revenue > 0 ? profit / revenue : 0,
    online: rows.filter((r) => r.channel === 'online').length,
    presencial: rows.filter((r) => r.channel === 'presencial').length,
    encargo: rows.filter((r) => saleKind(r) === 'encargo').length,
  };
}

/** "2026-12" de cada venta, sin repetir, del más nuevo al más viejo */
export function saleMonths(rows: Sale[]): string[] {
  return [...new Set(rows.map((r) => r.sold_on.slice(0, 7)))].sort().reverse();
}

export function filterByMonth(rows: Sale[], month: string): Sale[] {
  return month === 'all' ? rows : rows.filter((r) => r.sold_on.startsWith(month));
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-12" → "Diciembre 2026" */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const name = MONTHS[m - 1] ?? month;
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
}

/** "2026-12-09" → "09/12/2026" */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-');
  return `${d}/${m}/${y}`;
}

export const usd = (n: number) => `${n < 0 ? '-' : ''}US$ ${Math.abs(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

// ── Excel ────────────────────────────────────────────────────────────────────

type Cell = string | number | null | { value: string | number | Date; type?: unknown; format?: string; fontWeight?: 'bold'; align?: 'right' | 'left' | 'center' };

export const SALES_COLUMNS = [
  { width: 14 }, // Fecha de venta
  { width: 44 }, // Producto
  { width: 10 }, // Talle
  { width: 12 }, // Canal
  { width: 11 }, // Origen
  { width: 14 }, // Costo
  { width: 16 }, // Vendido a
  { width: 16 }, // Ganancia
  { width: 10 }, // Margen
  { width: 30 }, // Nota
];

const MONEY = '#,##0.00';

/**
 * Las ventas como hoja de cálculo: encabezado, una fila por venta (de la más
 * vieja a la más nueva, como se lleva una planilla) y los totales al pie.
 * Fechas e importes van como fecha y número de verdad, para poder sumar y
 * filtrar en Excel.
 */
export function salesSheet(rows: Sale[]): Cell[][] {
  const bold = (value: string): Cell => ({ value, fontWeight: 'bold' });
  const header: Cell[] = ['Fecha de venta', 'Producto', 'Talle', 'Canal', 'Origen', 'Costo (USD)', 'Vendido a (USD)', 'Ganancia (USD)', 'Margen', 'Nota'].map(bold);
  const ordered = [...rows].sort((a, b) => a.sold_on.localeCompare(b.sold_on) || a.created_at.localeCompare(b.created_at));
  const body: Cell[][] = ordered.map((r) => {
    const [y, m, d] = r.sold_on.split('-').map(Number);
    const price = Number(r.price_usd);
    const cost = Number(r.cost_usd);
    return [
      // Medianoche UTC: la librería escribe la fecha en UTC, así queda el día exacto, sin hora
      { value: new Date(Date.UTC(y, m - 1, d)), type: Date, format: 'dd/mm/yyyy' },
      r.product_title,
      r.size ?? '',
      CHANNEL_LABELS[r.channel] ?? r.channel,
      KIND_LABELS[saleKind(r)],
      { value: cost, type: Number, format: MONEY },
      { value: price, type: Number, format: MONEY },
      { value: round2(price - cost), type: Number, format: MONEY },
      { value: price > 0 ? (price - cost) / price : 0, type: Number, format: '0%' },
      r.note ?? '',
    ];
  });
  const t = summarizeSales(rows);
  const total: Cell[] = [
    bold('Total'),
    bold(`${t.count} ${t.count === 1 ? 'venta' : 'ventas'}`),
    null,
    null,
    null,
    { value: t.cost, type: Number, format: MONEY, fontWeight: 'bold' },
    { value: t.revenue, type: Number, format: MONEY, fontWeight: 'bold' },
    { value: t.profit, type: Number, format: MONEY, fontWeight: 'bold' },
    { value: t.margin, type: Number, format: '0%', fontWeight: 'bold' },
    null,
  ];
  return [header, ...body, total];
}

export interface PreviewCell {
  text: string;
  bold: boolean;
  /** Números y fechas van a la derecha, como en Excel */
  align: 'left' | 'right';
}

/**
 * La misma hoja que se descarga, celda por celda, como texto: es lo que
 * muestra la vista previa del panel. Sale de `salesSheet`, así que no puede
 * mostrar algo distinto de lo que queda en el archivo.
 */
export function previewSheet(sheet: Cell[][]): PreviewCell[][] {
  const money = (n: number) => n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sheet.map((row) =>
    row.map((cell): PreviewCell => {
      if (cell === null || cell === '') return { text: '', bold: false, align: 'left' };
      if (typeof cell === 'string') return { text: cell, bold: false, align: 'left' };
      if (typeof cell === 'number') return { text: String(cell), bold: false, align: 'right' };
      const bold = cell.fontWeight === 'bold';
      const v = cell.value;
      if (v instanceof Date) {
        const d = `${String(v.getUTCDate()).padStart(2, '0')}/${String(v.getUTCMonth() + 1).padStart(2, '0')}/${v.getUTCFullYear()}`;
        return { text: d, bold, align: 'right' };
      }
      if (typeof v === 'number') return { text: cell.format === '0%' ? `${Math.round(v * 100)}%` : money(v), bold, align: 'right' };
      return { text: String(v), bold, align: 'left' };
    })
  );
}

/** Letra de la columna en Excel: 0 → A, 1 → B… */
export const columnLetter = (i: number) => String.fromCharCode(65 + i);

/** "ventas-tkicks-2026-12.xlsx" */
export function salesFileName(month: string): string {
  return `ventas-tkicks-${month === 'all' ? 'todas' : month}.xlsx`;
}

"use client";
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { createBrowserClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { SaleEditorSheet, type SaleEditorTarget } from '@/components/admin/SaleEditorSheet';
import { ExpenseEditorSheet, type ExpenseEditorTarget } from '@/components/admin/ExpenseEditorSheet';
import { ExpensesPanel } from '@/components/admin/ExpensesPanel';
import { EXPENSES_COLUMNS, RESULT_COLUMNS, businessResult, expenseMonths, expensesSheet, filterExpensesByMonth, resultSheet, summarizeExpenses, type Expense } from '@/lib/expenses';
import {
  CHANNEL_LABELS, SALES_COLUMNS, columnLetter, previewSheet, filterByMonth, formatDay, monthLabel, percent, saleKind, saleMonths, salesFileName, salesSheet, summarizeSales, usd, type Sale,
} from '@/lib/sales';

/**
 * Planilla de ventas: lo que se cargó con "Vendido" en Productos, más las
 * ventas por encargo, que se cargan a mano acá porque no están en la web. Cada
 * venta se puede corregir. Se filtra por mes y se descarga en Excel con todos
 * los datos (fecha, canal, origen, costo, precio de venta, ganancia).
 *
 * La pestaña Gastos suma publicidad, impuestos y demás (lib/expenses.ts) y
 * muestra lo que queda después de pagarlos. Si hay gastos en el período, el
 * Excel lleva además las hojas «Gastos» y «Resultado».
 */
type Tab = 'ventas' | 'gastos';

export default function VentasPage() {
  const supabase = useMemo(() => createBrowserClient(), []);
  const [sales, setSales] = useState<Sale[] | null>(null);
  const [ready, setReady] = useState(true);
  const [month, setMonth] = useState('all');
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [editor, setEditor] = useState<SaleEditorTarget>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('ventas');
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [expensesReady, setExpensesReady] = useState(true);
  const [expenseEditor, setExpenseEditor] = useState<ExpenseEditorTarget>(null);
  const [activeSheet, setActiveSheet] = useState(0);

  const loadExpenses = useCallback(async () => {
    const { data, error } = await supabase.from('expenses').select('*').order('spent_on', { ascending: false }).order('created_at', { ascending: false }).limit(5000);
    setExpensesReady(!error);
    setExpenses(error ? [] : ((data ?? []) as Expense[]));
  }, [supabase]);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('sales').select('*').order('sold_on', { ascending: false }).order('created_at', { ascending: false }).limit(5000);
    if (error) {
      setReady(false);
      setSales([]);
      return;
    }
    setReady(true);
    setSales((data ?? []) as Sale[]);
  }, [supabase]);

  useEffect(() => {
    load();
    loadExpenses();
  }, [load, loadExpenses]);

  // Meses con ventas o con gastos, del más nuevo al más viejo
  const months = useMemo(() => [...new Set([...saleMonths(sales ?? []), ...expenseMonths(expenses ?? [])])].sort().reverse(), [sales, expenses]);
  const rows = useMemo(() => filterByMonth(sales ?? [], month), [sales, month]);
  const total = useMemo(() => summarizeSales(rows), [rows]);
  const expenseRows = useMemo(() => filterExpensesByMonth(expenses ?? [], month), [expenses, month]);
  // El libro se arma una sola vez: la vista previa y la descarga salen del mismo.
  // Con gastos en el período lleva tres hojas; sin gastos, solo la de ventas.
  const book = useMemo(() => {
    const sheets = [{ name: 'Ventas', data: salesSheet(rows), columns: SALES_COLUMNS }];
    if (expenseRows.length > 0) {
      const summary = summarizeExpenses(expenseRows);
      sheets.push({ name: 'Gastos', data: expensesSheet(expenseRows) as ReturnType<typeof salesSheet>, columns: EXPENSES_COLUMNS });
      sheets.push({ name: 'Resultado', data: resultSheet(businessResult(total, summary), summary) as ReturnType<typeof salesSheet>, columns: RESULT_COLUMNS });
    }
    return sheets.map((s) => ({ ...s, preview: previewSheet(s.data) }));
  }, [rows, expenseRows, total]);
  const shownSheet = book[Math.min(activeSheet, book.length - 1)];
  const hasData = rows.length > 0 || expenseRows.length > 0;
  const periodLabel = month === 'all' ? 'Todo el historial' : monthLabel(month);

  const download = async () => {
    if (downloading || !hasData) return;
    setDownloading(true);
    setMessage(null);
    try {
      // La librería se baja recién al descargar
      const { default: writeExcelFile } = await import('write-excel-file/browser');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await writeExcelFile(book.map((s) => ({ sheet: s.name, data: s.data, columns: s.columns, stickyRowsCount: 1 })) as any, { worker: false } as any).toFile(salesFileName(month));
    } catch {
      setMessage('No se pudo armar el Excel. Probá de nuevo.');
    } finally {
      setDownloading(false);
    }
  };

  const remove = async (s: Sale) => {
    if (!confirm(`¿Borrar de la planilla la venta de "${s.product_title}" del ${formatDay(s.sold_on)}?\n\nEl stock no cambia: si hay que devolver la unidad, corregilo en Stock.`)) return;
    const { error } = await supabase.from('sales').delete().eq('id', s.id);
    if (error) setMessage(`No se pudo borrar: ${error.message}`);
    else {
      setSales((list) => (list ?? []).filter((x) => x.id !== s.id));
      setNotice(null);
    }
  };

  const saved = (sale: Sale, created: boolean) => {
    setSales((list) => {
      const rest = (list ?? []).filter((x) => x.id !== sale.id);
      // Mismo orden que al cargar: la venta más reciente arriba
      return [...rest, sale].sort((a, b) => b.sold_on.localeCompare(a.sold_on) || b.created_at.localeCompare(a.created_at));
    });
    // Si quedó fuera del mes que se está mirando, se pasa a ese mes para que se vea
    if (month !== 'all' && !sale.sold_on.startsWith(month)) setMonth(sale.sold_on.slice(0, 7));
    setEditor(null);
    setMessage(null);
    setNotice(created ? `Venta por encargo cargada: ${sale.product_title}.` : `Venta corregida: ${sale.product_title}.`);
  };

  const savedExpense = (expense: Expense, created: boolean) => {
    setExpenses((list) => {
      const rest = (list ?? []).filter((x) => x.id !== expense.id);
      return [...rest, expense].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at));
    });
    if (month !== 'all' && !expense.spent_on.startsWith(month)) setMonth(expense.spent_on.slice(0, 7));
    setExpenseEditor(null);
    setMessage(null);
    setNotice(created ? `Gasto cargado: ${expense.description}.` : `Gasto corregido: ${expense.description}.`);
  };

  const removeExpense = async (e: Expense) => {
    if (!confirm(`¿Borrar el gasto "${e.description}" del ${formatDay(e.spent_on)}?`)) return;
    const { error } = await supabase.from('expenses').delete().eq('id', e.id);
    if (error) setMessage(`No se pudo borrar: ${error.message}`);
    else {
      setExpenses((list) => (list ?? []).filter((x) => x.id !== e.id));
      setNotice(null);
    }
  };

  if (sales === null || expenses === null) {
    return (
      <div className="space-y-4" aria-busy="true">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[88px] animate-pulse rounded-2xl bg-gray-100" />
          ))}
        </div>
        <div className="h-64 animate-pulse rounded-2xl bg-gray-100" />
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 md:p-6">
        <h2 className="font-semibold text-amber-900">Falta preparar la planilla de ventas</h2>
        <p className="mt-2 text-sm leading-relaxed text-amber-900">
          Entrá a Supabase → SQL Editor, pegá el contenido de <span className="font-mono">supabase/migration-ventas.sql</span> y tocá Run. Es una sola vez; después
          recargá esta página.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div role="tablist" aria-label="Planilla" className="grid grid-cols-2 rounded-full bg-gray-100 p-1 sm:inline-grid sm:min-w-[280px]">
        {(['ventas', 'gastos'] as Tab[]).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`planilla-tab-${t}`}
            aria-selected={tab === t}
            aria-controls={`planilla-panel-${t}`}
            onClick={() => {
              setTab(t);
              setNotice(null);
            }}
            className={cn(
              'h-10 rounded-full px-5 text-[15px] font-medium transition-[background-color,color] duration-150',
              tab === t ? 'bg-white text-gray-900 shadow-[0_1px_2px_rgba(0,0,0,0.12)]' : 'text-gray-600'
            )}
          >
            {t === 'ventas' ? 'Ventas' : 'Gastos'}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <label htmlFor="ventas-mes" className="text-sm text-gray-600">
            Período
          </label>
          <select
            id="ventas-mes"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="h-11 min-w-0 rounded-xl border border-gray-300 bg-white px-3 text-[15px] text-gray-900 focus:border-gray-900 focus:outline-none"
          >
            <option value="all">Todo el historial</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
          {tab === 'ventas' && (
            <button
              type="button"
              onClick={() => setEditor('new')}
              className="col-span-2 inline-flex h-11 items-center justify-center gap-2 rounded-full border border-gray-300 bg-white px-5 text-[15px] font-medium text-gray-900 transition-[transform,opacity] duration-150 active:scale-[0.97]"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Cargar encargo
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActiveSheet(tab === 'gastos' && book.length > 1 ? 1 : 0);
              setPreviewing(true);
            }}
            disabled={!hasData}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-gray-300 bg-white px-5 text-[15px] font-medium text-gray-900 transition-[transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-40"
          >
            <Eye className="h-4 w-4" aria-hidden />
            Vista previa
          </button>
          <button
            type="button"
            onClick={download}
            disabled={downloading || !hasData}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-gray-900 px-5 text-[15px] font-medium text-white transition-[transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-40"
          >
            <Download className="h-4 w-4" aria-hidden />
            {downloading ? 'Armando…' : 'Descargar Excel'}
          </button>
        </div>
      </div>

      {/* Vista previa: la hoja tal como queda en el archivo, con sus columnas y sus totales */}
      <Sheet open={previewing} onClose={() => setPreviewing(false)} labelledBy="ventas-previa-titulo" size="xl" flushBottom className="md:max-w-[1180px]">
        <SheetHandleArea className="px-5 pt-4 sm:px-8 sm:pt-8">
          <h2 id="ventas-previa-titulo" className="pr-10 text-[22px] sm:text-[26px] font-semibold leading-tight tracking-[-0.015em]">
            Vista previa del Excel
          </h2>
          <p className="mt-1.5 text-[15px] leading-snug text-gray-500">
            {salesFileName(month)} · {book.length === 1 ? 'hoja «Ventas»' : `${book.length} hojas`} · {periodLabel.toLowerCase()}
          </p>
        </SheetHandleArea>
        <div className="mt-4 px-5 sm:px-8">
          {/* La hoja es más ancha que el celular: se desliza de costado, como en Excel */}
          <div className="overflow-x-auto rounded-lg border border-gray-300" tabIndex={0} role="region" aria-label={`Hoja de cálculo: ${shownSheet.name}`}>
            <table className="border-collapse text-[13px] tabular-nums">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 w-9 border-b border-r border-gray-300 bg-gray-100" />
                  {shownSheet.columns.map((c, i) => (
                    <th key={i} scope="col" style={{ minWidth: `${Math.round(c.width * 6.4)}px` }} className="border-b border-r border-gray-300 bg-gray-100 px-2 py-1 text-center font-normal text-gray-500 last:border-r-0">
                      {columnLetter(i)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shownSheet.preview.map((row, r) => (
                  <tr key={r}>
                    <th scope="row" className="sticky left-0 z-10 border-b border-r border-gray-300 bg-gray-100 px-2 py-1.5 text-center font-normal text-gray-500">
                      {r + 1}
                    </th>
                    {row.map((cell, c) => (
                      <td
                        key={c}
                        className={cn(
                          'whitespace-nowrap border-b border-r border-gray-200 bg-white px-2 py-1.5 text-gray-900 last:border-r-0',
                          cell.bold && 'font-semibold',
                          cell.align === 'right' && 'text-right'
                        )}
                      >
                        {cell.text}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Las hojas del archivo, abajo, como en Excel */}
          {book.length > 1 && (
            <div role="tablist" aria-label="Hojas del archivo" className="mt-2 flex gap-1 overflow-x-auto">
              {book.map((s, i) => (
                <button
                  key={s.name}
                  type="button"
                  role="tab"
                  aria-selected={shownSheet === s}
                  onClick={() => setActiveSheet(i)}
                  className={cn(
                    'min-h-[44px] shrink-0 rounded-lg border px-4 text-[14px] transition-[background-color,border-color,color] duration-150',
                    shownSheet === s ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700'
                  )}
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-[13px] leading-snug text-gray-500">
            {shownSheet.name === 'Ventas'
              ? `Así queda la hoja: ${rows.length} ${rows.length === 1 ? 'venta' : 'ventas'}, de la más vieja a la más nueva, y los totales al final.`
              : shownSheet.name === 'Gastos'
                ? `Así queda la hoja: ${expenseRows.length} ${expenseRows.length === 1 ? 'gasto' : 'gastos'}, del más viejo al más nuevo, y el total al final.`
                : 'Así queda la hoja: de lo vendido a la ganancia final, con cada tipo de gasto.'}{' '}
            Las fechas y los importes se guardan como fecha y número, para poder sumar y filtrar.
          </p>
        </div>
        <div className="sticky bottom-0 mt-4 flex flex-col gap-1 bg-white px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-16px_24px_#fff] sm:flex-row-reverse sm:gap-3 sm:px-8 sm:pb-7">
          <button type="button" onClick={download} disabled={downloading} className="btn-apple w-full sm:w-auto sm:min-w-[200px] disabled:opacity-60">
            {downloading ? 'Armando el Excel…' : 'Descargar Excel'}
          </button>
          <button type="button" onClick={() => setPreviewing(false)} className="min-h-[44px] w-full rounded-full px-5 text-[16px] text-primary sm:w-auto">
            Cerrar
          </button>
        </div>
      </Sheet>

      <SaleEditorSheet target={editor} onClose={() => setEditor(null)} onSaved={saved} />
      <ExpenseEditorSheet target={expenseEditor} onClose={() => setExpenseEditor(null)} onSaved={savedExpense} />

      {message && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {message}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-[#f5f5f7] px-4 py-3 text-sm text-gray-900">
          {notice}
        </p>
      )}

      {tab === 'gastos' ? (
        <div role="tabpanel" id="planilla-panel-gastos" aria-labelledby="planilla-tab-gastos">
          {expensesReady ? (
            <ExpensesPanel
              expenses={expenseRows}
              sales={total}
              periodLabel={periodLabel}
              onAdd={() => setExpenseEditor('new')}
              onEdit={(e) => setExpenseEditor(e)}
              onRemove={removeExpense}
            />
          ) : (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 md:p-6">
              <h2 className="font-semibold text-amber-900">Falta preparar los gastos</h2>
              <p className="mt-2 text-sm leading-relaxed text-amber-900">
                Entrá a Supabase → SQL Editor, pegá el contenido de <span className="font-mono">supabase/migration-gastos.sql</span> y tocá Run. Es una sola vez; después
                recargá esta página.
              </p>
            </div>
          )}
        </div>
      ) : (
      <div role="tabpanel" id="planilla-panel-ventas" aria-labelledby="planilla-tab-ventas" className="space-y-4 md:space-y-6">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Ventas', value: String(total.count), note: `${total.online} online · ${total.presencial} presencial${total.encargo ? ` · ${total.encargo} por encargo` : ''}` },
          { label: 'Vendido', value: usd(total.revenue), note: 'Suma de los precios de venta' },
          { label: 'Costo', value: usd(total.cost), note: 'Lo que te costó eso que vendiste' },
          { label: 'Ganancia', value: usd(total.profit), note: total.count ? `${percent(total.margin)} de lo vendido` : 'Sin ventas en el período', bad: total.profit < 0 },
        ].map((t) => (
          <div key={t.label} className="min-w-0 rounded-2xl border border-gray-200 bg-white p-4">
            <dt className="text-[13px] text-gray-500">{t.label}</dt>
            <dd className={cn('mt-1 truncate text-[20px] font-semibold tabular-nums tracking-[-0.02em] md:text-[24px]', t.bad ? 'text-red-600' : 'text-gray-900')}>{t.value}</dd>
            <dd className="mt-0.5 text-[12px] leading-snug text-gray-500">{t.note}</dd>
          </div>
        ))}
      </dl>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <p className="text-[15px] font-medium text-gray-900">{sales.length === 0 ? 'Todavía no cargaste ninguna venta' : 'No hay ventas en este período'}</p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-gray-500">
            Lo que está en la web se carga desde Productos, con el botón «Vendido». Lo que vendiste por encargo se carga acá, con «Cargar encargo».
          </p>
          <div className="mt-4 flex flex-col items-center justify-center gap-2 sm:flex-row">
            <Link href="/admin/productos" className="inline-flex h-11 items-center rounded-full bg-gray-900 px-5 text-[15px] font-medium text-white">
              Ir a Productos
            </Link>
            <button type="button" onClick={() => setEditor('new')} className="inline-flex h-11 items-center rounded-full px-5 text-[15px] font-medium text-primary">
              Cargar encargo
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Escritorio: tabla */}
          <div className="hidden overflow-hidden rounded-2xl border border-gray-200 bg-white md:block">
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-gray-50 text-left text-[12px] text-gray-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Fecha</th>
                  <th scope="col" className="px-4 py-3 font-medium">Producto</th>
                  <th scope="col" className="px-4 py-3 font-medium">Talle</th>
                  <th scope="col" className="px-4 py-3 font-medium">Canal</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Costo</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Vendido a</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">Ganancia</th>
                  <th scope="col" className="px-4 py-3"><span className="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((s) => {
                  const profit = Number(s.price_usd) - Number(s.cost_usd);
                  return (
                    <tr key={s.id}>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-900">{formatDay(s.sold_on)}</td>
                      <td className="max-w-[280px] px-4 py-3 text-gray-900">
                        <span className="line-clamp-2">{s.product_title}</span>
                        {(saleKind(s) === 'encargo' || s.note) && (
                          <span className="mt-0.5 block text-[12px] text-gray-500">{[saleKind(s) === 'encargo' ? 'Por encargo' : null, s.note].filter(Boolean).join(' · ')}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-600">{s.size || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-600">{CHANNEL_LABELS[s.channel] ?? s.channel}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-gray-600">{usd(Number(s.cost_usd))}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-gray-900">{usd(Number(s.price_usd))}</td>
                      <td className={cn('whitespace-nowrap px-4 py-3 text-right font-semibold', profit < 0 ? 'text-red-600' : 'text-gray-900')}>
                        {usd(profit)}
                        <span className="ml-1.5 font-normal text-gray-500">{percent(profit / Number(s.price_usd))}</span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 text-right">
                        <button type="button" onClick={() => setEditor(s)} aria-label={`Corregir la venta de ${s.product_title}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-900">
                          <Pencil className="h-4 w-4" aria-hidden />
                        </button>
                        <button type="button" onClick={() => remove(s)} aria-label={`Borrar la venta de ${s.product_title}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600">
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Celular: una tarjeta por venta */}
          <ul className="space-y-3 md:hidden">
            {rows.map((s) => {
              const profit = Number(s.price_usd) - Number(s.cost_usd);
              return (
                <li key={s.id} className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[15px] font-medium text-gray-900">{s.product_title}</p>
                      <p className="mt-0.5 text-[13px] text-gray-500">
                        {formatDay(s.sold_on)} · {CHANNEL_LABELS[s.channel] ?? s.channel}
                        {s.size ? ` · Talle ${s.size}` : ''}
                        {saleKind(s) === 'encargo' ? ' · Por encargo' : ''}
                      </p>
                      {s.note && <p className="mt-0.5 text-[13px] text-gray-500">{s.note}</p>}
                    </div>
                    <div className="-mr-2 -mt-2 flex shrink-0">
                      <button type="button" onClick={() => setEditor(s)} aria-label={`Corregir la venta de ${s.product_title}`} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-gray-400 active:bg-gray-100 active:text-gray-900">
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                      <button type="button" onClick={() => remove(s)} aria-label={`Borrar la venta de ${s.product_title}`} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-gray-400 active:bg-red-50 active:text-red-600">
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-gray-100 pt-3 text-[13px] tabular-nums">
                    <div className="min-w-0">
                      <dt className="text-gray-500">Costo</dt>
                      <dd className="truncate text-gray-900">{usd(Number(s.cost_usd))}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-gray-500">Vendido a</dt>
                      <dd className="truncate text-gray-900">{usd(Number(s.price_usd))}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-gray-500">Ganancia</dt>
                      <dd className={cn('truncate font-semibold', profit < 0 ? 'text-red-600' : 'text-gray-900')}>{usd(profit)}</dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        </>
      )}
      </div>
      )}
    </div>
  );
}

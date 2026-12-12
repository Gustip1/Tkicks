"use client";
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatDay, percent, usd, type SalesSummary } from '@/lib/sales';
import { AD_SHARE_LIMITS, CATEGORY_LABELS, GENERAL_SALES_PER_AD_DOLLAR, adviceFor, businessResult, summarizeExpenses, type AdLevel, type Expense } from '@/lib/expenses';

/**
 * Pestaña Gastos de /admin/ventas: cuánto queda de la ganancia de las ventas
 * después de los gastos, cuánto pesa la publicidad (con qué hacer) y la lista
 * de gastos del período. Los números salen de lib/expenses.ts.
 */

const DOT: Record<AdLevel, string> = {
  'sin-datos': 'bg-gray-300',
  'sin-publicidad': 'bg-gray-300',
  'sin-ventas': 'bg-amber-500',
  holgado: 'bg-green-600',
  cuidar: 'bg-amber-500',
  alto: 'bg-orange-600',
  perdida: 'bg-red-600',
};

const times = (n: number) => `US$ ${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function ExpensesPanel({
  expenses,
  sales,
  periodLabel,
  onAdd,
  onEdit,
  onRemove,
}: {
  /** Gastos del período elegido */
  expenses: Expense[];
  /** Resumen de las ventas del mismo período */
  sales: SalesSummary;
  periodLabel: string;
  onAdd: () => void;
  onEdit: (e: Expense) => void;
  onRemove: (e: Expense) => void;
}) {
  const summary = summarizeExpenses(expenses);
  const r = businessResult(sales, summary);
  const advice = adviceFor(r);

  const statement: { label: string; value: number; strong?: boolean; minus?: boolean; note?: string }[] = [
    { label: 'Vendido', value: r.revenue, note: `${sales.count} ${sales.count === 1 ? 'venta' : 'ventas'}` },
    { label: 'Costo de los productos', value: r.productCost, minus: true },
    { label: 'Ganancia de las ventas', value: r.gross, strong: true, note: r.revenue > 0 ? `${percent(r.grossMargin)} de lo vendido` : undefined },
    { label: 'Gastos', value: r.expenses, minus: true, note: r.expensesOfGross !== null ? `${percent(r.expensesOfGross)} de la ganancia` : undefined },
  ];

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Resultado: de lo vendido a lo que queda */}
      <section aria-labelledby="gastos-resultado" className="rounded-2xl border border-gray-200 bg-white p-5 md:p-6">
        <h2 id="gastos-resultado" className="text-[17px] font-semibold text-gray-900">
          Lo que te queda
        </h2>
        <p className="mt-0.5 text-[13px] text-gray-500">{periodLabel}. Cuenta las ventas y los gastos que cargaste.</p>
        <dl className="mt-4 divide-y divide-gray-100 text-[15px] tabular-nums">
          {statement.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-4 py-2.5">
              <dt className={cn('min-w-0', row.strong ? 'font-semibold text-gray-900' : 'text-gray-600')}>
                {row.label}
                {row.note && <span className="block text-[12px] font-normal text-gray-500 sm:ml-2 sm:inline">{row.note}</span>}
              </dt>
              <dd className={cn('shrink-0 whitespace-nowrap', row.strong ? 'font-semibold text-gray-900' : 'text-gray-900')}>
                {row.minus && row.value > 0 ? '−' : ''}
                {usd(row.value)}
              </dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4 pt-3.5">
            <dt className="min-w-0 font-semibold text-gray-900">
              Ganancia final
              {r.netMargin !== null && <span className="block text-[12px] font-normal text-gray-500 sm:ml-2 sm:inline">{percent(r.netMargin)} de lo vendido</span>}
            </dt>
            <dd className={cn('shrink-0 whitespace-nowrap text-[22px] font-semibold tracking-[-0.02em] md:text-[26px]', r.net < 0 ? 'text-red-600' : 'text-gray-900')}>{usd(r.net)}</dd>
          </div>
        </dl>
      </section>

      {/* Publicidad: cuánto pesa y qué hacer */}
      <section aria-labelledby="gastos-publicidad" className="rounded-2xl border border-gray-200 bg-white p-5 md:p-6">
        <h2 id="gastos-publicidad" className="text-[17px] font-semibold text-gray-900">
          Publicidad
        </h2>
        <p className="mt-3 flex items-start gap-2.5 text-[17px] font-semibold leading-snug text-gray-900 md:text-[19px]">
          <span aria-hidden className={cn('mt-[7px] h-2.5 w-2.5 shrink-0 rounded-full', DOT[advice.level])} />
          {advice.title}
        </p>

        {r.ads > 0 && (
          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: 'De tu ganancia', value: r.adsOfGross !== null ? percent(r.adsOfGross) : '—', note: `${usd(r.ads)} en publicidad` },
              { label: 'De lo vendido', value: r.adsOfRevenue !== null ? percent(r.adsOfRevenue) : '—', note: r.revenue > 0 ? `sobre ${usd(r.revenue)}` : 'Sin ventas cargadas' },
              {
                label: 'Vendido por cada dólar de publicidad',
                value: r.salesPerAdDollar !== null && r.revenue > 0 ? times(r.salesPerAdDollar) : '—',
                note: r.breakEvenSalesPerAdDollar !== null ? `Para no perder: más de ${times(r.breakEvenSalesPerAdDollar)}` : 'Sin ganancia en las ventas',
              },
            ].map((t) => (
              <div key={t.label} className="min-w-0 rounded-[14px] bg-[#f5f5f7] px-4 py-3">
                <dt className="text-[13px] text-gray-500">{t.label}</dt>
                <dd className="mt-0.5 truncate text-[22px] font-semibold tabular-nums tracking-[-0.02em] text-gray-900">{t.value}</dd>
                <dd className="mt-0.5 text-[12px] leading-snug text-gray-500">{t.note}</dd>
              </div>
            ))}
          </dl>
        )}

        <h3 className="mt-5 text-sm font-medium text-gray-900">Qué te recomiendo</h3>
        <ul className="mt-2 space-y-2 text-[15px] leading-snug text-gray-700">
          {advice.steps.map((s) => (
            <li key={s} className="flex gap-2.5">
              <span aria-hidden className="mt-[9px] h-1 w-1 shrink-0 rounded-full bg-gray-400" />
              <span>{s}</span>
            </li>
          ))}
        </ul>

        <p className="mt-5 border-t border-gray-100 pt-4 text-[13px] leading-relaxed text-gray-500">
          Cómo se mide: no hay un porcentaje oficial, lo que podés gastar depende de tu margen. Este panel considera holgado hasta el {percent(AD_SHARE_LIMITS.ok)} de la ganancia de
          las ventas, para cuidar hasta el {percent(AD_SHARE_LIMITS.watch)} y alto por encima; es un criterio práctico, no una norma. Como referencia general, en tiendas online de
          marca propia se considera sano vender entre US$ {GENERAL_SALES_PER_AD_DOLLAR.low} y US$ {GENERAL_SALES_PER_AD_DOLLAR.high} por cada dólar de publicidad; con margen de
          reventa hace falta más. Se cuentan todas las ventas del período, no solo las que llegaron por anuncios: el detalle por anuncio está en Meta.
        </p>
      </section>

      {/* En qué se fue */}
      {summary.byCategory.length > 0 && (
        <section aria-labelledby="gastos-tipos" className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <h2 id="gastos-tipos" className="px-5 pt-5 text-[17px] font-semibold text-gray-900 md:px-6 md:pt-6">
            En qué se fue
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-gray-50 text-left text-[12px] text-gray-500">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium md:px-6">Tipo</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Importe</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">De lo vendido</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium md:px-6">De la ganancia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {summary.byCategory.map((c) => (
                  <tr key={c.category}>
                    <th scope="row" className="px-5 py-3 text-left font-normal text-gray-900 md:px-6">{CATEGORY_LABELS[c.category]}</th>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-gray-900">{usd(c.total)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-gray-600">{r.revenue > 0 ? percent(c.total / r.revenue) : '—'}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-gray-600 md:px-6">{r.gross > 0 ? percent(c.total / r.gross) : '—'}</td>
                  </tr>
                ))}
                <tr className="bg-gray-50">
                  <th scope="row" className="px-5 py-3 text-left font-semibold text-gray-900 md:px-6">Total</th>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-gray-900">{usd(summary.total)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-gray-900">{r.revenue > 0 ? percent(summary.total / r.revenue) : '—'}</td>
                  <td className="whitespace-nowrap px-5 py-3 text-right font-semibold text-gray-900 md:px-6">{r.expensesOfGross !== null ? percent(r.expensesOfGross) : '—'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Gastos cargados */}
      <section aria-labelledby="gastos-lista">
        <div className="flex items-center justify-between gap-3">
          <h2 id="gastos-lista" className="text-[17px] font-semibold text-gray-900">
            Gastos cargados
          </h2>
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-gray-900 px-5 text-[15px] font-medium text-white transition-[transform,opacity] duration-150 active:scale-[0.97]"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Cargar gasto
          </button>
        </div>

        {expenses.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-gray-200 bg-white p-8 text-center">
            <p className="text-[15px] font-medium text-gray-900">No hay gastos cargados en este período</p>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-gray-500">Cargá lo que pagaste de publicidad, impuestos, comisiones y demás para ver cuánto te queda de verdad.</p>
          </div>
        ) : (
          <>
            {/* Escritorio: tabla */}
            <div className="mt-3 hidden overflow-hidden rounded-2xl border border-gray-200 bg-white md:block">
              <table className="w-full text-sm tabular-nums">
                <thead className="bg-gray-50 text-left text-[12px] text-gray-500">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-medium">Fecha</th>
                    <th scope="col" className="px-4 py-3 font-medium">Tipo</th>
                    <th scope="col" className="px-4 py-3 font-medium">Detalle</th>
                    <th scope="col" className="px-4 py-3 text-right font-medium">Importe</th>
                    <th scope="col" className="px-4 py-3"><span className="sr-only">Acciones</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {expenses.map((e) => (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-900">{formatDay(e.spent_on)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-gray-600">{CATEGORY_LABELS[e.category] ?? e.category}</td>
                      <td className="max-w-[320px] px-4 py-3 text-gray-900">
                        <span className="line-clamp-2">{e.description}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-gray-900">
                        {usd(Number(e.amount_usd))}
                        {e.amount_ars != null && <span className="block text-[12px] font-normal text-gray-500">$ {Number(e.amount_ars).toLocaleString('es-AR')} a {Number(e.dollar_rate).toLocaleString('es-AR')}</span>}
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 text-right">
                        <button type="button" onClick={() => onEdit(e)} aria-label={`Corregir el gasto ${e.description}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-900">
                          <Pencil className="h-4 w-4" aria-hidden />
                        </button>
                        <button type="button" onClick={() => onRemove(e)} aria-label={`Borrar el gasto ${e.description}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600">
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Celular: una tarjeta por gasto */}
            <ul className="mt-3 space-y-3 md:hidden">
              {expenses.map((e) => (
                <li key={e.id} className="rounded-2xl border border-gray-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="line-clamp-2 text-[15px] font-medium text-gray-900">{e.description}</p>
                      <p className="mt-0.5 text-[13px] text-gray-500">
                        {formatDay(e.spent_on)} · {CATEGORY_LABELS[e.category] ?? e.category}
                      </p>
                    </div>
                    <div className="-mr-2 -mt-2 flex shrink-0">
                      <button type="button" onClick={() => onEdit(e)} aria-label={`Corregir el gasto ${e.description}`} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-gray-400 active:bg-gray-100 active:text-gray-900">
                        <Pencil className="h-4 w-4" aria-hidden />
                      </button>
                      <button type="button" onClick={() => onRemove(e)} aria-label={`Borrar el gasto ${e.description}`} className="inline-flex h-11 w-11 items-center justify-center rounded-full text-gray-400 active:bg-red-50 active:text-red-600">
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-[17px] font-semibold tabular-nums text-gray-900">
                    {usd(Number(e.amount_usd))}
                    {e.amount_ars != null && <span className="ml-2 text-[13px] font-normal text-gray-500">$ {Number(e.amount_ars).toLocaleString('es-AR')} a {Number(e.dollar_rate).toLocaleString('es-AR')}</span>}
                  </p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

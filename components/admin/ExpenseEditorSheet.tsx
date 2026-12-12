"use client";
import { useEffect, useId, useMemo, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { cn } from '@/lib/utils';
import { todayAR, usd } from '@/lib/sales';
import {
  CATEGORY_HINTS, CATEGORY_LABELS, EXPENSE_CATEGORIES, emptyExpenseForm, expenseErrors, expenseFormOf, expensePayload, expenseUsd,
  type Expense, type ExpenseCurrency, type ExpenseField, type ExpenseForm,
} from '@/lib/expenses';

/**
 * Carga y corrección de un gasto (publicidad, impuestos, comisiones…). Se
 * guarda en dólares; si se pagó en pesos se convierte con el dólar oficial del
 * momento, que viene cargado y se puede cambiar por el del día del gasto.
 */

const inputClass =
  'h-12 w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 text-[16px] text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none aria-[invalid=true]:border-red-500';

/** null = cerrado; 'new' = gasto nuevo; un gasto = corregirlo */
export type ExpenseEditorTarget = 'new' | Expense | null;

const CURRENCY_LABELS: Record<ExpenseCurrency, string> = { usd: 'Dólares', ars: 'Pesos' };

export function ExpenseEditorSheet({ target, onClose, onSaved }: { target: ExpenseEditorTarget; onClose: () => void; onSaved: (expense: Expense, created: boolean) => void }) {
  const id = useId();
  const supabase = useMemo(() => createBrowserClient(), []);
  const [form, setForm] = useState<ExpenseForm>(() => emptyExpenseForm(todayAR()));
  const [errors, setErrors] = useState<Partial<Record<ExpenseField, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Dólar oficial de hoy, para proponerlo cuando el gasto es en pesos */
  const [officialRate, setOfficialRate] = useState<number | null>(null);

  // Mientras la hoja se cierra sigue mostrando lo que tenía abierto
  const [shown, setShown] = useState<ExpenseEditorTarget>(target);
  useEffect(() => {
    if (target) setShown(target);
  }, [target]);
  const current = target ?? shown;
  const editing = current && current !== 'new' ? current : null;

  const key = target === 'new' ? 'new' : (target?.id ?? null);
  useEffect(() => {
    if (!key) return;
    setForm(editing ? expenseFormOf(editing) : emptyExpenseForm(todayAR(), officialRate));
    setErrors({});
    setFailure(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // La cotización se pide una vez, al abrir por primera vez
  useEffect(() => {
    if (!target || officialRate !== null) return;
    let cancelled = false;
    fetch('/api/dollar-rate')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        // El valor de emergencia de la API (cuando fallan las fuentes) no es una cotización real
        if (cancelled || !d || d.source === 'default' || !(Number(d.rate) > 0)) return;
        const rate = Number(d.rate);
        setOfficialRate(rate);
        setForm((f) => (f.rate.trim() ? f : { ...f, rate: String(rate) }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [target, officialRate]);

  const set = (patch: Partial<ExpenseForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    // El aviso de un campo se va apenas se lo corrige
    setErrors((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(patch)) delete next[k as ExpenseField];
      if ('currency' in patch) {
        delete next.amount;
        delete next.rate;
      }
      return next;
    });
  };

  const inUsd = expenseUsd(form);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!target || saving) return;
    const found = expenseErrors(form, todayAR());
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const payload = expensePayload(form);
      const { data, error } = editing
        ? await supabase.from('expenses').update(payload).eq('id', editing.id).select().single()
        : await supabase.from('expenses').insert(payload).select().single();
      if (error || !data) {
        const text = `${error?.message ?? ''} ${error?.details ?? ''}`;
        if (error?.code === 'PGRST205' || error?.code === '42P01' || /schema cache|does not exist/i.test(text))
          setFailure('Falta un paso para cargar gastos: entrá a Supabase → SQL Editor, pegá supabase/migration-gastos.sql, tocá Run y volvé a guardar.');
        else setFailure(`No se pudo guardar el gasto${error?.message ? `: ${error.message}` : '.'}`);
        return;
      }
      onSaved(data as Expense, !editing);
    } catch {
      setFailure('Sin conexión. Probá de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const Err = ({ field }: { field: ExpenseField }) =>
    errors[field] ? (
      <p id={`${id}-${field}-error`} className="mt-1.5 text-[13px] text-red-600">
        {errors[field]}
      </p>
    ) : null;

  return (
    <Sheet open={Boolean(target)} onClose={onClose} labelledBy={`${id}-title`} size="lg">
      <form onSubmit={submit} noValidate>
        <SheetHandleArea className="px-6 pt-4 sm:px-8 sm:pt-8">
          <h2 id={`${id}-title`} className="pr-10 text-[22px] sm:text-[26px] font-semibold leading-tight tracking-[-0.015em]">
            {editing ? 'Corregir gasto' : 'Cargar gasto'}
          </h2>
          <p className="mt-1.5 text-[15px] leading-snug text-gray-500">Publicidad, impuestos y todo lo que pagás para vender, además de la mercadería.</p>
        </SheetHandleArea>

        <div className="space-y-5 px-6 pb-2 pt-5 sm:px-8 sm:pb-8">
          {/* Tipo */}
          <fieldset>
            <legend className="text-sm font-medium text-gray-900">Tipo de gasto</legend>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-describedby={errors.category ? `${id}-category-error` : undefined}>
              {EXPENSE_CATEGORIES.map((c) => {
                const on = form.category === c;
                return (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => set({ category: c })}
                    className={cn(
                      'min-h-[44px] rounded-full border px-4 text-[15px] transition-[background-color,border-color,color] duration-150',
                      on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-900 hover:border-gray-500',
                      errors.category && !on && 'border-red-500'
                    )}
                  >
                    {CATEGORY_LABELS[c]}
                  </button>
                );
              })}
            </div>
            <Err field="category" />
          </fieldset>

          {/* Detalle y fecha */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,1fr)_190px]">
            <div>
              <label htmlFor={`${id}-detalle`} className="text-sm font-medium text-gray-900">
                En qué se gastó
              </label>
              <input
                id={`${id}-detalle`}
                value={form.description}
                maxLength={160}
                onChange={(e) => set({ description: e.target.value })}
                placeholder={form.category ? `Ej.: ${CATEGORY_HINTS[form.category].split(',')[0]}` : 'Ej.: Anuncios de Meta de diciembre'}
                aria-invalid={Boolean(errors.description)}
                aria-describedby={errors.description ? `${id}-description-error` : undefined}
                className={cn(inputClass, 'mt-2')}
              />
              {form.category && !errors.description && <p className="mt-1.5 text-[13px] text-gray-500">{CATEGORY_HINTS[form.category]}.</p>}
              <Err field="description" />
            </div>
            <div>
              <label htmlFor={`${id}-fecha`} className="text-sm font-medium text-gray-900">
                Fecha
              </label>
              <input
                id={`${id}-fecha`}
                type="date"
                value={form.spentOn}
                max={todayAR()}
                onChange={(e) => set({ spentOn: e.target.value })}
                aria-invalid={Boolean(errors.spentOn)}
                aria-describedby={errors.spentOn ? `${id}-spentOn-error` : undefined}
                className={cn(inputClass, 'mt-2')}
              />
              <Err field="spentOn" />
            </div>
          </div>

          {/* Moneda e importe */}
          <fieldset>
            <legend className="text-sm font-medium text-gray-900">¿En qué moneda lo pagaste?</legend>
            <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup">
              {(Object.keys(CURRENCY_LABELS) as ExpenseCurrency[]).map((c) => {
                const on = form.currency === c;
                return (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => set({ currency: c, ...(c === 'ars' && !form.rate.trim() && officialRate ? { rate: String(officialRate) } : {}) })}
                    className={cn(
                      'h-12 rounded-xl border text-[15px] transition-[background-color,border-color,color] duration-150',
                      on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-900 hover:border-gray-500'
                    )}
                  >
                    {CURRENCY_LABELS[c]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className={cn('grid grid-cols-1 gap-5', form.currency === 'ars' && 'sm:grid-cols-2')}>
            <div>
              <label htmlFor={`${id}-importe`} className="text-sm font-medium text-gray-900">
                {form.currency === 'ars' ? 'Cuánto pagaste (pesos)' : 'Cuánto pagaste (USD)'}
              </label>
              <input
                id={`${id}-importe`}
                inputMode="decimal"
                value={form.amount}
                onChange={(e) => set({ amount: e.target.value })}
                placeholder={form.currency === 'ars' ? 'Ej.: 150.000' : 'Ej.: 100'}
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? `${id}-amount-error` : undefined}
                className={cn(inputClass, 'mt-2 tabular-nums')}
              />
              <Err field="amount" />
            </div>
            {form.currency === 'ars' && (
              <div>
                <label htmlFor={`${id}-dolar`} className="text-sm font-medium text-gray-900">
                  Dólar de ese día (pesos)
                </label>
                <input
                  id={`${id}-dolar`}
                  inputMode="decimal"
                  value={form.rate}
                  onChange={(e) => set({ rate: e.target.value })}
                  placeholder="Ej.: 1.450"
                  aria-invalid={Boolean(errors.rate)}
                  aria-describedby={errors.rate ? `${id}-rate-error` : undefined}
                  className={cn(inputClass, 'mt-2 tabular-nums')}
                />
                {!errors.rate && (
                  <p className="mt-1.5 text-[13px] text-gray-500">
                    {officialRate ? `Viene cargado el oficial de hoy (${officialRate.toLocaleString('es-AR')}). Cambialo si el gasto es de otro día.` : 'Poné a cuánto estaba el dólar cuando lo pagaste.'}
                  </p>
                )}
                <Err field="rate" />
              </div>
            )}
          </div>

          {form.currency === 'ars' && (
            <div className="rounded-[14px] bg-[#f5f5f7] px-4 py-3">
              <p className="text-[13px] text-gray-500">Queda cargado como</p>
              <p className="mt-0.5 text-[22px] font-semibold tabular-nums tracking-[-0.02em] text-gray-900">{inUsd !== null ? usd(inUsd) : '—'}</p>
            </div>
          )}

          {failure && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[14px] leading-snug text-red-700">
              {failure}
            </p>
          )}

          <div className="flex flex-col gap-1 sm:flex-row-reverse sm:gap-3">
            <button type="submit" disabled={saving} className="btn-apple w-full sm:w-auto sm:min-w-[200px] disabled:opacity-60">
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Guardar gasto'}
            </button>
            <button type="button" onClick={onClose} className="min-h-[44px] w-full rounded-full px-5 text-[16px] text-primary sm:w-auto">
              Cancelar
            </button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}

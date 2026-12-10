"use client";
import { useEffect, useId, useMemo, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { cn } from '@/lib/utils';
import {
  CHANNEL_LABELS, emptySaleEditForm, percent, saleEditErrors, saleEditFormOf, saleEditPayload, saleKind, saleProfit, todayAR, usd,
  type Sale, type SaleChannel, type SaleEditField, type SaleEditForm,
} from '@/lib/sales';

/**
 * Carga a mano de una venta por encargo (un producto que no está en la web) y
 * corrección de cualquier venta ya cargada. Las dos escriben directo en la
 * planilla (tabla `sales`): la lista, la vista previa y el Excel salen de ahí,
 * así que se actualizan solos. Ninguna de las dos toca el stock.
 */

const inputClass =
  'h-12 w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 text-[16px] text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none aria-[invalid=true]:border-red-500';

/** null = cerrado; 'new' = encargo nuevo; una venta = corregirla */
export type SaleEditorTarget = 'new' | Sale | null;

export function SaleEditorSheet({ target, onClose, onSaved }: { target: SaleEditorTarget; onClose: () => void; onSaved: (sale: Sale, created: boolean) => void }) {
  const id = useId();
  const supabase = useMemo(() => createBrowserClient(), []);
  const [form, setForm] = useState<SaleEditForm>(() => emptySaleEditForm(todayAR()));
  const [errors, setErrors] = useState<Partial<Record<SaleEditField, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Mientras la hoja se cierra sigue mostrando lo que tenía abierto
  const [shown, setShown] = useState<SaleEditorTarget>(target);
  useEffect(() => {
    if (target) setShown(target);
  }, [target]);
  const current = target ?? shown;
  const editing = current && current !== 'new' ? current : null;
  // Depende de qué se abre, no del objeto: si la página de atrás se vuelve a
  // dibujar, lo que se estaba escribiendo no se pierde
  const key = target === 'new' ? 'new' : (target?.id ?? null);
  useEffect(() => {
    if (!key) return;
    setForm(editing ? saleEditFormOf(editing) : emptySaleEditForm(todayAR()));
    setErrors({});
    setFailure(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = (patch: Partial<SaleEditForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    // El aviso de un campo se va apenas se lo corrige, sin esperar a guardar de nuevo
    setErrors((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(patch)) delete next[k as SaleEditField];
      return next;
    });
  };
  const result = saleProfit(form.cost, form.price);
  const encargo = editing ? saleKind(editing) === 'encargo' : true;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!target || saving) return;
    const found = saleEditErrors(form, todayAR());
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const payload = saleEditPayload(form);
      const { data, error } = editing
        ? await supabase.from('sales').update(payload).eq('id', editing.id).select().single()
        : await supabase.from('sales').insert({ ...payload, kind: 'encargo', product_id: null, stock_discounted: false }).select().single();
      if (error || !data) {
        const text = `${error?.message ?? ''} ${error?.details ?? ''}`;
        // Sin la columna "kind" no se puede distinguir un encargo: no se guarda a medias
        if (!editing && (error?.code === 'PGRST204' || error?.code === '42703' || /kind/i.test(text)))
          setFailure('Falta un paso para cargar encargos: entrá a Supabase → SQL Editor, pegá supabase/migration-ventas-encargo.sql, tocá Run y volvé a guardar.');
        else setFailure(`No se pudo guardar la venta${error?.message ? `: ${error.message}` : '.'}`);
        return;
      }
      onSaved(data as Sale, !editing);
    } catch {
      setFailure('Sin conexión. Probá de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const Err = ({ field }: { field: SaleEditField }) =>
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
            {editing ? 'Corregir venta' : 'Cargar venta por encargo'}
          </h2>
          <p className="mt-1.5 text-[15px] leading-snug text-gray-500">
            {editing
              ? `${encargo ? 'Venta por encargo' : 'Venta de stock'}. Lo que cambies se ve en la planilla y en el Excel.`
              : 'Para lo que vendiste por pedido y no está publicado en la web.'}
          </p>
        </SheetHandleArea>

        <div className="space-y-5 px-6 pb-2 pt-5 sm:px-8 sm:pb-8">
          {/* Producto y talle */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,1fr)_150px]">
            <div>
              <label htmlFor={`${id}-producto`} className="text-sm font-medium text-gray-900">
                Producto
              </label>
              <input
                id={`${id}-producto`}
                value={form.title}
                maxLength={160}
                onChange={(e) => set({ title: e.target.value })}
                placeholder='Ej.: Nike SB Dunk Low "Panda"'
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? `${id}-title-error` : undefined}
                className={cn(inputClass, 'mt-2')}
              />
              <Err field="title" />
            </div>
            <div>
              <label htmlFor={`${id}-talle`} className="text-sm font-medium text-gray-900">
                Talle <span className="font-normal text-gray-500">(si tiene)</span>
              </label>
              <input id={`${id}-talle`} value={form.size} maxLength={30} onChange={(e) => set({ size: e.target.value })} placeholder="Ej.: 9.5" className={cn(inputClass, 'mt-2')} />
            </div>
          </div>

          {/* Fecha y canal */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-fecha`} className="text-sm font-medium text-gray-900">
                Fecha de venta
              </label>
              <input
                id={`${id}-fecha`}
                type="date"
                value={form.soldOn}
                max={todayAR()}
                onChange={(e) => set({ soldOn: e.target.value })}
                aria-invalid={Boolean(errors.soldOn)}
                aria-describedby={errors.soldOn ? `${id}-soldOn-error` : undefined}
                className={cn(inputClass, 'mt-2')}
              />
              <Err field="soldOn" />
            </div>
            <fieldset>
              <legend className="text-sm font-medium text-gray-900">¿Cómo se vendió?</legend>
              <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-describedby={errors.channel ? `${id}-channel-error` : undefined}>
                {(Object.keys(CHANNEL_LABELS) as SaleChannel[]).map((c) => {
                  const on = form.channel === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => set({ channel: c })}
                      className={cn(
                        'h-12 rounded-xl border text-[15px] transition-[background-color,border-color,color] duration-150',
                        on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-900 hover:border-gray-500',
                        errors.channel && !on && 'border-red-500'
                      )}
                    >
                      {CHANNEL_LABELS[c]}
                    </button>
                  );
                })}
              </div>
              <Err field="channel" />
            </fieldset>
          </div>

          {/* Importes */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-costo`} className="text-sm font-medium text-gray-900">
                Cuánto te costó (USD)
              </label>
              <input
                id={`${id}-costo`}
                inputMode="decimal"
                value={form.cost}
                onChange={(e) => set({ cost: e.target.value })}
                placeholder="Ej.: 180"
                aria-invalid={Boolean(errors.cost)}
                aria-describedby={errors.cost ? `${id}-cost-error` : undefined}
                className={cn(inputClass, 'mt-2 tabular-nums')}
              />
              <Err field="cost" />
            </div>
            <div>
              <label htmlFor={`${id}-precio`} className="text-sm font-medium text-gray-900">
                A cuánto lo vendiste (USD)
              </label>
              <input
                id={`${id}-precio`}
                inputMode="decimal"
                value={form.price}
                onChange={(e) => set({ price: e.target.value })}
                placeholder="Ej.: 260"
                aria-invalid={Boolean(errors.price)}
                aria-describedby={errors.price ? `${id}-price-error` : undefined}
                className={cn(inputClass, 'mt-2 tabular-nums')}
              />
              <Err field="price" />
            </div>
          </div>

          {/* Ganancia: se calcula sola */}
          <div className="rounded-[14px] bg-[#f5f5f7] px-4 py-3">
            <p className="text-[13px] text-gray-500">Ganancia</p>
            <p className={cn('mt-0.5 text-[22px] font-semibold tabular-nums tracking-[-0.02em]', result && result.profit < 0 ? 'text-red-600' : 'text-gray-900')}>
              {result ? usd(result.profit) : '—'}
              {result && <span className="ml-2 text-[15px] font-normal text-gray-500">{percent(result.margin)} de lo vendido</span>}
            </p>
            {result && result.profit < 0 && <p className="mt-1 text-[13px] text-red-600">Lo vendiste por debajo del costo.</p>}
          </div>

          <div>
            <label htmlFor={`${id}-nota`} className="text-sm font-medium text-gray-900">
              Nota (opcional)
            </label>
            <input
              id={`${id}-nota`}
              value={form.note}
              maxLength={200}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="Ej.: seña del 50%, cliente de Instagram"
              className={cn(inputClass, 'mt-2')}
            />
          </div>

          {failure && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[14px] leading-snug text-red-700">
              {failure}
            </p>
          )}

          <p className="text-[13px] leading-snug text-gray-500">
            {editing
              ? 'Corregir una venta no cambia el stock: si hay que devolver o descontar una unidad, hacelo en el producto.'
              : 'Cada venta es una unidad: si fueron dos pares, cargala dos veces. No toca el stock de la web.'}
          </p>

          <div className="flex flex-col gap-1 sm:flex-row-reverse sm:gap-3">
            <button type="submit" disabled={saving} className="btn-apple w-full sm:w-auto sm:min-w-[200px] disabled:opacity-60">
              {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Guardar venta'}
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

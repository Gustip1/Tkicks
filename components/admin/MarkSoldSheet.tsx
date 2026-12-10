"use client";
import { useEffect, useId, useMemo, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { cn } from '@/lib/utils';
import { CHANNEL_LABELS, percent, saleErrors, saleProfit, todayAR, usd, amount, type Sale, type SaleChannel, type SaleField, type SaleForm } from '@/lib/sales';

/**
 * "Marcar como vendido": carga una venta en la planilla (lib/sales.ts) y, si
 * corresponde, descuenta una unidad del talle. Todos los datos son
 * obligatorios; el costo y el precio vienen cargados del producto y se pueden
 * corregir (un descuento en el mostrador, por ejemplo).
 */

const inputClass =
  'h-12 w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 text-[16px] text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none aria-[invalid=true]:border-red-500';

type Variant = { size: string; stock: number };

export function MarkSoldSheet({
  product,
  cost,
  initialSize,
  onClose,
  onSaved,
}: {
  /** El producto a marcar; null = cerrado */
  product: { id: string; title: string; price: number; sale_price?: number | string | null } | null;
  /** Costo cargado del producto, si hay */
  cost: number | null;
  /** Talle ya elegido (cuando se abre desde la fila de un talle, dentro del producto) */
  initialSize?: string | null;
  onClose: () => void;
  onSaved: (sale: Sale) => void;
}) {
  const id = useId();
  const supabase = useMemo(() => createBrowserClient(), []);
  const [variants, setVariants] = useState<Variant[] | null>(null);
  const [form, setForm] = useState<SaleForm>({ size: '', soldOn: todayAR(), channel: '', cost: '', price: '', note: '', discountStock: true });
  const [errors, setErrors] = useState<Partial<Record<SaleField, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Al abrir: formulario limpio con lo que ya se sabe del producto, y sus talles.
  // Depende del producto que se abre, no del objeto: si la página de atrás se
  // vuelve a dibujar, lo que se estaba escribiendo no se pierde.
  const productId = product?.id ?? null;
  useEffect(() => {
    if (!product) return;
    const sale = product.sale_price != null && Number(product.sale_price) > 0 ? Number(product.sale_price) : Number(product.price);
    setForm({ size: '', soldOn: todayAR(), channel: '', cost: cost ? String(cost) : '', price: sale ? String(sale) : '', note: '', discountStock: true });
    setErrors({});
    setFailure(null);
    setVariants(null);
    let cancelled = false;
    supabase
      .from('product_variants')
      .select('size, stock')
      .eq('product_id', product.id)
      .order('size', { ascending: true })
      .then(({ data }) => {
        if (cancelled) return;
        const list = ((data ?? []) as Variant[]).filter((v) => String(v.size ?? '').trim() !== '');
        setVariants(list);
        const inStock = list.filter((v) => Number(v.stock) > 0);
        // El talle desde el que se abrió; si no, un solo talle (o uno solo con stock) viene elegido
        const asked = initialSize ? list.find((v) => v.size === initialSize) : null;
        const only = asked ?? (list.length === 1 ? list[0] : inStock.length === 1 ? inStock[0] : null);
        if (only) setForm((f) => ({ ...f, size: only.size, discountStock: Number(only.stock) > 0 }));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, initialSize, supabase]);

  const set = (patch: Partial<SaleForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    // El aviso de un campo se va apenas se lo corrige, sin esperar a guardar de nuevo
    setErrors((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(patch)) delete next[k as SaleField];
      return next;
    });
  };
  const sizes = (variants ?? []).map((v) => v.size);
  const stockOf = (size: string) => Number(variants?.find((v) => v.size === size)?.stock ?? 0);
  const hasStock = form.size ? stockOf(form.size) > 0 : false;
  const result = saleProfit(form.cost, form.price);
  // Qué queda después de esta venta: el dueño tiene que verlo antes de guardar
  const discounting = sizes.length > 0 && Boolean(form.size) && hasStock && form.discountStock;
  const leftInSize = form.size ? stockOf(form.size) - (discounting ? 1 : 0) : 0;
  const leftInProduct = (variants ?? []).reduce((sum, v) => sum + Number(v.stock || 0), 0) - (discounting ? 1 : 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Dentro del producto esta hoja vive adentro del formulario de edición: sin
    // esto, guardar la venta también guardaba el producto y pisaba el stock
    // recién descontado con el número viejo
    e.stopPropagation();
    if (!product || saving || variants === null) return;
    const found = saleErrors(form, { sizes, today: todayAR() });
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('register_sale', {
        p_product_id: product.id,
        p_size: form.size || null,
        p_sold_on: form.soldOn,
        p_channel: form.channel,
        p_cost_usd: amount(form.cost),
        p_price_usd: amount(form.price),
        p_note: form.note.trim().slice(0, 200) || null,
        p_discount_stock: sizes.length > 0 && form.discountStock && hasStock,
      });
      if (error) {
        const text = `${error.message ?? ''} ${error.details ?? ''}`;
        if (/SIN_STOCK/.test(text)) setFailure('Ese talle ya no tiene stock. Destildá "Descontar del stock" y guardá de nuevo.');
        else if (error.code === 'PGRST202' || /register_sale|schema cache/i.test(text))
          setFailure('Falta preparar la planilla: corré supabase/migration-ventas.sql en Supabase (SQL Editor) y volvé a guardar.');
        else setFailure(`No se pudo guardar la venta: ${error.message}`);
        return;
      }
      onSaved(data as Sale);
    } catch {
      setFailure('Sin conexión. Probá de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const Err = ({ field }: { field: SaleField }) =>
    errors[field] ? (
      <p id={`${id}-${field}-error`} className="mt-1.5 text-[13px] text-red-600">
        {errors[field]}
      </p>
    ) : null;

  return (
    <Sheet open={Boolean(product)} onClose={onClose} labelledBy={`${id}-title`} size="lg">
      <form onSubmit={submit} noValidate>
        <SheetHandleArea className="px-6 pt-4 sm:px-8 sm:pt-8">
          <h2 id={`${id}-title`} className="pr-10 text-[22px] sm:text-[26px] font-semibold leading-tight tracking-[-0.015em]">
            Marcar como vendido
          </h2>
          <p className="mt-1.5 line-clamp-2 text-[15px] leading-snug text-gray-500">{product?.title}</p>
        </SheetHandleArea>

        <div className="space-y-5 px-6 pb-2 pt-5 sm:px-8 sm:pb-8">
          {/* Talle */}
          {variants === null ? (
            <div className="h-12 animate-pulse rounded-xl bg-gray-100" aria-label="Cargando talles" />
          ) : sizes.length > 0 ? (
            <fieldset>
              <legend className="text-sm font-medium text-gray-900">Talle vendido</legend>
              <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-describedby={errors.size ? `${id}-size-error` : undefined}>
                {variants.map((v) => {
                  const on = form.size === v.size;
                  return (
                    <button
                      key={v.size}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => set({ size: v.size, discountStock: Number(v.stock) > 0 })}
                      className={cn(
                        'min-h-[44px] rounded-full border px-4 text-[15px] transition-[background-color,border-color,color] duration-150',
                        on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-900 hover:border-gray-500'
                      )}
                    >
                      {v.size}
                      <span className={cn('ml-1.5 text-[13px]', on ? 'text-white/70' : 'text-gray-500')}>
                        {Number(v.stock) > 0 ? `${v.stock} en stock` : 'sin stock'}
                      </span>
                    </button>
                  );
                })}
              </div>
              <Err field="size" />
            </fieldset>
          ) : null}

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
                placeholder="Ej.: 200"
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
                placeholder="Ej.: 325"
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

          {/* Stock */}
          {sizes.length > 0 && form.size && (
            <label className={cn('flex items-start gap-3 text-[15px]', hasStock ? 'text-gray-900' : 'text-gray-500')}>
              <input
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0 accent-gray-900"
                checked={hasStock && form.discountStock}
                disabled={!hasStock}
                onChange={(e) => set({ discountStock: e.target.checked })}
              />
              <span>
                Descontar una unidad del stock del talle {form.size}
                <span className="block text-[13px] text-gray-500">
                  {hasStock
                    ? 'Destildalo si fue una compra hecha en la web: ese pedido ya descontó el stock.'
                    : 'Ese talle ya está sin stock (por ejemplo, por un pedido de la web): no hay nada que descontar.'}
                </span>
                {discounting && (
                  <span className="mt-1 block text-[13px] font-medium text-gray-900">
                    {leftInSize > 0
                      ? `Después de esta venta ${leftInSize === 1 ? 'queda 1 unidad' : `quedan ${leftInSize} unidades`} del talle ${form.size}.`
                      : leftInProduct > 0
                        ? `El talle ${form.size} queda sin stock; el producto sigue a la venta con los otros talles.`
                        : 'Era la última unidad: el producto queda agotado en la web.'}
                  </span>
                )}
              </span>
            </label>
          )}

          <div>
            <label htmlFor={`${id}-nota`} className="text-sm font-medium text-gray-900">
              Nota (opcional)
            </label>
            <input
              id={`${id}-nota`}
              value={form.note}
              maxLength={200}
              onChange={(e) => set({ note: e.target.value })}
              placeholder="Ej.: pagó en efectivo, cliente de Instagram"
              className={cn(inputClass, 'mt-2')}
            />
          </div>

          {failure && (
            <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[14px] leading-snug text-red-700">
              {failure}
            </p>
          )}

          <p className="text-[13px] leading-snug text-gray-500">Cada venta es una unidad. Si vendiste dos, cargala dos veces: en la planilla queda una fila por cada una.</p>

          <div className="flex flex-col gap-1 sm:flex-row-reverse sm:gap-3">
            <button type="submit" disabled={saving || variants === null} className="btn-apple w-full sm:w-auto sm:min-w-[200px] disabled:opacity-60">
              {saving ? 'Guardando…' : 'Guardar venta'}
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

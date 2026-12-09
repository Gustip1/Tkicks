"use client";
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createBrowserClient } from '@/lib/supabase/client';
import { MarkSoldSheet } from '@/components/admin/MarkSoldSheet';
import { CHANNEL_LABELS, formatDay, summarizeSales, usd, type Sale } from '@/lib/sales';

/**
 * "Vendido", dentro del producto: una fila por talle con su stock y su botón,
 * porque lo que se vende es una unidad de un talle (un producto puede tener
 * varios talles, o más de una unidad del mismo). Debajo, lo que ya se vendió
 * de este producto.
 *
 * La venta descuenta el stock en la base en el momento. Por eso, si hay
 * cambios de talles sin guardar en el formulario, primero hay que guardarlos:
 * si no, el "Guardar" de después pisaría el stock con el número viejo.
 */
export function ProductSales({
  product,
  variants,
  unsaved,
  cost,
  onSold,
}: {
  product: { id: string; title: string; price: number; sale_price?: number | string | null };
  /** Talles y stock tal como están guardados */
  variants: { size: string; stock: number }[];
  /** Hay cambios de talles o stock sin guardar en el formulario */
  unsaved: boolean;
  cost: number | null;
  /** La venta ya quedó guardada (y el stock descontado, si correspondía) */
  onSold: (sale: Sale) => void;
}) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const [selling, setSelling] = useState<{ size: string | null } | null>(null);
  const [sales, setSales] = useState<Sale[] | null>(null);
  const [ready, setReady] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('sales').select('*').eq('product_id', product.id).order('sold_on', { ascending: false }).order('created_at', { ascending: false }).limit(50);
    setReady(!error);
    setSales(error ? [] : ((data ?? []) as Sale[]));
  }, [supabase, product.id]);

  useEffect(() => {
    load();
  }, [load]);

  const sized = variants.filter((v) => String(v.size ?? '').trim() !== '');
  const total = summarizeSales(sales ?? []);

  return (
    <div>
      <h2 className="font-semibold text-gray-900">Marcar como vendido</h2>
      <p className="mt-1 text-sm text-gray-500">
        Tocá «Vendido» en el talle que se vendió. La venta queda en la planilla y se descuenta una unidad de ese talle.
      </p>

      {!ready ? (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Falta preparar la planilla: corré supabase/migration-ventas.sql en Supabase (SQL Editor).
        </p>
      ) : (
        <>
          {unsaved && (
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Cambiaste talles o stock y todavía no guardaste. Guardá el producto y después marcá la venta.
            </p>
          )}

          {sized.length > 0 ? (
            <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200">
              {sized.map((v) => {
                const stock = Number(v.stock || 0);
                return (
                  <li key={v.size} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium text-gray-900">Talle {v.size}</p>
                      <p className="text-[13px] tabular-nums text-gray-500">
                        {stock > 1 ? `${stock} unidades en stock` : stock === 1 ? '1 unidad en stock' : 'Sin stock: se carga sin descontar'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={unsaved}
                      onClick={() => {
                        setNotice(null);
                        setSelling({ size: v.size });
                      }}
                      className="min-h-[44px] shrink-0 rounded-full border border-gray-300 px-4 text-[15px] text-gray-900 transition-[border-color,opacity] duration-150 hover:border-gray-900 disabled:opacity-40"
                    >
                      Vendido
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <button
              type="button"
              disabled={unsaved}
              onClick={() => {
                setNotice(null);
                setSelling({ size: null });
              }}
              className="mt-4 min-h-[44px] rounded-full border border-gray-300 px-5 text-[15px] text-gray-900 hover:border-gray-900 disabled:opacity-40"
            >
              Marcar como vendido
            </button>
          )}

          {notice && (
            <p role="status" className="mt-3 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
              {notice}
            </p>
          )}

          {/* Lo que ya se vendió de este producto */}
          {sales && sales.length > 0 && (
            <div className="mt-5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-medium text-gray-900">
                  {total.count === 1 ? '1 unidad vendida' : `${total.count} unidades vendidas`} · ganancia {usd(total.profit)}
                </p>
                <Link href="/admin/ventas" className="shrink-0 text-sm font-medium text-blue-600">
                  Ver planilla
                </Link>
              </div>
              <ul className="mt-2 space-y-1.5 text-[13px] tabular-nums text-gray-600">
                {sales.slice(0, 6).map((s) => (
                  <li key={s.id} className="flex flex-wrap gap-x-2">
                    <span className="text-gray-900">{formatDay(s.sold_on)}</span>
                    {s.size && <span>Talle {s.size}</span>}
                    <span>{CHANNEL_LABELS[s.channel] ?? s.channel}</span>
                    <span>vendido a {usd(Number(s.price_usd))}</span>
                    <span>ganancia {usd(Number(s.price_usd) - Number(s.cost_usd))}</span>
                  </li>
                ))}
              </ul>
              {sales.length > 6 && <p className="mt-1.5 text-[13px] text-gray-500">Y {sales.length - 6} más en la planilla.</p>}
            </div>
          )}
        </>
      )}

      <MarkSoldSheet
        product={selling ? product : null}
        cost={cost}
        initialSize={selling?.size ?? null}
        onClose={() => setSelling(null)}
        onSaved={(sale) => {
          setSelling(null);
          setNotice(`Venta cargada${sale.size ? ` del talle ${sale.size}` : ''}${sale.stock_discounted ? ': se descontó una unidad del stock.' : ', sin descontar stock.'}`);
          setSales((list) => [sale, ...(list ?? [])]);
          onSold(sale);
        }}
      />
    </div>
  );
}

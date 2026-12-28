"use client";
import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ExternalLink, Plus } from 'lucide-react';
import { call, primaryButton, secondaryButton, type AdminRaffleRow } from '@/components/admin/raffles/api';
import { ConfirmSheet, PermitWarning } from '@/components/admin/raffles/ConfirmSheet';
import { cn, formatARS } from '@/lib/utils';
import { digitsOf, formatDraw, padNumber, STATUS_LABELS } from '@/lib/raffles/shared';

const STATUS_CLASS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700', active: 'bg-green-100 text-green-800', closed: 'bg-amber-100 text-amber-900', drawn: 'bg-blue-100 text-blue-800', cancelled: 'bg-gray-100 text-gray-700',
};

/**
 * Rifas: el interruptor de la sección, la lista y el botón para armar otra.
 * Con el interruptor apagado (como viene) nadie más que el dueño la ve.
 */
export default function RifasAdminPage() {
  const [state, setState] = useState<{ ready: boolean; visible: boolean; raffles: AdminRaffleRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const r = await call<{ ready: boolean; visible: boolean; raffles: AdminRaffleRow[] }>('/api/admin/raffles');
    if (r.ok) {
      setState(r.data);
      setError(null);
    } else setError(r.error);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const setVisible = async (visible: boolean) => {
    setSaving(true);
    const r = await call<{ visible: boolean }>('/api/admin/raffles', 'PATCH', { visible });
    setSaving(false);
    if (!r.ok) {
      setError(r.error);
      return r.error;
    }
    setError(null);
    setState((s) => s && { ...s, visible });
    setAsking(false);
    return null;
  };

  if (!state)
    return error ? (
      <div className="rounded-2xl bg-gray-100 p-6 text-center">
        <p className="text-[15px] text-gray-900">{error}</p>
        <button type="button" onClick={load} className={cn(secondaryButton, 'mt-4')}>
          Probar de nuevo
        </button>
      </div>
    ) : (
      <div className="space-y-3" aria-busy="true" aria-label="Cargando las rifas">
        <div className="h-24 animate-pulse rounded-2xl bg-gray-100" />
        <div className="h-32 animate-pulse rounded-2xl bg-gray-100" />
      </div>
    );

  if (!state.ready)
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 md:p-6">
        <h2 className="font-semibold text-amber-900">Falta un paso para usar las rifas</h2>
        <p className="mt-2 text-sm leading-relaxed text-amber-900">
          Entrá a Supabase → SQL Editor, pegá el contenido entero de <span className="font-mono">supabase/migration-rifas.sql</span> y tocá Run, sin seleccionar una parte. Es una sola vez; después recargá esta página. Mientras tanto la sección no se ve en la web.
        </p>
      </div>
    );

  const onSale = state.raffles.some((r) => r.status === 'active');

  return (
    <div className="space-y-5">
      {/* Interruptor general */}
      <section className="rounded-2xl border border-gray-200 p-4 md:p-5" aria-labelledby="rifas-interruptor">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="rifas-interruptor" className="text-[17px] font-semibold text-gray-900">
              Mostrar Rifas en la web
            </h2>
            <p className="mt-1 text-[15px] leading-snug text-gray-600">
              {state.visible
                ? onSale
                  ? 'Prendida: se ve en el menú, en la portada y se pueden comprar números.'
                  : 'Prendida, pero no hay ninguna rifa a la venta: no aparece en el menú ni en la portada.'
                : 'Deshabilitada: no está en el menú ni en la portada, y nadie puede comprar. Solo la ves vos.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={state.visible}
            aria-labelledby="rifas-interruptor"
            disabled={saving}
            onClick={() => (state.visible ? void setVisible(false) : setAsking(true))}
            className={cn('hit-44 inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50', state.visible ? 'bg-emerald-500' : 'bg-gray-300')}
          >
            <span className={cn('inline-block h-5 w-5 rounded-full bg-white transition-transform duration-200', state.visible ? 'translate-x-6' : 'translate-x-1')} />
          </button>
        </div>
        <Link href="/rifas" target="_blank" className="mt-3 inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-medium text-primary">
          Ver la sección <ExternalLink className="h-4 w-4" aria-hidden />
        </Link>
      </section>

      {error && (
        <p role="alert" className="text-[15px] font-medium text-red-600">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[17px] font-semibold text-gray-900">{state.raffles.length === 0 ? 'Tus rifas' : `Tus rifas (${state.raffles.length})`}</h2>
        <Link href="/admin/rifas/nueva" className={primaryButton}>
          <Plus className="h-4 w-4" aria-hidden /> Nueva rifa
        </Link>
      </div>

      {state.raffles.length === 0 ? (
        <div className="rounded-2xl bg-gray-100 px-6 py-10 text-center">
          <p className="text-[17px] font-semibold text-gray-900">Todavía no armaste ninguna</p>
          <p className="mx-auto mt-1 max-w-[40ch] text-[15px] leading-snug text-gray-600">Elegís los productos, cuántos números y cuánto sale cada uno. Queda en borrador hasta que la pongas a la venta.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {state.raffles.map((r) => {
            const prizes = [...r.raffle_prizes].sort((a, b) => a.position - b.position);
            return (
              <li key={r.id} className="min-w-0">
                <Link href={`/admin/rifas/${r.id}`} className="block rounded-2xl border border-gray-200 p-4 transition-colors hover:bg-gray-50">
                  <div className="flex items-start gap-3">
                    <div className="flex shrink-0 -space-x-5">
                      {prizes.slice(0, 3).map((p, i) => (
                        <span key={i} className="relative h-14 w-14 overflow-hidden rounded-xl border-2 border-white bg-gray-100">
                          {p.image && <Image src={p.image} alt="" fill sizes="56px" className="object-contain mix-blend-multiply" />}
                        </span>
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[16px] font-semibold leading-snug text-gray-900">{r.title}</p>
                      <p className="mt-0.5 text-[14px] text-gray-600">
                        {formatARS(r.price_ars)} cada número{r.draws_at && r.status !== 'drawn' ? `, sortea el ${formatDraw(r.draws_at)}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-gray-700">
                    <span className={cn('rounded-full px-2.5 py-1 text-[13px] font-semibold', STATUS_CLASS[r.status])}>{STATUS_LABELS[r.status]}</span>
                    <span className="tabular-nums">
                      {r.sold} de {r.total_numbers} pagados
                    </span>
                    <span className="font-semibold tabular-nums text-gray-900">{formatARS(r.collected)}</span>
                    {r.review > 0 && r.status !== 'drawn' && <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[13px] font-semibold text-amber-900">{r.review === 1 ? '1 pago por revisar' : `${r.review} pagos por revisar`}</span>}
                    {r.winner_number !== null && <span className="font-semibold text-gray-900">Salió el {padNumber(r.winner_number, digitsOf({ totalNumbers: r.total_numbers, firstNumber: r.first_number }))}</span>}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmSheet open={asking} title="Mostrar Rifas en la web" action="Mostrar en la web" onClose={() => setAsking(false)} onConfirm={() => setVisible(true)}>
        <p>Cualquiera va a poder ver las rifas que estén a la venta y comprar números.</p>
        <PermitWarning />
      </ConfirmSheet>
    </div>
  );
}

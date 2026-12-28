"use client";
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ExternalLink, FileText, MessageCircle, Pencil, Plus } from 'lucide-react';
import { call, inputClass, primaryButton, secondaryButton, type AdminPurchase, type AdminRaffle } from '@/components/admin/raffles/api';
import { ConfirmSheet, PermitWarning } from '@/components/admin/raffles/ConfirmSheet';
import { LiveDraw } from '@/components/admin/raffles/LiveDraw';
import { ManualSaleSheet, parseNumbers } from '@/components/admin/raffles/ManualSaleSheet';
import { toWhatsAppNumber } from '@/lib/leads';
import { cn, formatARS, sizeLabel } from '@/lib/utils';
import { digitsOf, formatDraw, formatNumbers, isExpired, padNumber, PURCHASE_LABELS, STATUS_LABELS, type PurchaseStatus, type RaffleStatus } from '@/lib/raffles/shared';

type Data = { raffle: AdminRaffle; purchases: AdminPurchase[]; taken: number[] };
type Tab = 'review' | 'paid' | 'pending' | 'old';
type Ask =
  | { kind: 'status'; status: RaffleStatus }
  | { kind: 'delete' }
  | { kind: 'cancel'; purchase: AdminPurchase }
  | { kind: 'numbers'; purchase: AdminPurchase }
  | { kind: 'draw' }
  | null;

const PURCHASE_CLASS: Record<PurchaseStatus, string> = {
  pending: 'bg-gray-100 text-gray-700', review: 'bg-amber-100 text-amber-900', paid: 'bg-green-100 text-green-800', expired: 'bg-gray-100 text-gray-600', cancelled: 'bg-gray-100 text-gray-600',
};

const statusOf = (p: AdminPurchase): PurchaseStatus => (isExpired({ status: p.status, expiresAt: p.expires_at }) ? 'expired' : p.status);

/** Una rifa en el panel: cómo viene, los pagos por revisar y el sorteo */
export default function RifaAdminPage({ params }: { params: { id: string } }) {
  const router = useRouter();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [selling, setSelling] = useState(false);
  const [text, setText] = useState('');
  const [mode, setMode] = useState<'web' | 'manual'>('web');
  const [live, setLive] = useState(false);
  const url = `/api/admin/raffles/${params.id}`;

  const load = useCallback(async () => {
    const r = await call<Data>(url);
    if (r.ok) {
      setData(r.data);
      setError(null);
    } else setError(r.error);
  }, [url]);
  useEffect(() => {
    void load();
    // Entran compras mientras la página está abierta
    const t = setInterval(() => !document.hidden && void load(), 30_000);
    return () => clearInterval(t);
  }, [load]);

  const groups = useMemo(() => {
    const g: Record<Tab, AdminPurchase[]> = { review: [], paid: [], pending: [], old: [] };
    for (const p of data?.purchases ?? []) {
      const s = statusOf(p);
      g[s === 'expired' || s === 'cancelled' ? 'old' : s].push(p);
    }
    return g;
  }, [data]);

  if (!data)
    return error ? (
      <p role="alert" className="text-[15px] text-red-600">
        {error}
      </p>
    ) : (
      <div className="space-y-3" aria-busy="true" aria-label="Cargando la rifa">
        <div className="h-28 animate-pulse rounded-2xl bg-gray-100" />
        <div className="h-48 animate-pulse rounded-2xl bg-gray-100" />
      </div>
    );

  const { raffle } = data;
  const digits = digitsOf({ totalNumbers: raffle.total_numbers, firstNumber: raffle.first_number });
  const pad = (n: number) => padNumber(n, digits);
  const count = (list: AdminPurchase[]) => list.reduce((n, p) => n + p.numbers.length, 0);
  const sum = (list: AdminPurchase[]) => list.reduce((n, p) => n + p.amount_ars, 0);
  const over = raffle.status === 'drawn' || raffle.status === 'cancelled';
  const winner = data.purchases.find((p) => p.id === raffle.winner_purchase_id) ?? null;
  const current: Tab = tab ?? (groups.review.length ? 'review' : 'paid');
  const words = q.trim().toLowerCase();
  const shown = groups[current].filter(
    (p) => !words || p.name.toLowerCase().includes(words) || p.phone.includes(words.replace(/\D/g, '') || '\0') || (/^\d+$/.test(words) && p.numbers.includes(Number(words)))
  );
  const waiting = groups.review.length + groups.pending.length;

  /** Hace algo y vuelve a leer. Devuelve el motivo si falló. */
  const act = async (body: Record<string, unknown>) => {
    const r = await call<{ number?: number }>(url, 'POST', body);
    if (!r.ok) return r.error;
    await load();
    return null;
  };
  const confirm = async (p: AdminPurchase) => {
    setBusy(p.id);
    const problem = await act({ action: 'confirm', purchaseId: p.id });
    setBusy(null);
    setError(problem);
  };
  const open = (next: Ask) => {
    setText('');
    setMode('web');
    setAsk(next);
  };
  const close = () => setAsk(null);
  const run = async (body: Record<string, unknown>) => {
    const problem = await act(body);
    if (!problem) close();
    return problem;
  };
  const wa = (p: AdminPurchase, message: string) => `https://api.whatsapp.com/send?phone=${toWhatsAppNumber(p.phone)}&text=${encodeURIComponent(message)}`;
  const firstName = (p: AdminPurchase) => p.name.split(' ')[0];

  return (
    <div className="space-y-6 pb-8">
      <div>
        <Link href="/admin/rifas" className="inline-flex min-h-[44px] items-center text-[15px] text-gray-600">
          ‹ Rifas
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-gray-900 md:text-[28px]">{raffle.title}</h2>
            <p className="mt-1 text-[15px] text-gray-600">
              {STATUS_LABELS[raffle.status]}. {formatARS(raffle.price_ars)} cada número
              {raffle.draws_at && !over && `. Sortea el ${formatDraw(raffle.draws_at)}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/rifas/${raffle.slug}`} target="_blank" className={secondaryButton}>
              Ver <ExternalLink className="h-4 w-4" aria-hidden />
            </Link>
            {!over && (
              <Link href={`/admin/rifas/${raffle.id}/editar`} className={secondaryButton}>
                <Pencil className="h-4 w-4" aria-hidden /> Editar
              </Link>
            )}
          </div>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-[15px] font-medium text-red-600">
          {error}
        </p>
      )}

      {/* Ganador */}
      {raffle.status === 'drawn' && raffle.winner_number !== null && (
        <section className="rounded-2xl bg-gray-900 p-5 text-white md:p-6" aria-label="Resultado">
          <p className="text-[15px] text-gray-400">Salió el</p>
          <p className="text-[64px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{pad(raffle.winner_number)}</p>
          {winner && (
            <p className="mt-3 text-[17px] leading-snug">
              {winner.name}, por {winner.prize_title}
              {winner.size && `, ${sizeLabel(winner.size).toLowerCase()}`}
            </p>
          )}
          <p className="mt-1 text-[14px] text-gray-400">{raffle.draw_method === 'web' ? 'Lo sorteó la web al azar entre los pagados.' : 'Cargaste vos el número que salió.'} El nombre solo se ve acá.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {winner && (
              <a href={wa(winner, `Hola ${firstName(winner)}! Salió el ${pad(raffle.winner_number)} en la rifa de Tkicks: ganaste ${winner.prize_title}. ¿Coordinamos la entrega?`)} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-medium text-gray-900">
                <MessageCircle className="h-4 w-4" aria-hidden /> Avisarle por WhatsApp
              </a>
            )}
            <button type="button" onClick={() => setLive(true)} className="inline-flex h-11 items-center rounded-full bg-white/10 px-5 text-[15px] font-medium text-white">
              Ver el sorteo
            </button>
          </div>
        </section>
      )}

      {/* Números */}
      <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          ['Juntaste', formatARS(sum(groups.paid))],
          ['Pagados', `${count(groups.paid)} de ${raffle.total_numbers}`],
          ['Por revisar', String(groups.review.length)],
          ['Reservados sin pagar', String(count(groups.pending))],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-gray-100 p-4">
            <dt className="text-[14px] text-gray-600">{k}</dt>
            <dd className="mt-0.5 text-[22px] font-semibold tracking-[-0.02em] tabular-nums text-gray-900">{v}</dd>
          </div>
        ))}
      </dl>

      {/* Qué se puede hacer ahora */}
      {!over && (
        <div className="flex flex-wrap gap-2">
          {raffle.status !== 'active' && (
            <button type="button" onClick={() => open({ kind: 'status', status: 'active' })} className={primaryButton}>
              {raffle.status === 'draft' ? 'Poner a la venta' : 'Volver a vender'}
            </button>
          )}
          {raffle.status !== 'draft' && (
            <button type="button" onClick={() => open({ kind: 'draw' })} className={raffle.status === 'closed' ? secondaryButton : primaryButton}>
              Sortear
            </button>
          )}
          {raffle.status !== 'draft' && (
            <button type="button" onClick={() => setSelling(true)} className={secondaryButton}>
              <Plus className="h-4 w-4" aria-hidden /> Cargar una venta
            </button>
          )}
          {raffle.status === 'active' && (
            <button type="button" onClick={() => open({ kind: 'status', status: 'closed' })} className={secondaryButton}>
              Cerrar la venta
            </button>
          )}
          {raffle.status !== 'draft' && (
            <button type="button" onClick={() => open({ kind: 'status', status: 'cancelled' })} className={cn(secondaryButton, 'text-red-600')}>
              Cancelar la rifa
            </button>
          )}
          {groups.paid.length + waiting === 0 && (
            <button type="button" onClick={() => open({ kind: 'delete' })} className={cn(secondaryButton, 'text-red-600')}>
              Borrar
            </button>
          )}
        </div>
      )}

      {raffle.status === 'cancelled' && groups.paid.length + groups.review.length > 0 && (
        <p className="rounded-2xl bg-amber-50 p-4 text-[15px] leading-snug text-amber-900">
          Cancelaste esta rifa con pagos adentro: hay que devolver {formatARS(sum(groups.paid))}
          {groups.review.length > 0 && ` y revisar ${groups.review.length === 1 ? 'un comprobante' : `${groups.review.length} comprobantes`}`}. Abajo están los contactos.
        </p>
      )}

      {/* Compras */}
      <section aria-labelledby="compras" className="space-y-3">
        <h3 id="compras" className="text-[20px] font-semibold tracking-[-0.015em] text-gray-900">
          Compras
        </h3>
        <div role="tablist" aria-label="Compras" className="grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap">
          {([['review', 'Por revisar'], ['paid', 'Pagadas'], ['pending', 'Sin pagar'], ['old', 'Vencidas']] as [Tab, string][]).map(([t, name]) => (
            <button key={t} type="button" role="tab" aria-selected={current === t} onClick={() => setTab(t)} className={cn('h-11 rounded-full px-4 text-[15px] tabular-nums transition-colors', current === t ? 'bg-gray-900 font-semibold text-white' : 'bg-gray-100 text-gray-900')}>
              {name} ({groups[t].length})
            </button>
          ))}
        </div>
        {data.purchases.length > 5 && <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, teléfono o número" aria-label="Buscar compra" className={inputClass} />}

        {shown.length === 0 ? (
          <p className="rounded-2xl bg-gray-100 px-5 py-8 text-center text-[15px] text-gray-600">{words ? 'No hay compras que coincidan.' : current === 'review' ? 'No hay comprobantes por revisar.' : 'Nada por acá todavía.'}</p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {shown.map((p) => {
              const status = statusOf(p);
              return (
                <li key={p.id} className="min-w-0 rounded-2xl border border-gray-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[22px] font-semibold leading-tight tracking-[-0.02em] tabular-nums text-gray-900">{formatNumbers(p.numbers, digits)}</p>
                      <p className="mt-1 text-[15px] text-gray-900">
                        {p.name} · {p.phone}
                      </p>
                      <p className="mt-0.5 text-[14px] leading-snug text-gray-600">
                        {p.prize_title}
                        {p.size && `, ${sizeLabel(p.size).toLowerCase()}`}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[17px] font-semibold tabular-nums text-gray-900">{formatARS(p.amount_ars)}</p>
                      <span className={cn('mt-1 inline-block rounded-full px-2.5 py-1 text-[13px] font-semibold', PURCHASE_CLASS[status])}>{status === 'paid' && p.channel === 'manual' ? 'Cargado a mano' : PURCHASE_LABELS[status]}</span>
                    </div>
                  </div>
                  {p.numbers_lost && status === 'review' && (
                    <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[14px] leading-snug text-amber-900">Pagó con la reserva vencida y alguno de sus números ya es de otra persona. Escribile para darle otros o devolverle.</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!over && (status === 'review' || status === 'pending' || status === 'expired') && (
                      <button type="button" disabled={busy === p.id} onClick={() => (p.numbers_lost ? open({ kind: 'numbers', purchase: p }) : void confirm(p))} className={primaryButton}>
                        {busy === p.id ? 'Confirmando' : p.numbers_lost ? 'Darle otros números' : 'Confirmar pago'}
                      </button>
                    )}
                    {p.proof_url && (
                      <a href={p.proof_url} target="_blank" rel="noreferrer" className={secondaryButton}>
                        <FileText className="h-4 w-4" aria-hidden /> Comprobante
                      </a>
                    )}
                    <a href={wa(p, `Hola ${firstName(p)}! Te escribo de Tkicks por la rifa "${raffle.title}" (${p.numbers.length === 1 ? 'número' : 'números'} ${formatNumbers(p.numbers, digits)}).`)} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${p.name} por WhatsApp`} className={secondaryButton}>
                      <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
                    </a>
                    {raffle.status !== 'drawn' && status !== 'cancelled' && status !== 'expired' && (
                      <button type="button" onClick={() => open({ kind: 'cancel', purchase: p })} className={cn(secondaryButton, 'text-red-600')}>
                        Cancelar
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <ManualSaleSheet open={selling} raffle={raffle} onClose={() => setSelling(false)} onSaved={() => { setSelling(false); setTab('paid'); void load(); }} />

      {/* Preguntas antes de lo que no se deshace */}
      <ConfirmSheet
        open={ask?.kind === 'status' && ask.status === 'active'}
        title="Poner a la venta"
        action="Poner a la venta"
        onClose={close}
        onConfirm={() => run({ action: 'status', status: 'active' })}
      >
        <p>Se van a poder comprar números si la sección Rifas está prendida. Con la primera venta quedan fijos el precio y la cantidad.</p>
        {raffle.permit ? <p>En la página se muestra la autorización: {raffle.permit}.</p> : <PermitWarning />}
      </ConfirmSheet>
      <ConfirmSheet open={ask?.kind === 'status' && ask.status === 'closed'} title="Cerrar la venta" action="Cerrar la venta" onClose={close} onConfirm={() => run({ action: 'status', status: 'closed' })}>
        <p>Nadie más va a poder comprar. La podés volver a abrir mientras no la sortees.</p>
      </ConfirmSheet>
      <ConfirmSheet open={ask?.kind === 'status' && ask.status === 'cancelled'} title="Cancelar la rifa" action="Cancelar la rifa" onClose={close} onConfirm={() => run({ action: 'status', status: 'cancelled' })}>
        <p>No se puede deshacer. {groups.paid.length > 0 ? `Vas a tener que devolver ${formatARS(sum(groups.paid))} a ${groups.paid.length === 1 ? 'una persona' : `${groups.paid.length} compras`}.` : 'No hay pagos para devolver.'}</p>
      </ConfirmSheet>
      <ConfirmSheet open={ask?.kind === 'delete'} title="Borrar la rifa" action="Borrar" onClose={close} onConfirm={async () => {
        const r = await call(url, 'POST', { action: 'delete' });
        if (!r.ok) return r.error;
        router.push('/admin/rifas');
        return null;
      }}>
        <p>Se borra con sus premios y no se puede recuperar.</p>
      </ConfirmSheet>
      <ConfirmSheet open={ask?.kind === 'cancel'} title="Cancelar esta compra" action="Cancelar la compra" onClose={close} onConfirm={() => run({ action: 'cancel', purchaseId: ask?.kind === 'cancel' ? ask.purchase.id : '' })}>
        {ask?.kind === 'cancel' && (
          <p>
            {ask.purchase.numbers.length === 1 ? 'El' : 'Los'} {formatNumbers(ask.purchase.numbers, digits)} de {ask.purchase.name} {ask.purchase.numbers.length === 1 ? 'vuelve' : 'vuelven'} a la venta.
            {statusOf(ask.purchase) !== 'pending' && ` Si ya pagó, devolvele ${formatARS(ask.purchase.amount_ars)}.`}
          </p>
        )}
      </ConfirmSheet>
      <ConfirmSheet
        open={ask?.kind === 'numbers'}
        title="Darle otros números"
        action="Confirmar pago"
        disabled={ask?.kind === 'numbers' && parseNumbers(text).length !== ask.purchase.numbers.length}
        onClose={close}
        onConfirm={() => run({ action: 'confirm', purchaseId: ask?.kind === 'numbers' ? ask.purchase.id : '', numbers: parseNumbers(text) })}
      >
        {ask?.kind === 'numbers' && (
          <>
            <p>
              Compró {ask.purchase.numbers.length === 1 ? 'un número' : `${ask.purchase.numbers.length} números`}. Ocupados ahora: {formatNumbers(ask.purchase.numbers.filter((n) => data.taken.includes(n)), digits) || 'ninguno'}.
            </p>
            <label className="block">
              <span className="text-sm font-medium text-gray-900">Números que le das</span>
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder="12, 40" className={cn(inputClass, 'mt-2')} />
            </label>
          </>
        )}
      </ConfirmSheet>
      <ConfirmSheet
        open={ask?.kind === 'draw'}
        title="Sortear"
        action={mode === 'web' ? 'Sortear ahora' : 'Cargar el número'}
        disabled={waiting > 0 || groups.paid.length === 0 || (mode === 'manual' && !/^\d+$/.test(text))}
        onClose={close}
        onConfirm={async () => {
          const problem = await run(mode === 'web' ? { action: 'draw' } : { action: 'draw', number: Number(text) });
          if (!problem) setLive(true);
          return problem;
        }}
      >
        {waiting > 0 ? (
          <p className="font-medium text-gray-900">
            Antes resolvé {groups.review.length > 0 && `${groups.review.length === 1 ? 'un pago por revisar' : `${groups.review.length} pagos por revisar`}`}
            {groups.review.length > 0 && groups.pending.length > 0 && ' y '}
            {groups.pending.length > 0 && `${groups.pending.length === 1 ? 'una reserva sin pagar' : `${groups.pending.length} reservas sin pagar`}`}. Si no, alguien que ya pagó podría quedar afuera.
          </p>
        ) : groups.paid.length === 0 ? (
          <p>Todavía no hay números pagados.</p>
        ) : (
          <>
            <p>
              Participan {count(groups.paid) === 1 ? 'un número pagado' : `los ${count(groups.paid)} números pagados`}. No se puede deshacer ni repetir.
            </p>
            <div role="radiogroup" aria-label="Cómo sortear" className="space-y-2">
              {([['web', 'Que sortee la web', 'Al azar entre los pagados, a pantalla completa para grabarlo o mostrarlo en vivo.'], ['manual', 'Ya salió un número', 'De la quiniela, un bolillero o un vivo. Lo escribís vos.']] as const).map(([m, name, detail]) => (
                <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={cn('block w-full rounded-xl p-3.5 text-left transition-shadow', mode === m ? 'shadow-[inset_0_0_0_2px_#1d1d1f]' : 'shadow-[inset_0_0_0_1px_#d2d2d7]')}>
                  <span className="block text-[15px] font-semibold text-gray-900">{name}</span>
                  <span className="block text-[14px] leading-snug text-gray-600">{detail}</span>
                </button>
              ))}
            </div>
            {mode === 'manual' && (
              <label className="block">
                <span className="text-sm font-medium text-gray-900">Número que salió</span>
                <input value={text} onChange={(e) => setText(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" placeholder={pad(raffle.first_number + 36)} className={cn(inputClass, 'mt-2')} />
                {/^\d+$/.test(text) && (
                  <span className="mt-1.5 block text-[14px] text-gray-600">
                    {(() => {
                      const owner = groups.paid.find((p) => p.numbers.includes(Number(text)));
                      return owner ? `El ${pad(Number(text))} es de ${owner.name}.` : `El ${pad(Number(text))} no se vendió.`;
                    })()}
                  </span>
                )}
              </label>
            )}
          </>
        )}
      </ConfirmSheet>

      {live && raffle.winner_number !== null && <LiveDraw winner={pad(raffle.winner_number)} prize={winner?.prize_title ?? null} title={raffle.title} onClose={() => setLive(false)} />}
    </div>
  );
}

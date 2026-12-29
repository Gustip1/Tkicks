"use client";
import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ExternalLink, MessageCircle, Plus } from 'lucide-react';
import { call, primaryButton, secondaryButton } from '@/components/admin/raffles/api';
import { ConfirmSheet } from '@/components/admin/raffles/ConfirmSheet';
import { BidsSheet, nameOf, ResetSheet, TimeSheet, titleOf, waTo, type AdminAuction, type Contact } from '@/components/admin/auctions/sheets';
import { ADMIN_PHASE_LABELS, adminPhase, formatWhen, phoneText, timeLabel, type AdminPhase } from '@/lib/auctions/shared';
import { cn, formatARS, sizeLabel } from '@/lib/utils';

interface RecentBid {
  id: string;
  auction_id: string;
  amount: number;
  created_at: string;
  bidder_first_name: string | null;
  bidder_last_name: string | null;
  bidder_phone: string | null;
  product_title: string | null;
}

const PHASE_CLASS: Record<AdminPhase, string> = {
  live: 'bg-green-100 text-green-800', close: 'bg-amber-100 text-amber-900', nobids: 'bg-gray-100 text-gray-700', won: 'bg-amber-100 text-amber-900', paid: 'bg-blue-100 text-blue-800',
};
/** Lo que espera algo del dueño va primero */
const GROUPS: { title: string; phases: AdminPhase[] }[] = [
  { title: 'Para resolver', phases: ['close', 'won', 'nobids'] },
  { title: 'En marcha', phases: ['live'] },
  { title: 'Pagadas', phases: ['paid'] },
];

type Ask = { kind: 'time' | 'reset' | 'bids' | 'close' | 'delete'; auction: AdminAuction } | null;

/** Subastas en el panel: qué hay que resolver, cómo vienen y las últimas pujas */
export default function SubastasAdminPage() {
  const [rows, setRows] = useState<AdminAuction[] | null>(null);
  const [recent, setRecent] = useState<RecentBid[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [ask, setAsk] = useState<Ask>(null);
  const [more, setMore] = useState(false);

  const load = useCallback(async () => {
    const [list, last] = await Promise.all([call<{ auctions: AdminAuction[] }>('/api/admin/auctions'), call<{ bids: RecentBid[] }>('/api/admin/bids/recent')]);
    if (list.ok) setRows(list.data.auctions);
    if (last.ok) setRecent(last.data.bids);
    setError(list.ok ? null : list.error);
    setNow(Date.now());
  }, []);
  useEffect(() => {
    void load();
    // Entran pujas con la página abierta
    const data = setInterval(() => !document.hidden && void load(), 15_000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(data);
      clearInterval(clock);
    };
  }, [load]);

  const close = () => setAsk(null);
  const done = () => {
    close();
    void load();
  };
  const post = async (path: string) => {
    const r = await call(`/api/admin/auctions/${ask!.auction.id}/${path}`, 'POST');
    if (!r.ok) return r.error;
    done();
    return null;
  };
  const of = (kind: NonNullable<Ask>['kind']) => (ask?.kind === kind ? ask.auction : null);

  if (!rows)
    return error ? (
      <div className="rounded-2xl bg-gray-100 p-6 text-center">
        <p className="text-[15px] text-gray-900">{error}</p>
        <button type="button" onClick={load} className={cn(secondaryButton, 'mt-4')}>
          Probar de nuevo
        </button>
      </div>
    ) : (
      <div className="space-y-3" aria-busy="true" aria-label="Cargando las subastas">
        <div className="h-32 animate-pulse rounded-2xl bg-gray-100" />
        <div className="h-32 animate-pulse rounded-2xl bg-gray-100" />
      </div>
    );

  const card = (a: AdminAuction) => {
    const phase = adminPhase(a, now);
    const top: Contact | null = a.top_bidder_contact;
    const image = a.product?.images?.[0]?.url;
    const open = (kind: NonNullable<Ask>['kind']) => () => setAsk({ kind, auction: a });
    const over = phase !== 'live';
    return (
      <li key={a.id} className="min-w-0 rounded-2xl border border-gray-200 p-4">
        <div className="flex items-start gap-3">
          <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-gray-100">{image && <Image src={image} alt="" fill sizes="64px" className="object-contain mix-blend-multiply" />}</span>
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-[16px] font-semibold leading-snug text-gray-900">{titleOf(a)}</p>
            <p className="mt-0.5 text-[14px] text-gray-600">
              {sizeLabel(a.variant?.size ?? '')}, salió a {formatARS(a.starting_price)}
            </p>
          </div>
          <Link href={`/subastas/${a.id}`} target="_blank" aria-label={`Ver ${titleOf(a)} en la web`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100">
            <ExternalLink className="h-[18px] w-[18px]" aria-hidden />
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div>
            <p className="text-[14px] text-gray-600">{a.bid_count === 0 ? 'Sin pujas todavía' : `${a.bid_count} ${a.bid_count === 1 ? 'puja' : 'pujas'}, la más alta`}</p>
            <p className="text-[28px] font-semibold leading-tight tracking-[-0.025em] tabular-nums text-gray-900">{formatARS(a.current_price)}</p>
          </div>
          <div className="text-right">
            <span className={cn('inline-block rounded-full px-2.5 py-1 text-[13px] font-semibold', PHASE_CLASS[phase])}>{ADMIN_PHASE_LABELS[phase]}</span>
            <p className="mt-1 text-[14px] tabular-nums text-gray-600">{over ? `Cerró ${formatWhen(a.end_at, now)}` : `Quedan ${timeLabel(new Date(a.end_at).getTime() - now)}`}</p>
          </div>
        </div>

        {top && (
          <p className="mt-3 rounded-xl bg-gray-100 px-3.5 py-2.5 text-[15px] leading-snug text-gray-900">
            {over ? 'Ganó ' : 'Va ganando '}
            <strong className="font-semibold">{nameOf(top)}</strong>, <span className="whitespace-nowrap tabular-nums">{phoneText(top.phone)}</span>
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {phase === 'close' && (
            <button type="button" onClick={open('close')} className={primaryButton}>
              Cerrar con el ganador
            </button>
          )}
          {phase === 'won' && top?.phone && (
            <a
              href={waTo(top.phone, `Hola ${top.first_name ?? ''}! Ganaste la subasta de Tkicks: ${titleOf(a)}, ${sizeLabel(a.variant?.size ?? '').toLowerCase()}, por ${formatARS(a.current_price)}. ¿Te paso los datos para transferir?`)}
              target="_blank"
              rel="noopener noreferrer"
              className={primaryButton}
            >
              <MessageCircle className="h-4 w-4" aria-hidden /> Avisarle que ganó
            </a>
          )}
          {a.bid_count > 0 && (
            <button type="button" onClick={open('bids')} className={secondaryButton}>
              Ver las pujas
            </button>
          )}
          {a.status === 'active' && (
            <button type="button" onClick={open('time')} className={phase === 'nobids' ? primaryButton : secondaryButton}>
              {over ? 'Darle más tiempo' : 'Cambiar el cierre'}
            </button>
          )}
        </div>
        {phase !== 'paid' && (
          <details className="group mt-1">
            <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 text-[15px] text-primary [&::-webkit-details-marker]:hidden">
              Más opciones
              <span className="transition-transform duration-200 group-open:rotate-90" aria-hidden>
                ›
              </span>
            </summary>
            <div className="flex flex-wrap gap-2 pb-1">
              {phase === 'live' && a.bid_count > 0 && (
                <button type="button" onClick={open('close')} className={secondaryButton}>
                  Cerrar ahora
                </button>
              )}
              <button type="button" onClick={open('reset')} className={secondaryButton}>
                Empezar de nuevo
              </button>
              <button type="button" onClick={open('delete')} className={cn(secondaryButton, 'text-red-600')}>
                Borrar
              </button>
            </div>
          </details>
        )}
      </li>
    );
  };

  const target = ask?.auction ?? null;
  const shown = more ? recent : recent.slice(0, 4);

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/subastas" target="_blank" className="inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-medium text-primary">
          Ver la sección <ExternalLink className="h-4 w-4" aria-hidden />
        </Link>
        <Link href="/admin/subastas/nueva" className={primaryButton}>
          <Plus className="h-4 w-4" aria-hidden /> Nueva subasta
        </Link>
      </div>

      {error && (
        <p role="alert" className="text-[15px] font-medium text-red-600">
          {error}
        </p>
      )}

      {rows.length === 0 && (
        <div className="rounded-2xl bg-gray-100 px-6 py-10 text-center">
          <p className="text-[17px] font-semibold text-gray-900">No hay ninguna subasta</p>
          <p className="mx-auto mt-1 max-w-[40ch] text-[15px] leading-snug text-gray-600">Elegís un producto con stock, desde cuánto arranca y cuánto dura. Se publica en el momento.</p>
        </div>
      )}

      {GROUPS.map((g) => {
        const list = rows.filter((a) => g.phases.includes(adminPhase(a, now)));
        if (!list.length) return null;
        return (
          <section key={g.title}>
            <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-gray-900">
              {g.title} <span className="font-normal text-gray-600">{list.length}</span>
            </h2>
            <ul className="mt-3 grid grid-cols-1 items-start gap-3 xl:grid-cols-2">{list.map(card)}</ul>
          </section>
        );
      })}

      {recent.length > 0 && (
        <section aria-labelledby="sub-ultimas">
          <h2 id="sub-ultimas" className="text-[20px] font-semibold tracking-[-0.015em] text-gray-900">
            Últimas pujas
          </h2>
          <ul className="mt-2 divide-y divide-gray-200 border-y border-gray-200">
            {shown.map((b) => {
              const contact = { first_name: b.bidder_first_name, last_name: b.bidder_last_name, phone: b.bidder_phone };
              const auction = rows.find((a) => a.id === b.auction_id);
              return (
                <li key={b.id}>
                  <button type="button" disabled={!auction} onClick={() => auction && setAsk({ kind: 'bids', auction })} className="flex w-full items-center justify-between gap-4 py-3 text-left">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold text-gray-900">{nameOf(contact)}</span>
                      <span className="block truncate text-[14px] text-gray-600">{b.product_title}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[17px] font-semibold tabular-nums text-gray-900">{formatARS(b.amount)}</span>
                      <span className="block text-[14px] text-gray-600">{formatWhen(b.created_at, now).replace(/^./, (c) => c.toUpperCase())}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {recent.length > shown.length && (
            <button type="button" onClick={() => setMore(true)} className="mt-1 inline-flex min-h-[44px] items-center text-[15px] font-medium text-primary">
              Ver más
            </button>
          )}
        </section>
      )}

      <TimeSheet auction={of('time')} onClose={close} onSaved={done} />
      <ResetSheet auction={of('reset')} onClose={close} onSaved={done} />
      <BidsSheet auction={of('bids')} onClose={close} onChanged={load} />
      <ConfirmSheet open={ask?.kind === 'close'} title={target && adminPhase(target, now) === 'live' ? 'Cerrar ahora' : 'Cerrar con el ganador'} action="Cerrar la subasta" onClose={close} onConfirm={() => post('finalize')}>
        <p>
          Gana <strong className="font-semibold text-gray-900">{nameOf(target?.top_bidder_contact ?? null)}</strong> con {formatARS(target?.current_price ?? 0)}. Nadie más va a poder pujar. Después le avisás por WhatsApp desde acá.
        </p>
      </ConfirmSheet>
      <ConfirmSheet open={ask?.kind === 'delete'} title="Borrar la subasta" action="Borrar" onClose={close} onConfirm={() => post('cancel')}>
        <p>
          Se borra {titleOf(target)}
          {target && target.bid_count > 0 && ` con ${target.bid_count === 1 ? 'su puja' : `sus ${target.bid_count} pujas`}`} y no se puede recuperar. {target?.status === 'active' ? 'La unidad vuelve al stock de la web.' : 'La unidad no vuelve sola al stock: si no la vendiste, sumala en el producto.'}
        </p>
      </ConfirmSheet>
    </div>
  );
}

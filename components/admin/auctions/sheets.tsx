"use client";
import { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { call, inputClass, primaryButton, secondaryButton } from '@/components/admin/raffles/api';
import { formatWhen, parseAmount, phoneText } from '@/lib/auctions/shared';
import { toWhatsAppNumber } from '@/lib/leads';
import { fromLocalInput, toLocalInput } from '@/lib/raffles/shared';
import { cn, formatARS, sizeLabel } from '@/lib/utils';
import type { AuctionStatus } from '@/types/db';

export interface Contact {
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
}

/** Como la devuelve /api/admin/auctions */
export interface AdminAuction {
  id: string;
  status: AuctionStatus;
  starting_price: number;
  current_price: number;
  min_increment: number;
  end_at: string;
  bid_count: number;
  product: { title: string; images: { url: string }[] | null } | null;
  variant: { size: string } | null;
  top_bidder_contact: Contact | null;
}

export const nameOf = (c: Contact | null) => [c?.first_name, c?.last_name].filter(Boolean).join(' ').trim() || 'Sin nombre';
export const titleOf = (a: AdminAuction | null) => a?.product?.title ?? 'la subasta';
export const waTo = (phone: string, text: string) => `https://api.whatsapp.com/send?phone=${toWhatsAppNumber(phone)}&text=${encodeURIComponent(text)}`;

const label = 'block text-[15px] font-semibold text-gray-900';
const Failure = ({ text }: { text: string | null }) =>
  text ? (
    <p role="alert" className="mt-3 text-[15px] font-medium text-red-600">
      {text}
    </p>
  ) : null;

function Head({ id, title, detail }: { id: string; title: string; detail: string }) {
  return (
    <SheetHandleArea className="px-6 pt-4 sm:pt-7">
      <h2 id={id} className="pr-10 text-[22px] font-semibold leading-tight tracking-[-0.015em]">
        {title}
      </h2>
      <p className="mt-1 text-[15px] leading-snug text-gray-600">{detail}</p>
    </SheetHandleArea>
  );
}

function Buttons({ busy, action, disabled, onClose, onSave }: { busy: boolean; action: string; disabled?: boolean; onClose: () => void; onSave: () => void }) {
  return (
    <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
      <button type="button" onClick={onClose} disabled={busy} className={cn(secondaryButton, 'order-2 sm:order-1')}>
        Volver
      </button>
      <button type="button" onClick={onSave} disabled={busy || disabled} className={cn(primaryButton, 'order-1 sm:order-2')}>
        {busy ? 'Un momento' : action}
      </button>
    </div>
  );
}

const HOUR = 3_600_000;

/** Correr la hora de cierre: sumando horas o eligiendo el momento exacto */
export function TimeSheet({ auction, onClose, onSaved }: { auction: AdminAuction | null; onClose: () => void; onSaved: () => void }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!auction) return;
    setValue(toLocalInput(auction.end_at));
    setError(null);
  }, [auction]);

  const iso = fromLocalInput(value);
  const past = Boolean(iso) && new Date(iso!).getTime() <= Date.now();
  // Una que ya venció se cuenta desde ahora, no desde cuando terminó
  const add = (hours: number) => setValue(toLocalInput(new Date(Math.max(iso ? new Date(iso).getTime() : 0, Date.now()) + hours * HOUR).toISOString()));
  const save = async () => {
    setBusy(true);
    const r = await call(`/api/admin/auctions/${auction!.id}/extend`, 'PATCH', { newEndAt: iso });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved();
  };

  return (
    <Sheet open={Boolean(auction)} onClose={busy ? undefined : onClose} labelledBy="sub-tiempo" size="md">
      <Head id="sub-tiempo" title="Cambiar el cierre" detail={titleOf(auction)} />
      <div className="px-6 pb-2 pt-5 sm:pb-7">
        <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Sumar tiempo">
          {[1, 6, 24, 48].map((h) => (
            <button key={h} type="button" onClick={() => add(h)} className="h-11 rounded-full bg-gray-100 text-[15px] text-gray-900 transition-transform duration-150 active:scale-[0.97]">
              +{h} h
            </button>
          ))}
        </div>
        <label htmlFor="sub-cierre" className={cn(label, 'mt-5')}>
          Termina el
        </label>
        <input id="sub-cierre" type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={past} className={cn(inputClass, 'mt-2')} />
        <p className={cn('mt-1.5 text-[14px]', past ? 'text-red-600' : 'text-gray-600')}>{!iso ? 'Elegí una fecha y una hora.' : past ? 'Esa hora ya pasó.' : `Termina ${formatWhen(iso, Date.now())}, hora argentina.`}</p>
        <Failure text={error} />
        <Buttons busy={busy} action="Guardar" disabled={!iso || past} onClose={onClose} onSave={save} />
      </div>
    </Sheet>
  );
}

/** Arrancar de nuevo con otro precio. Borra las pujas. */
export function ResetSheet({ auction, onClose, onSaved }: { auction: AdminAuction | null; onClose: () => void; onSaved: () => void }) {
  const [price, setPrice] = useState('');
  const [increment, setIncrement] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!auction) return;
    setPrice(String(Math.round(auction.starting_price)));
    setIncrement(String(Math.round(auction.min_increment)));
    setError(null);
  }, [auction]);

  const bids = auction?.bid_count ?? 0;
  const save = async () => {
    setBusy(true);
    const r = await call(`/api/admin/auctions/${auction!.id}/reset`, 'POST', { newStartingPrice: parseAmount(price), newMinIncrement: parseAmount(increment) });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved();
  };
  const money = (id: string, name: string, value: string, set: (v: string) => void) => (
    <div>
      <label htmlFor={id} className={label}>
        {name}
      </label>
      <input id={id} value={value ? formatARS(parseAmount(value)) : ''} onChange={(e) => set(String(parseAmount(e.target.value) || ''))} inputMode="numeric" className={cn(inputClass, 'mt-2')} />
    </div>
  );

  return (
    <Sheet open={Boolean(auction)} onClose={busy ? undefined : onClose} labelledBy="sub-reiniciar" size="md">
      <Head id="sub-reiniciar" title="Empezar de nuevo" detail={titleOf(auction)} />
      <div className="space-y-4 px-6 pb-2 pt-5 sm:pb-7">
        {money('sub-precio', 'Precio de salida', price, setPrice)}
        {money('sub-suma', 'Cuánto suma cada puja como mínimo', increment, setIncrement)}
        <p className="text-[15px] leading-relaxed text-gray-700">
          {bids > 0 ? <strong className="font-semibold text-red-600">{bids === 1 ? 'Se borra la puja que tiene y no se recupera' : `Se borran las ${bids} pujas que tiene y no se recuperan`}. </strong> : null}
          La hora de cierre no cambia{auction && new Date(auction.end_at).getTime() <= Date.now() ? ': como ya pasó, después cambiale el cierre' : ''}.
        </p>
        <Failure text={error} />
        <Buttons busy={busy} action="Empezar de nuevo" disabled={parseAmount(price) < 1 || parseAmount(increment) < 1} onClose={onClose} onSave={save} />
      </div>
    </Sheet>
  );
}

interface AdminBid {
  id: string;
  amount: number;
  created_at: string;
  contact: Contact | null;
}

/** Todas las pujas de una subasta, con el contacto de cada persona */
export function BidsSheet({ auction, onClose, onChanged }: { auction: AdminAuction | null; onClose: () => void; onChanged: () => void }) {
  const [bids, setBids] = useState<AdminBid[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = auction?.id;

  const load = async (auctionId: string) => {
    const r = await call<{ bids: AdminBid[] }>(`/api/admin/auctions/${auctionId}/bids`);
    if (r.ok) setBids(r.data.bids);
    else setError(r.error);
  };
  useEffect(() => {
    if (!id) return;
    setBids(null);
    setError(null);
    setAsking(null);
    void load(id);
  }, [id]);

  const remove = async (bid: AdminBid) => {
    setBusy(true);
    const r = await call(`/api/admin/auctions/${id}/bids/${bid.id}`, 'DELETE');
    setBusy(false);
    setAsking(null);
    if (!r.ok) return setError(r.error);
    await load(id!);
    onChanged();
  };

  return (
    <Sheet open={Boolean(auction)} onClose={onClose} labelledBy="sub-pujas" size="lg">
      <Head id="sub-pujas" title="Pujas" detail={auction ? `${titleOf(auction)}, ${sizeLabel(auction.variant?.size ?? '').toLowerCase()}` : ''} />
      <div className="px-6 pb-2 pt-3 sm:pb-7">
        <Failure text={error} />
        {!bids && !error && <div className="h-24 animate-pulse rounded-2xl bg-gray-100" aria-label="Cargando las pujas" />}
        {bids?.length === 0 && <p className="rounded-2xl bg-gray-100 px-5 py-8 text-center text-[15px] text-gray-600">No quedan pujas. El precio volvió al de salida.</p>}
        {bids && bids.length > 0 && (
          <ul className="divide-y divide-gray-200">
            {bids.map((b, i) => (
              <li key={b.id} className="py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[16px] font-semibold text-gray-900">{nameOf(b.contact)}</p>
                    <p className="text-[14px] tabular-nums text-gray-600">{phoneText(b.contact?.phone)}</p>
                    <p className="text-[14px] text-gray-600">{formatWhen(b.created_at, Date.now()).replace(/^./, (c) => c.toUpperCase())}</p>
                  </div>
                  <p className={cn('shrink-0 text-[19px] font-semibold tabular-nums', i === 0 ? 'text-gray-900' : 'text-gray-600')}>{formatARS(b.amount)}</p>
                </div>
                {asking === b.id ? (
                  <div className="mt-3 rounded-2xl bg-gray-100 p-3.5">
                    <p className="text-[15px] leading-snug text-gray-900">{i === 0 ? (bids[1] ? `Si la borrás, pasa a ganar ${nameOf(bids[1].contact)} con ${formatARS(bids[1].amount)}.` : 'Si la borrás, el precio vuelve al de salida.') : 'Si la borrás no se recupera. El precio no cambia.'}</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" disabled={busy} onClick={() => remove(b)} className={cn(primaryButton, 'bg-red-600')}>
                        {busy ? 'Borrando' : 'Borrar la puja'}
                      </button>
                      <button type="button" disabled={busy} onClick={() => setAsking(null)} className={secondaryButton}>
                        Volver
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {b.contact?.phone && (
                      <a href={waTo(b.contact.phone, `Hola ${b.contact.first_name ?? ''}! Te escribo de Tkicks por la subasta de ${titleOf(auction)}.`)} target="_blank" rel="noopener noreferrer" aria-label={`Escribirle a ${nameOf(b.contact)} por WhatsApp`} className={secondaryButton}>
                        <MessageCircle className="h-4 w-4" aria-hidden /> WhatsApp
                      </a>
                    )}
                    {auction?.status !== 'paid' && (
                      <button type="button" onClick={() => setAsking(b.id)} className={cn(secondaryButton, 'text-red-600')}>
                        Borrar
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

"use client";
import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { HapticLayer } from '@/components/HapticLayer';
import { AuctionPolicyContent } from '@/components/subastas/AuctionPolicy';
import { looksTooHigh, MAX_BID, minBid, parseAmount, quickBids, type PublicAuction } from '@/lib/auctions/shared';
import { validPhone } from '@/lib/leads';
import { rememberedPhone } from '@/lib/contact';
import { haptic } from '@/lib/haptics';
import { formatARS } from '@/lib/utils';

/** Los datos de la última puja, para no pedirlos de nuevo */
const CONTACT_KEY = 'tkicks:bidder-contact';

function readContact(): { name: string; phone: string } {
  try {
    const v = JSON.parse(localStorage.getItem(CONTACT_KEY) || '{}');
    return { name: [v.firstName, v.lastName].filter(Boolean).join(' '), phone: String(v.phone || '') || rememberedPhone() };
  } catch {
    return { name: '', phone: rememberedPhone() };
  }
}

type Field = 'name' | 'phone' | 'accept';

/**
 * Pujar: cuánto, quién sos y listo. El monto que se manda es siempre el que se
 * ve en el botón: si alguien puja mientras tanto, se avisa y se vuelve a confirmar.
 */
export function BidSheet({ open, auction, onClose, onPlaced, onStale }: { open: boolean; auction: PublicAuction; onClose: () => void; onPlaced: (bid: { id: string; amount: number; endAt: string }) => void; /** La base dijo que algo cambió: hay que volver a leer */ onStale: () => void }) {
  const min = minBid(auction);
  const [amount, setAmount] = useState(min);
  const [form, setForm] = useState({ name: '', phone: '', accept: false });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Se abre siempre en el mínimo de este momento
  useEffect(() => {
    if (!open) return;
    setAmount(min);
    setErrors({});
    setFailure(null);
    const known = readContact();
    setForm((f) => ({ ...f, name: f.name || known.name, phone: f.phone || known.phone }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const step = Math.max(1, Math.ceil(auction.minIncrement));
  const low = amount < min;
  const change = (value: number) => {
    setFailure(null);
    setAmount(Math.min(MAX_BID, value));
  };
  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || low) return;
    const [firstName, ...rest] = form.name.trim().split(/\s+/);
    const found: typeof errors = {};
    if (!rest.length) found.name = 'Poné tu nombre y apellido.';
    if (!validPhone(form.phone)) found.phone = 'Revisá el número, con el código de área.';
    if (!form.accept) found.accept = 'Para pujar tenés que aceptar las bases.';
    setErrors(found);
    setFailure(null);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`puja-${first}`)?.focus();
      return;
    }
    setSending(true);
    try {
      const lastName = rest.join(' ');
      const res = await fetch(`/api/auctions/${auction.id}/bids`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, firstName, lastName, phone: form.phone }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.bidId) {
        try {
          localStorage.setItem(CONTACT_KEY, JSON.stringify({ firstName, lastName, phone: form.phone }));
        } catch {
          /* sin almacenamiento: la puja vale igual */
        }
        onPlaced({ id: data.bidId, amount, endAt: data.endAt });
      } else {
        setFailure(data?.error || 'No pudimos registrar tu puja. Probá de nuevo.');
        if (data?.code) onStale();
      }
    } catch {
      setFailure('Sin conexión. Antes de volver a pujar, fijate si tu puja quedó registrada.');
      onStale();
    } finally {
      setSending(false);
    }
  };

  const round = 'flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#f5f5f7] text-gray-900 transition-transform duration-150 active:scale-[0.94] disabled:text-gray-400';

  return (
    <Sheet open={open} onClose={sending ? undefined : onClose} labelledBy="puja-titulo" size="lg">
      <form onSubmit={submit} noValidate>
        <SheetHandleArea className="px-6 pt-3 sm:px-8 sm:pt-8">
          <h2 id="puja-titulo" className="pr-10 text-[26px] font-semibold leading-tight tracking-[-0.02em]">
            ¿Cuánto ofrecés?
          </h2>
        </SheetHandleArea>
        <div className="px-6 pb-2 pt-4 sm:px-8 sm:pb-8">
          <div className="flex items-center gap-2">
            <button type="button" aria-label={`Bajar ${formatARS(step)}`} disabled={amount <= min} onClick={() => { haptic(); change(Math.max(min, amount - step)); }} className={round}>
              <Minus className="h-5 w-5" aria-hidden />
            </button>
            <label htmlFor="puja-monto" className="sr-only">
              Tu puja en pesos
            </label>
            <input
              id="puja-monto"
              value={amount ? formatARS(amount) : ''}
              onChange={(e) => change(parseAmount(e.target.value))}
              // Todo elegido: lo que se escribe reemplaza al monto (si se pegaba atrás, 152.000 pasaba a millones)
              onFocus={(e) => e.target.setSelectionRange(0, e.target.value.length)}
              inputMode="numeric"
              autoComplete="off"
              placeholder="$ 0"
              aria-invalid={low}
              aria-describedby="puja-minimo"
              className="auction-amount"
              data-digits={String(amount).length}
            />
            <button type="button" aria-label={`Subir ${formatARS(step)}`} onClick={() => { haptic(); change(Math.max(min, amount + step)); }} className={round}>
              <Plus className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <p id="puja-minimo" aria-live="polite" className={`mt-1.5 text-center text-[14px] leading-snug ${low ? 'font-semibold text-[#d70015]' : 'text-gray-600'}`}>
            {low ? `Ahora el mínimo es ${formatARS(min)}` : looksTooHigh(amount, min) ? `El mínimo es ${formatARS(min)}. Revisá que no te sobre un cero.` : `El mínimo es ${formatARS(min)}`}
          </p>

          <div className="mt-4 grid auto-cols-fr grid-flow-col gap-2" role="group" aria-label="Montos rápidos">
            {quickBids(auction).map((v) => (
              <button key={v} type="button" aria-pressed={amount === v} onClick={() => { haptic(); change(v); }} className="pill-apple w-full px-0 tabular-nums max-[379px]:text-[13px]">
                {formatARS(v)}
              </button>
            ))}
          </div>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="puja-name" className="field-label">
                Nombre y apellido
              </label>
              <input id="puja-name" value={form.name} onChange={(e) => set({ name: e.target.value })} autoComplete="name" autoCapitalize="words" maxLength={80} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'puja-name-error' : undefined} className="field" />
              {errors.name && <p id="puja-name-error" className="field-error">{errors.name}</p>}
            </div>
            <div>
              <label htmlFor="puja-phone" className="field-label">
                WhatsApp
              </label>
              <input id="puja-phone" value={form.phone} onChange={(e) => set({ phone: e.target.value })} type="tel" inputMode="tel" autoComplete="tel" placeholder="264 480 2994" maxLength={30} aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'puja-phone-error' : 'puja-phone-ayuda'} className="field" />
              {errors.phone ? (
                <p id="puja-phone-error" className="field-error">{errors.phone}</p>
              ) : (
                <p id="puja-phone-ayuda" className="mt-1.5 text-[13px] leading-snug text-gray-600">Si ganás te escribimos ahí. No se muestra en la web.</p>
              )}
            </div>
            <div>
              <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-[15px] leading-[1.43] text-gray-700">
                <input id="puja-accept" type="checkbox" checked={form.accept} onChange={(e) => set({ accept: e.target.checked })} aria-invalid={Boolean(errors.accept)} aria-describedby={errors.accept ? 'puja-accept-error' : undefined} className="mt-0.5 h-5 w-5 shrink-0 accent-[#0071e3]" />
                <span>Acepto las bases: si gano, lo compro. No pagar o cancelar me deja afuera de las subastas para siempre.</span>
              </label>
              {errors.accept && <p id="puja-accept-error" className="field-error">{errors.accept}</p>}
              <details className="faq-item group">
                <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 text-[15px] text-primary [&::-webkit-details-marker]:hidden">
                  Leer las bases
                  <span className="transition-transform duration-200 group-open:rotate-90" aria-hidden>
                    ›
                  </span>
                </summary>
                <AuctionPolicyContent />
              </details>
            </div>
            {failure && !low && (
              <p role="alert" className="text-[15px] font-semibold text-[#d70015]">
                {failure}
              </p>
            )}
            {low ? (
              // Un toque solo sube el monto: la puja se confirma con otro, viendo el número nuevo
              <button key="subir" type="button" onClick={() => change(min)} className="btn-apple w-full">
                Subir a {formatARS(min)}
              </button>
            ) : (
              <button key="pujar" type="submit" disabled={sending} className="btn-apple relative w-full disabled:opacity-60">
                {sending ? 'Pujando' : `Pujar ${formatARS(amount)}`}
                <HapticLayer />
              </button>
            )}
          </div>
        </div>
      </form>
    </Sheet>
  );
}

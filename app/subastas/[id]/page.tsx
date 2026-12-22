"use client";
import { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { AlertCircle, ChevronLeft } from 'lucide-react';
import { ImageCarousel } from '@/components/pdp/ImageCarousel';
import { formatARS, sizeLabel } from '@/lib/utils';
import { AuctionPolicyModal } from '@/components/subastas/AuctionPolicy';

interface AuctionDetail {
  id: string;
  status: 'active' | 'ended' | 'cancelled' | 'paid';
  starting_price: number;
  current_price: number;
  min_increment: number;
  start_at: string;
  end_at: string;
  winner_user_id: string | null;
  product: { id: string; title: string; slug: string; description: string | null; images: any };
  variant: { id: string; size: string };
}

interface SafeBid {
  id: string;
  alias: string;
  amount: number;
  created_at: string;
}

const CONTACT_LS_KEY = 'tkicks:bidder-contact';

function useCountdown(endAt: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  const ms = new Date(endAt).getTime() - now;
  if (ms <= 0) return { ended: true, label: 'Finalizada' };
  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  let label = '';
  if (d > 0) label = `${d}d ${h}h ${m}m ${s}s`;
  else if (h > 0) label = `${h}h ${m}m ${s}s`;
  else label = `${m}m ${s}s`;
  return { ended: false, label };
}

const inputCls = "field";

export default function AuctionDetailPage({ params }: { params: { id: string } }) {
  const [auction, setAuction] = useState<AuctionDetail | null>(null);
  const [bids, setBids] = useState<SafeBid[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [bidAmount, setBidAmount] = useState('');
  const [contactFirst, setContactFirst] = useState('');
  const [contactLast, setContactLast] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bidErr, setBidErr] = useState<string | null>(null);
  const [bidOk, setBidOk] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CONTACT_LS_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (data.firstName) setContactFirst(String(data.firstName));
        if (data.lastName) setContactLast(String(data.lastName));
        if (data.phone) setContactPhone(String(data.phone));
      }
    } catch { /* noop */ }
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/auctions/${params.id}?_=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Error');
      setAuction(data.auction);
      setBids(data.bids || []);
      setLastUpdate(new Date());
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const i = setInterval(load, 2_000);
    return () => clearInterval(i);
  }, [load]);
  useEffect(() => {
    const onFocus = () => load();
    const onVisibility = () => { if (document.visibilityState === 'visible') load(); };
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) window.location.reload(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [load]);

  const cd = useCountdown(auction?.end_at || new Date().toISOString());

  const effectiveCurrent = Math.max(
    Number(auction?.current_price || 0),
    bids[0]?.amount ? Number(bids[0].amount) : 0
  );
  const minRequired = useMemo(() => {
    if (!auction) return 0;
    const inc = Math.max(0, Number(auction.min_increment) || 0);
    return bids.length === 0 ? Number(auction.starting_price) : effectiveCurrent + inc;
  }, [auction, bids, effectiveCurrent]);

  const quickIncrements = useMemo(() => {
    if (!auction) return [] as number[];
    const inc = Math.max(1, Number(auction.min_increment) || 1);
    return inc <= 1000 ? [3000, 5000, 10000] : [inc * 3, inc * 5, inc * 10];
  }, [auction]);

  const applyQuickBid = (delta: number) => {
    setBidErr(null);
    setBidOk(null);
    const candidate = Math.max(minRequired, effectiveCurrent + delta);
    setBidAmount(String(candidate));
  };

  const submitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    setBidErr(null);
    setBidOk(null);

    if (!acceptedPolicy) { setBidErr('Tenés que aceptar las bases y condiciones de las subastas para pujar.'); return; }

    const first = contactFirst.trim();
    const last = contactLast.trim();
    const phone = contactPhone.trim();
    if (!first || !last || !phone) { setBidErr('Completá nombre, apellido y teléfono.'); return; }

    const amount = Number(bidAmount);
    if (!Number.isFinite(amount) || amount <= 0) { setBidErr('Ingresá un monto válido.'); return; }
    if (amount < minRequired) { setBidErr(`El mínimo es ${formatARS(minRequired)}`); return; }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/auctions/${params.id}/bids`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, firstName: first, lastName: last, phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        const fullMsg = data?.debug ? `${data.error || 'Error'} — ${data.debug}` : data?.error || 'Error';
        throw new Error(fullMsg);
      }
      setBidOk(`¡Puja de ${formatARS(amount)} registrada!`);
      setBidAmount('');
      try { localStorage.setItem(CONTACT_LS_KEY, JSON.stringify({ firstName: first, lastName: last, phone })); } catch { /* noop */ }
      await load();
      setTimeout(load, 500);
      setTimeout(load, 1500);
    } catch (e: any) {
      setBidErr(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-6 pt-3 lg:grid-cols-2 lg:gap-10" aria-busy="true" aria-label="Cargando subasta">
        <div className="skeleton aspect-[4/5] rounded-[22px] md:rounded-[28px]" />
        <div className="space-y-3">
          <div className="skeleton h-8 w-3/4 rounded" />
          <div className="skeleton h-[140px] rounded-[20px]" />
        </div>
      </div>
    );
  }
  if (err || !auction) {
    return (
      <div className="py-16 text-center">
        <h1 className="t-display text-gray-900">No encontramos esta subasta</h1>
        <p className="mt-3 t-body text-gray-600">Puede que el link sea viejo o que ya haya terminado.</p>
        <Link href="/subastas" className="btn-apple mt-7">
          Ver subastas
        </Link>
      </div>
    );
  }

  const images = Array.isArray(auction.product.images)
    ? auction.product.images.map((img: any) => ({ url: img.url || img, alt: img.alt || auction.product.title }))
    : [];

  const topBidAmount = bids[0]?.amount ? Number(bids[0].amount) : 0;
  const displayedPrice = Math.max(
    Number(auction.current_price) || 0,
    topBidAmount,
    Number(auction.starting_price) || 0
  );

  return (
    <div className="bg-white text-gray-900">
      <div className="mx-auto max-w-[1200px] pb-12">
        <Link href="/subastas" className="-ml-1 mb-2 inline-flex min-h-[44px] items-center gap-0.5 text-[15px] tracking-[-0.016em] text-primary active:opacity-60">
          <ChevronLeft className="h-4 w-4" aria-hidden /> Subastas
        </Link>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10">
          <div className="relative">
            <ImageCarousel images={images} />
          </div>

          <div className="space-y-4">
            <div>
              <h1 className="t-display text-gray-900">{auction.product.title}</h1>
              <p className="mt-1.5 text-[17px] tracking-[-0.022em] text-gray-600">{sizeLabel(auction.variant.size)}</p>
            </div>

            <div className="rounded-[20px] bg-parchment p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[14px] tracking-[-0.016em] text-gray-600">Puja actual</p>
                  <p className="mt-0.5 text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums md:text-[40px]">{formatARS(displayedPrice)}</p>
                </div>
                <div className="text-right">
                  <p className="text-[14px] tracking-[-0.016em] text-gray-600">{cd.ended ? 'Subasta' : 'Termina en'}</p>
                  <p className={`mt-1 text-[19px] font-semibold tracking-[-0.02em] tabular-nums ${cd.ended ? 'text-red-600' : ''}`}>{cd.label}</p>
                </div>
              </div>
              {bids.length > 0 && (
                <p className="mt-3 text-[15px] tracking-[-0.016em] text-gray-700">
                  Va ganando <span className="font-semibold text-gray-900">{bids[0].alias}</span>
                </p>
              )}
              <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-[#d6d6d6] pt-3.5 text-[14px] tracking-[-0.016em]">
                <div>
                  <dt className="text-gray-600">Salida</dt>
                  <dd className="font-semibold tabular-nums">{formatARS(Number(auction.starting_price))}</dd>
                </div>
                <div>
                  <dt className="text-gray-600">Suba mínima</dt>
                  <dd className="font-semibold tabular-nums">{formatARS(Number(auction.min_increment))}</dd>
                </div>
                <div>
                  <dt className="text-gray-600">Pujas</dt>
                  <dd className="font-semibold tabular-nums">{bids.length}</dd>
                </div>
              </dl>
              <div className="mt-3 flex items-center justify-between text-[13px] text-gray-600">
                <span>
                  {lastUpdate
                    ? `Actualizado ${lastUpdate.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
                    : 'Cargando…'}
                </span>
                <button type="button" onClick={() => load()} className="-my-2 min-h-[44px] px-1 text-[14px] text-primary active:opacity-60">
                  Actualizar
                </button>
              </div>
            </div>

            {auction.status === 'active' && !cd.ended && (
              <form onSubmit={submitBid} className="space-y-4 pt-3">
                <div>
                  <h2 className="t-tagline">Tu puja</h2>
                  <p className="mt-1 text-[15px] leading-[1.4] tracking-[-0.016em] text-gray-600">Te pedimos los datos para contactarte si ganás.</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="field-label">Nombre</span>
                    <input
                      type="text"
                      autoComplete="given-name"
                      value={contactFirst}
                      onChange={(e) => setContactFirst(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    <span className="field-label">Apellido</span>
                    <input
                      type="text"
                      autoComplete="family-name"
                      value={contactLast}
                      onChange={(e) => setContactLast(e.target.value)}
                      className={inputCls}
                    />
                  </label>
                </div>
                <label className="block">
                  <span className="field-label">Teléfono</span>
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className={inputCls}
                  />
                </label>

                <div>
                  <label className="block">
                    <span className="field-label">Monto en pesos, mínimo {formatARS(minRequired)}</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={minRequired}
                      step="any"
                      value={bidAmount}
                      onChange={(e) => setBidAmount(e.target.value)}
                      placeholder={String(minRequired)}
                      className="field !text-[21px] font-semibold tabular-nums"
                    />
                  </label>

                  {quickIncrements.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 mt-3">
                      {quickIncrements.map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => applyQuickBid(delta)}
                          className="min-h-[44px] rounded-full bg-parchment px-2 text-[14px] font-semibold tracking-[-0.016em] tabular-nums transition-transform duration-150 active:scale-[0.97]"
                        >
                          +{formatARS(delta)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Aceptación de bases y condiciones (obligatorio) */}
                <label className="flex cursor-pointer select-none items-start gap-3">
                  <input
                    type="checkbox"
                    checked={acceptedPolicy}
                    onChange={(e) => setAcceptedPolicy(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-pricing)]"
                  />
                  <span className="text-[14px] leading-[1.43] tracking-[-0.016em] text-gray-700">
                    Acepto las{' '}
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); setPolicyOpen(true); }}
                      className="text-primary underline underline-offset-2"
                    >
                      bases y condiciones
                    </button>{' '}
                    de las subastas y asumo el compromiso de compra. Sé que no pagar o cancelar implica
                    baneo permanente.
                  </span>
                </label>

                {bidErr && (
                  <p role="alert" className="flex items-start gap-2 text-[15px] leading-[1.4] text-red-600">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {bidErr}
                  </p>
                )}
                {bidOk && <p role="status" className="text-[15px] font-semibold">{bidOk}</p>}

                <button
                  type="submit"
                  disabled={submitting || !bidAmount || !acceptedPolicy}
                  className="btn-apple min-h-[52px] w-full disabled:opacity-50"
                >
                  {submitting ? 'Enviando…' : 'Pujar'}
                </button>
                <p className="text-[13px] leading-[1.4] text-gray-600">
                  Se paga por transferencia. Si ganás, te contactamos por WhatsApp con las instrucciones.
                </p>
              </form>
            )}

            {auction.status === 'ended' && (
              <div className="rounded-[20px] bg-parchment px-5 py-4 text-[15px] leading-[1.43] text-gray-700">
                Esta subasta finalizó. {bids.length > 0 ? 'Vamos a contactar al ganador por WhatsApp.' : 'No hubo pujas.'}
              </div>
            )}

            {auction.status === 'cancelled' && (
              <div className="rounded-[20px] bg-parchment px-5 py-4 text-[15px] leading-[1.43] text-gray-700">
                Esta subasta fue cancelada.
              </div>
            )}

            {auction.status === 'paid' && (
              <div className="rounded-[20px] bg-parchment px-5 py-4 text-[15px] leading-[1.43] text-gray-700">
                Esta subasta fue pagada y cerrada.
              </div>
            )}

            {auction.product.description && (
              <div className="whitespace-pre-line border-t border-[#d6d6d6] pt-4 t-body text-gray-600">
                {auction.product.description}
              </div>
            )}
          </div>
        </div>

        <section className="mt-10" aria-labelledby="historial-title">
          <h2 id="historial-title" className="t-tagline">
            Historial de pujas
          </h2>
          {bids.length === 0 ? (
            <p className="mt-2 t-body text-gray-600">Todavía no hay pujas.</p>
          ) : (
            <ol className="mt-3 divide-y divide-[#d6d6d6] border-y border-[#d6d6d6]">
              {bids.map((b, i) => (
                <li key={b.id} className="flex items-center justify-between gap-4 py-3.5">
                  <span className="min-w-0">
                    <span className={`block truncate text-[17px] tracking-[-0.022em] ${i === 0 ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>{b.alias}</span>
                    <span className="mt-0.5 block text-[14px] text-gray-600">
                      {new Date(b.created_at).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                      {i === 0 && ', va ganando'}
                    </span>
                  </span>
                  <span className={`shrink-0 text-[17px] tracking-[-0.022em] tabular-nums ${i === 0 ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>{formatARS(Number(b.amount))}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <AuctionPolicyModal open={policyOpen} onClose={() => setPolicyOpen(false)} />
    </div>
  );
}

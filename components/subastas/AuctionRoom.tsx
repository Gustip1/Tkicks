"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { ImageCarousel } from '@/components/pdp/ImageCarousel';
import { HapticLayer } from '@/components/HapticLayer';
import { AuctionBoard } from '@/components/subastas/AuctionBoard';
import { AuctionDock } from '@/components/subastas/AuctionDock';
import { AuctionPolicyTrigger } from '@/components/subastas/AuctionPolicy';
import { BidSheet } from '@/components/subastas/BidSheet';
import { LAST_CALL_MS } from '@/components/subastas/Clock';
import { RuleList } from '@/components/subastas/RuleList';
import { useServerClock } from '@/components/subastas/useServerClock';
import { launchPaper } from '@/components/raffles/paper';
import { auctionRules, formatWhen, phaseOf, spanText, standingOf, type PublicAuction } from '@/lib/auctions/shared';
import { trackEvent } from '@/lib/analytics/track';
import { waLink } from '@/lib/contact';
import { haptic } from '@/lib/haptics';
import { cn, formatARS, sizeLabel } from '@/lib/utils';

/** Las pujas hechas desde este navegador: así la página sabe si vas ganando */
const MINE_KEY = 'tk-pujas';
const SHORT_LIST = 6;

function readMine(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(MINE_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/**
 * La página de una subasta. El marcador negro manda: en escritorio queda fijo a la
 * derecha; en el celular va debajo de la foto y, cuando su botón no se ve, lo
 * reemplaza el chico pegado abajo. Todo se pone al día solo cada pocos segundos.
 */
export function AuctionRoom({ initial, serverNow }: { initial: PublicAuction; serverNow: number }) {
  const [auction, setAuction] = useState(initial);
  const { now, sync } = useServerClock(serverNow, auction.endAt);
  const [checkedAt, setCheckedAt] = useState(serverNow);
  const [mine, setMine] = useState<string[]>([]);
  const [bidding, setBidding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [docked, setDocked] = useState(false);
  /** El botón del marcador grande quedó más abajo de la pantalla (no pasó todavía) */
  const [above, setAbove] = useState(true);
  const [all, setAll] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const cta = useRef<HTMLButtonElement>(null);
  const latest = useRef(initial);

  const end = new Date(auction.endAt).getTime();
  const phase = phaseOf(auction, now);
  const standing = standingOf(auction.bids, mine);
  // A la hora en punto puede haber entrado una última puja: el resultado vale recién al volver a preguntar
  const settled = phase === 'over' && (auction.status !== 'active' || checkedAt >= end);
  const lastCall = phase === 'live' && end - now <= LAST_CALL_MS;

  useEffect(() => {
    setMine(readMine());
    trackEvent('auction_view', 'auction', { auction_id: initial.id, title: initial.title });
  }, [initial.id, initial.title]);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/auctions/${initial.id}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { auction: PublicAuction; now: number };
      const before = latest.current;
      if (new Date(data.auction.endAt).getTime() > new Date(before.endAt).getTime() + 1000) {
        setNotice(data.auction.bidCount > before.bidCount && data.auction.snipeExtend > 0 ? `Entró una puja sobre la hora: el reloj volvió a ${spanText(data.auction.snipeExtend)}.` : 'La subasta se extendió.');
      }
      latest.current = data.auction;
      setAuction(data.auction);
      setCheckedAt(data.now);
      sync(data.now);
    } catch {
      /* sin conexión: se vuelve a intentar en la próxima */
    }
  }, [initial.id, sync]);

  // Más seguido cuando se define; nada con la pestaña escondida
  const every = phase !== 'live' ? (settled ? 30_000 : 2_000) : lastCall ? 2_000 : 5_000;
  useEffect(() => {
    if (phase === 'cancelled') return;
    const run = () => {
      if (!document.hidden) void load();
    };
    const timer = setInterval(run, every);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [every, load, phase]);
  useEffect(() => {
    if (phase === 'over') void load();
  }, [phase, load]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 9000);
    return () => clearTimeout(t);
  }, [notice]);

  // Te superaron: un toque de vibración. Ganaste: el festejo, una sola vez
  const was = useRef(standing);
  useEffect(() => {
    if (was.current === 'winning' && standing === 'outbid') haptic(40);
    was.current = standing;
  }, [standing]);
  useEffect(() => {
    if (!settled || standing !== 'winning') return;
    const key = `tk-subasta-festejo-${initial.id}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      /* sin almacenamiento: festeja igual */
    }
    launchPaper();
    haptic(30);
  }, [settled, standing, initial.id]);

  // Celular: el marcador chico aparece cuando el botón del grande no está a la vista
  useEffect(() => {
    const el = cta.current ?? board.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        setDocked(!e.isIntersecting);
        // Al esconderse conserva el tono: si no, cambiaría de color mientras se va
        if (!e.isIntersecting) setAbove(e.boundingClientRect.top > 0);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [phase, standing]);

  const placed = (bid: { id: string; amount: number; endAt: string }) => {
    const ids = [bid.id, ...readMine()].slice(0, 60);
    try {
      localStorage.setItem(MINE_KEY, JSON.stringify(ids));
    } catch {
      /* sin almacenamiento: vale mientras la página siga abierta */
    }
    setMine(ids);
    // Se ve en el acto; la lectura que sigue trae lo mismo desde la base
    setAuction((a) => {
      const next = { ...a, price: bid.amount, bidCount: a.bidCount + 1, bidders: Math.max(1, a.bidders), endAt: bid.endAt, bids: [{ id: bid.id, who: 0, amount: bid.amount, at: new Date(now).toISOString() }, ...a.bids] };
      if (new Date(bid.endAt).getTime() > new Date(a.endAt).getTime() + 1000) setNotice(`Pujaste sobre la hora: el reloj volvió a ${spanText(a.snipeExtend)}.`);
      latest.current = next;
      return next;
    });
    setBidding(false);
    haptic(20);
    trackEvent('auction_bid', 'auction', { auction_id: auction.id, title: auction.title, amount_ars: bid.amount });
    // Después de que la hoja suelta la página: el sello cae a la vista
    setTimeout(() => board.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 280);
    void load();
  };

  const canBid = phase === 'live' && standing !== 'winning';
  const label = standing === 'outbid' ? 'Volver a pujar' : 'Pujar';
  const shown = all ? auction.bids : auction.bids.slice(0, SHORT_LIST);

  return (
    <div className="mx-auto max-w-[1200px] pb-28 lg:pb-16">
      <Link href="/subastas" className="-ml-1 mb-1 inline-flex min-h-[44px] items-center gap-0.5 text-[15px] tracking-[-0.016em] text-primary active:opacity-60 md:mb-3">
        <ChevronLeft className="h-4 w-4" aria-hidden /> Subastas
      </Link>

      <div className="grid grid-cols-1 gap-y-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-x-14 lg:gap-y-0">
        <div className="min-w-0">
          <ImageCarousel images={auction.images} frameClassName="aspect-square" />
        </div>

        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="lg:sticky lg:top-20">
            <h1 className="t-display text-gray-900 lg:text-[34px]">{auction.title}</h1>
            <p className="mt-1.5 text-[17px] tracking-[-0.022em] text-gray-600">
              {sizeLabel(auction.size)}
              {auction.sizeInfo && ` · ${auction.sizeInfo}`}
            </p>
            <div ref={board} className="mt-5 scroll-mt-20">
              <AuctionBoard auction={auction} now={now} phase={phase} standing={standing} settled={settled} notice={phase === 'live' ? notice : null}>
                {canBid && (
                  <button ref={cta} type="button" onClick={() => setBidding(true)} className="auction-cta relative mt-4">
                    {label}
                    <HapticLayer />
                  </button>
                )}
                {phase === 'over' && settled && standing === 'winning' && (
                  <a href={waLink(`Hola! Gané la subasta de ${auction.title} (${sizeLabel(auction.size).toLowerCase()}) con ${formatARS(auction.price)}.`)} target="_blank" rel="noopener noreferrer" className="auction-cta mt-4">
                    Escribirnos por WhatsApp
                  </a>
                )}
                {phase !== 'live' && standing !== 'winning' && (
                  <Link href="/subastas" className="auction-cta mt-4">
                    Ver otras subastas
                  </Link>
                )}
              </AuctionBoard>
            </div>
          </div>
        </div>

        <div className="min-w-0 lg:col-start-1">
          <section className="pt-4 md:pt-8 lg:pt-12" aria-labelledby="pujas">
            <h2 id="pujas" className="t-section text-gray-900">
              Pujas
            </h2>
            {auction.bids.length === 0 ? (
              <p className="mt-2 text-[17px] leading-[1.4] text-gray-600">Todavía no hay ninguna. Arranca en {formatARS(auction.startingPrice)}.</p>
            ) : (
              <ol className="mt-3 divide-y divide-[#d6d6d6] border-y border-[#d6d6d6] md:mt-5">
                {shown.map((b, i) => {
                  const me = mine.includes(b.id);
                  return (
                    <li key={b.id} className={cn('auction-row flex items-baseline justify-between gap-4 py-3.5', i === 0 ? 'text-gray-900' : 'text-gray-600')}>
                      <span className="min-w-0">
                        <span className={cn('block text-[17px] tracking-[-0.022em]', (i === 0 || me) && 'font-semibold text-gray-900')}>{me ? 'Vos' : `Participante ${b.who}`}</span>
                        <span className="mt-0.5 block text-[14px] text-gray-600">{formatWhen(b.at, now).replace(/^./, (c) => c.toUpperCase())}</span>
                      </span>
                      <span className={cn('shrink-0 tracking-[-0.022em] tabular-nums', i === 0 ? 'text-[21px] font-semibold' : 'text-[17px]')}>{formatARS(b.amount)}</span>
                    </li>
                  );
                })}
              </ol>
            )}
            {auction.bids.length > SHORT_LIST && !all && (
              <button type="button" onClick={() => setAll(true)} className="link-apple mt-4">
                Ver las {auction.bids.length} pujas
              </button>
            )}
          </section>

          <section className="pt-12 md:pt-16" aria-labelledby="como-funciona">
            <h2 id="como-funciona" className="t-section text-gray-900">
              Cómo funciona
            </h2>
            <div className="mt-4">
              <RuleList rules={auctionRules(auction, formatARS)} />
            </div>
            <p className="mt-5 text-[15px] leading-[1.43] text-gray-600 md:text-[17px]">
              Pujar es un compromiso de compra. <AuctionPolicyTrigger className="hit-44 text-primary underline underline-offset-2" label="Leer las bases" />
            </p>
          </section>

          {auction.description && (
            <section className="pt-12 md:pt-16" aria-labelledby="producto">
              <h2 id="producto" className="t-section text-gray-900">
                El producto
              </h2>
              <p className="mt-4 max-w-[60ch] whitespace-pre-line text-[17px] leading-[1.47] tracking-[-0.022em] text-gray-600">{auction.description}</p>
            </section>
          )}
        </div>
      </div>

      {phase === 'live' && (
        <AuctionDock shown={docked} light={above} image={auction.image} price={auction.price} ms={end - now} standing={standing} onOpen={() => board.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })}>
          {canBid && (
            <button type="button" onClick={() => setBidding(true)} className="btn-apple relative px-5 text-[16px]">
              Pujar
              <HapticLayer />
            </button>
          )}
        </AuctionDock>
      )}

      <BidSheet open={bidding && canBid} auction={auction} onClose={() => setBidding(false)} onPlaced={placed} onStale={load} />
    </div>
  );
}

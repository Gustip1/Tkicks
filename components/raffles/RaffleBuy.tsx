"use client";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Dices, Share } from 'lucide-react';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { HapticLayer } from '@/components/HapticLayer';
import { Count, Pesos } from '@/components/ui/Money';
import { RaffleTicket } from '@/components/raffles/RaffleTicket';
import { RaffleDock } from '@/components/raffles/RaffleDock';
import { RaffleSpin } from '@/components/raffles/RaffleSpin';
import { RaffleRules } from '@/components/raffles/RaffleRules';
import { cn, formatARS, sizeLabel, sizeName } from '@/lib/utils';
import { validPhone } from '@/lib/leads';
import { rememberedPhone, waLink } from '@/lib/contact';
import { trackEvent } from '@/lib/analytics/track';
import { haptic } from '@/lib/haptics';
import {
  allNumbers, calmText, digitsOf, formatDraw, HOLD_MINUTES, isOnSale, joinNumbers, lastNumber, MAX_NUMBERS_PER_PURCHASE, numberPages, padNumber, pageOf, PAGE_SIZE,
  type PublicRaffle, type RafflePrize,
} from '@/lib/raffles/shared';

const MINE_KEY = 'tk-rifas';

/** Las compras hechas desde este navegador, para volver a encontrar el ticket */
function readMine(): { id: string; raffle: string }[] {
  try {
    const v = JSON.parse(localStorage.getItem(MINE_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

const Cell = memo(function Cell({ n, digits, taken, chosen, found, onToggle }: { n: number; digits: number; taken: boolean; chosen: boolean; found: boolean; onToggle: (n: number) => void }) {
  return (
    <button
      type="button"
      data-number={n}
      disabled={taken}
      aria-pressed={chosen}
      aria-label={`Número ${padNumber(n, digits)}${taken ? ', ocupado' : ''}`}
      onClick={() => onToggle(n)}
      className={cn('raffle-cell', found && 'is-found')}
    >
      {padNumber(n, digits)}
    </button>
  );
});

function PrizeCard({ prize, chosen, single, onChoose, priority }: { prize: RafflePrize; chosen: boolean; single: boolean; onChoose: () => void; priority: boolean }) {
  return (
    <button type="button" role="radio" aria-checked={chosen} onClick={onChoose} className="raffle-prize block w-full text-left">
      <span className="raffle-prize-frame store-media relative block aspect-square w-full overflow-hidden">
        {prize.image && <Image src={prize.image} alt="" fill priority={priority} sizes={single ? '(max-width: 767px) 100vw, 420px' : '(max-width: 767px) 50vw, 260px'} className="object-contain mix-blend-multiply" />}
        <span className="raffle-check absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#1d1d1f] text-white md:right-3.5 md:top-3.5" aria-hidden>
          <Check className="h-[18px] w-[18px]" strokeWidth={2.5} />
        </span>
      </span>
      <span className="raffle-prize-text mt-2.5 block">
        <span className={cn('line-clamp-2 font-semibold leading-snug tracking-[-0.022em] text-gray-900', single ? 'text-[19px]' : 'text-[15px] sm:text-[17px]')}>{prize.title}</span>
        {prize.sizes.length > 0 && <span className="mt-0.5 line-clamp-1 text-[14px] leading-snug text-gray-600 sm:text-[15px]">{prize.sizes.length === 1 ? sizeLabel(prize.sizes[0]) : `Talles ${prize.sizes.map(sizeName).join(', ')}`}</span>}
      </span>
    </button>
  );
}

/**
 * La página de una rifa a la venta: premio, número, datos. El ticket se va
 * llenando con lo que la persona elige y no se pierde de vista: en escritorio
 * queda fijo a la derecha; en el celular está arriba de todo y, al bajar, sigue
 * en chico pegado abajo (`RaffleDock`), con el botón del paso que falta.
 */
export function RaffleBuy({ raffle }: { raffle: PublicRaffle }) {
  const router = useRouter();
  const digits = digitsOf(raffle);
  const pages = useMemo(() => numberPages(raffle), [raffle]);
  const [taken, setTaken] = useState<Set<number>>(() => new Set(raffle.taken));
  const [prizeId, setPrizeId] = useState<string | null>(raffle.prizes.length === 1 ? raffle.prizes[0].id : null);
  const [size, setSize] = useState<string | null>(null);
  const [numbers, setNumbers] = useState<number[]>([]);
  const [page, setPage] = useState(0);
  const [found, setFound] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [mine, setMine] = useState<string | null>(null);
  const [onSale, setOnSale] = useState(() => isOnSale(raffle));
  const [shared, setShared] = useState(false);
  const [docked, setDocked] = useState(false);
  const ticketRef = useRef<HTMLDivElement>(null);
  const prizesRef = useRef<HTMLElement>(null);
  const sizesRef = useRef<HTMLDivElement>(null);
  const numbersRef = useRef<HTMLElement>(null);

  const prize = raffle.prizes.find((p) => p.id === prizeId) ?? null;
  // Con un solo talle no hay nada que elegir
  const chosenSize = prize ? (prize.sizes.length === 1 ? prize.sizes[0] : size) : null;
  const free = useMemo(() => allNumbers(raffle).filter((n) => !taken.has(n)), [raffle, taken]);
  const freeLabels = useMemo(() => free.map((n) => padNumber(n, digits)), [free, digits]);
  const total = numbers.length * raffle.priceArs;
  const step: 'prize' | 'size' | 'number' | 'ready' = !prize ? 'prize' : prize.sizes.length > 1 && !size ? 'size' : numbers.length === 0 ? 'number' : 'ready';

  useEffect(() => {
    setMine(readMine().find((m) => m.raffle === raffle.id)?.id ?? null);
    trackEvent('raffle_view', 'raffle', { slug: raffle.slug });
  }, [raffle.id, raffle.slug]);

  // Lo que se ocupa mientras la persona elige desaparece solo de la grilla
  const applyTaken = useCallback(
    (list: number[]) => {
      const next = new Set(list);
      setTaken(next);
      setNumbers((mineNow) => {
        const lost = mineNow.filter((n) => next.has(n));
        if (!lost.length) return mineNow;
        setNotice(lost.length === 1 ? `El ${padNumber(lost[0], digits)} se acaba de ocupar. Elegí otro.` : `${joinNumbers(lost, digits, true).replace('el', 'El')} se acaban de ocupar. Elegí otros.`);
        return mineNow.filter((n) => !next.has(n));
      });
    },
    [digits]
  );

  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.hidden) return;
      setOnSale(isOnSale({ ...raffle, taken: [] }));
      try {
        const res = await fetch(`/api/rifas/${encodeURIComponent(raffle.slug)}`);
        if (!res.ok || stop) return;
        const data = (await res.json()) as { status: string; taken: number[] };
        applyTaken(data.taken);
        // Se sorteó o se cerró con la página abierta: se vuelve a pedir entera
        if (data.status !== raffle.status) router.refresh();
      } catch {
        /* sin conexión: se vuelve a intentar en la próxima */
      }
    };
    const timer = setInterval(load, 20_000);
    document.addEventListener('visibilitychange', load);
    return () => {
      stop = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, [raffle, router, applyTaken]);

  // Celular: cuando el ticket grande ya no se ve, lo reemplaza el chico de abajo
  useEffect(() => {
    const el = ticketRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setDocked(e.intersectionRatio < 0.4 && e.boundingClientRect.top < 0), { threshold: [0, 0.4] });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const toggle = useCallback((n: number) => {
    setNotice(null);
    haptic();
    setNumbers((prev) => {
      if (prev.includes(n)) return prev.filter((x) => x !== n);
      if (prev.length >= MAX_NUMBERS_PER_PURCHASE) {
        setNotice(`Podés comprar hasta ${MAX_NUMBERS_PER_PURCHASE} números por vez.`);
        return prev;
      }
      return [...prev, n].sort((a, b) => a - b);
    });
  }, []);

  /** Lleva la grilla hasta un número y lo marca un instante */
  const show = useCallback(
    (n: number) => {
      setPage(pageOf(raffle, n));
      setFound(n);
      // Dos cuadros: primero se dibuja su tramo, después se va hasta ahí
      requestAnimationFrame(() => requestAnimationFrame(() => {
        document.querySelector(`[data-number="${n}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }));
    },
    [raffle]
  );
  useEffect(() => {
    if (found === null) return;
    const t = setTimeout(() => setFound(null), 1400);
    return () => clearTimeout(t);
  }, [found]);

  const find = (value: string) => {
    const clean = value.replace(/\D/g, '').slice(0, digits);
    setSearch(clean);
    setNotice(null);
    if (clean.length < digits) return;
    const n = Number(clean);
    if (n < raffle.firstNumber || n > lastNumber(raffle)) return setNotice(`Los números van del ${padNumber(raffle.firstNumber, digits)} al ${lastNumber(raffle)}.`);
    if (taken.has(n)) setNotice(`El ${clean} ya está ocupado.`);
    else if (!numbers.includes(n)) toggle(n);
    show(n);
  };

  const choosePrize = (id: string) => {
    haptic();
    if (id !== prizeId) setSize(null);
    setPrizeId(id);
    trackEvent('raffle_prize_chosen', 'raffle', { slug: raffle.slug });
  };

  const goTo = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  const next = () => {
    if (step === 'prize') goTo(prizesRef.current);
    else if (step === 'size') sizesRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else if (step === 'number') goTo(numbersRef.current);
    else setCheckout(true);
  };
  const nextLabel = { prize: 'Elegí tu premio', size: 'Elegí el talle', number: 'Elegí tu número', ready: numbers.length === 1 ? 'Comprar número' : 'Comprar números' }[step];

  const share = async () => {
    const url = window.location.href.split(/[?#]/)[0];
    try {
      if (navigator.share) await navigator.share({ title: raffle.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShared(true);
        setTimeout(() => setShared(false), 2000);
      }
      trackEvent('raffle_shared', 'raffle', { slug: raffle.slug });
    } catch {
      /* cerró el menú de compartir */
    }
  };

  const left = raffle.totalNumbers - taken.size;
  const range = pages[page] ?? pages[0];
  const visible = useMemo(() => allNumbers(raffle).filter((n) => n >= range.from && n <= range.to), [raffle, range.from, range.to]);

  const selling = onSale && left > 0;
  const canDraw = free.length > numbers.length && numbers.length < MAX_NUMBERS_PER_PURCHASE;
  const spin = () => {
    setNotice(null);
    setSpinning(true);
  };
  const ticket = (
    <RaffleTicket
      alive
      numbers={numbers.map((n) => padNumber(n, digits))}
      digits={digits}
      prize={prize?.title ?? null}
      size={chosenSize}
      image={prize?.image}
      label="Tu ticket"
      pick={{ prizes: raffle.prizes, chosen: prizeId, onChoose: choosePrize, onMore: () => goTo(prizesRef.current), free: freeLabels, onRandom: canDraw ? spin : undefined }}
    />
  );
  const cta = (className: string) => (
    <button type="button" onClick={next} className={cn('btn-apple relative', className)}>
      {nextLabel}
      <HapticLayer />
    </button>
  );

  return (
    <div className="pb-28 pt-3 md:pt-0 lg:pb-16">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_372px] lg:gap-14">
        <div className="min-w-0">
          <header>
            <h1 className="t-display text-gray-900">{raffle.title}</h1>
            {raffle.description && <p className="mt-2 max-w-[52ch] whitespace-pre-line text-[17px] leading-[1.4] text-gray-600">{calmText(raffle.description, raffle.prizes)}</p>}
            {mine && (
              <Link href={`/rifas/numero/${mine}`} className="link-apple mt-3">
                Ver el número que compraste
              </Link>
            )}
          </header>

          {/* El ticket que se va llenando (celular) */}
          {selling && (
            <div ref={ticketRef} className="raffle-print mt-5 max-w-[420px] scroll-mt-4 lg:hidden">
              {ticket}
            </div>
          )}

          {/* Lo que hay que saber antes de elegir */}
          <div className="mt-5 rounded-[22px] bg-parchment p-5 md:mt-8 md:rounded-[28px] md:p-7">
            <div className="flex items-end justify-between gap-4">
              <p>
                <span className="block text-[34px] font-semibold leading-none tracking-[-0.035em] tabular-nums text-gray-900 md:text-[44px]">{formatARS(raffle.priceArs)}</span>
                <span className="mt-1.5 block text-[15px] text-gray-600">cada número</span>
              </p>
              <button type="button" onClick={share} className="hit-44 inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[15px] text-primary transition-transform duration-150 active:scale-[0.97]">
                <Share className="h-4 w-4" aria-hidden />
                <span aria-live="polite">{shared ? 'Link copiado' : 'Compartir'}</span>
              </button>
            </div>
            {/* Sin ventas todavía, una barra vacía solo dice que no compró nadie */}
            {taken.size > 0 && (
              <div className="mb-2.5 mt-5 h-1.5 overflow-hidden rounded-full bg-[#d6d6d6]" aria-hidden>
                <div className="raffle-bar h-full w-full rounded-full bg-[#1d1d1f]" style={{ transform: `scaleX(${(taken.size / raffle.totalNumbers).toFixed(4)})` }} />
              </div>
            )}
            <p className={cn('text-[15px] font-semibold tracking-[-0.016em] text-gray-900', taken.size === 0 && 'mt-4')}>
              {left === 1 ? 'Queda' : 'Quedan'} <Count value={left} /> de {raffle.totalNumbers}
            </p>
            <p className="mt-1 text-[15px] leading-snug text-gray-600">
              {raffle.drawsAt ? `Se sortea el ${formatDraw(raffle.drawsAt)}.` : 'Se sortea cuando se vendan todos los números.'}
              {raffle.drawInfo && ` ${raffle.drawInfo}`}
            </p>
          </div>

          {!selling ? (
            <div className="mt-8 rounded-[22px] bg-parchment px-6 py-10 text-center md:rounded-[28px]">
              <p className="t-tagline text-gray-900">{left === 0 ? 'Se vendieron todos los números' : 'Ya no se venden números'}</p>
              <p className="mx-auto mt-1.5 max-w-[34ch] text-[15px] text-gray-600">El número que salga lo vas a ver en esta página.</p>
            </div>
          ) : (
            <>
              {/* Premio */}
              <section ref={prizesRef} aria-labelledby="premio" className="pt-10 md:scroll-mt-20 md:pt-14">
                <h2 id="premio" className="t-section text-gray-900">
                  {raffle.prizes.length === 1 ? 'El premio' : 'Elegí tu premio'}
                </h2>
                {raffle.prizes.length > 1 && <p className="mt-1.5 text-[15px] leading-snug text-gray-600 md:text-[17px]">Si sale tu número, te llevás el que elijas ahora.</p>}
                <div
                  role="radiogroup"
                  aria-labelledby="premio"
                  data-chosen={Boolean(prize) && raffle.prizes.length > 1}
                  data-odd={raffle.prizes.length > 1 && raffle.prizes.length % 2 === 1}
                  className={cn('raffle-prizes mt-4 grid gap-x-2.5 gap-y-6 md:mt-6 md:gap-x-5 md:gap-y-9', raffle.prizes.length === 1 ? 'grid-cols-1 sm:max-w-[420px]' : raffle.prizes.length === 2 || raffle.prizes.length === 4 ? 'grid-cols-2 xl:grid-cols-4' : 'grid-cols-2 md:grid-cols-3')}
                >
                  {raffle.prizes.map((p, i) => (
                    <PrizeCard key={p.id} prize={p} chosen={p.id === prizeId} single={raffle.prizes.length === 1} priority={i < 4} onChoose={() => choosePrize(p.id)} />
                  ))}
                </div>
                {prize && (
                  <div ref={sizesRef} key={prize.id} className="step-enter mt-6">
                    {prize.sizes.length > 1 && (
                      <>
                        <h3 className="text-[17px] font-semibold tracking-[-0.022em] text-gray-900">¿Qué talle querés?</h3>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {prize.sizes.map((s) => (
                            <button key={s} type="button" aria-pressed={size === s} onClick={() => { haptic(); setSize(s); }} className="pill-apple min-w-[56px]">
                              {sizeName(s)}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    {prize.sizes.length === 1 && <p className="text-[15px] text-gray-600">{sizeLabel(prize.sizes[0])}</p>}
                    {prize.productSlug && (
                      <Link href={`/producto/${prize.productSlug}`} prefetch={false} target="_blank" className="link-apple mt-3 text-[15px]">
                        Ver fotos y talles
                      </Link>
                    )}
                  </div>
                )}
              </section>

              {/* Número */}
              <section ref={numbersRef} aria-labelledby="numero" className="pt-12 md:scroll-mt-20 md:pt-16">
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                  <h2 id="numero" className="t-section text-gray-900">
                    Elegí tu número
                  </h2>
                  <button type="button" onClick={spin} disabled={!canDraw} className="btn-apple relative disabled:opacity-40">
                    <Dices className="h-[18px] w-[18px]" aria-hidden />
                    Sacar uno al azar
                    <HapticLayer />
                  </button>
                </div>

                {raffle.totalNumbers > PAGE_SIZE && (
                  <div className="mt-4">
                    <label htmlFor="buscar-numero" className="sr-only">
                      Buscar un número
                    </label>
                    <input id="buscar-numero" value={search} onChange={(e) => find(e.target.value)} inputMode="numeric" autoComplete="off" placeholder={`Buscá el tuyo (${digits} cifras)`} className="field" />
                    {pages.length > 1 && (
                      <div className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5" role="group" aria-label="Tramos de números">
                        {pages.map((p, i) => (
                          <button key={p.from} type="button" aria-pressed={i === page} onClick={() => setPage(i)} className="pill-apple w-full px-0 tabular-nums">
                            {padNumber(p.from, digits)} a {padNumber(p.to, digits)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <p role="status" className={cn('text-[15px] font-semibold text-[#b64400]', notice && 'mt-4')}>
                  {notice}
                </p>

                <div key={range.from} className="step-enter mt-4 grid grid-cols-5 gap-1.5 sm:grid-cols-10 sm:gap-2">
                  {visible.map((n) => (
                    <Cell key={n} n={n} digits={digits} taken={taken.has(n)} chosen={numbers.includes(n)} found={found === n} onToggle={toggle} />
                  ))}
                </div>
                <p className="mt-4 text-[14px] text-gray-600">Los tachados ya tienen dueño. Podés llevarte hasta {MAX_NUMBERS_PER_PURCHASE} números por compra.</p>
              </section>
            </>
          )}

          {/* Bases */}
          <section aria-labelledby="bases" className="pt-12 md:pt-16">
            <h2 id="bases" className="t-section text-gray-900">
              Cómo funciona
            </h2>
            <RaffleRules rules={raffle.rules} className="mt-4 max-w-[60ch] space-y-2.5 text-[15px] leading-[1.43] tracking-[-0.016em] text-gray-600 md:text-[17px]" />
            {raffle.permit && <p className="mt-5 text-[15px] text-gray-900">Autorización: {raffle.permit}</p>}
            <a href={waLink(`Hola! Tengo una consulta sobre la rifa "${raffle.title}".`)} target="_blank" rel="noopener noreferrer" className="link-apple mt-5 text-[15px] md:text-[17px]">
              Consultanos por WhatsApp
            </a>
          </section>
        </div>

        {/* El ticket que se va llenando (escritorio) */}
        {selling && (
          <aside className="hidden lg:block" aria-label="Tu ticket">
            <div className="sticky top-20">
              {ticket}
              <div className="mt-5 flex items-baseline justify-between px-1">
                <span className="text-[17px] text-gray-600">Total</span>
                <span className="text-[28px] font-semibold tracking-[-0.03em] tabular-nums text-gray-900">
                  <Pesos value={total} />
                </span>
              </div>
              {cta('mt-4 w-full')}
            </div>
          </aside>
        )}
      </div>

      {/* Celular: con el ticket grande a la vista, el precio y el paso que falta; al bajar, el ticket chico */}
      {selling && (
        <div className="lg:hidden">
          <div className="raffle-buybar material-buybar" data-shown={!docked}>
            <p className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold leading-tight tracking-[-0.022em] tabular-nums text-gray-900">{numbers.length ? <Pesos value={total} /> : formatARS(raffle.priceArs)}</span>
              <span className="block text-[13px] leading-snug text-gray-600">{numbers.length ? (numbers.length === 1 ? 'un número' : `${numbers.length} números`) : 'cada número'}</span>
            </p>
            {cta('shrink-0 px-[18px] text-[16px]')}
          </div>
          <RaffleDock shown={docked} numbers={numbers} digits={digits} image={prize?.image} price={raffle.priceArs} total={total} onOpen={() => goTo(ticketRef.current)}>
            {cta('px-4 text-[15px]')}
          </RaffleDock>
        </div>
      )}

      <RaffleSpin
        open={spinning}
        free={free.filter((n) => !numbers.includes(n))}
        digits={digits}
        onClose={() => setSpinning(false)}
        onKeep={(n) => {
          setSpinning(false);
          toggle(n);
          // Después de que la hoja devuelve el foco y suelta la página
          setTimeout(() => show(n), 280);
        }}
      />

      <CheckoutSheet
        open={checkout}
        onClose={() => setCheckout(false)}
        raffle={raffle}
        prize={prize}
        size={chosenSize}
        numbers={numbers}
        digits={digits}
        total={total}
        onBusy={(busy, text) => {
          setCheckout(false);
          applyTaken([...Array.from(taken), ...busy]);
          if (!busy.length) setNotice(text);
          goTo(numbersRef.current);
        }}
        onReserved={(id) => {
          try {
            localStorage.setItem(MINE_KEY, JSON.stringify([{ id, raffle: raffle.id }, ...readMine()].slice(0, 20)));
          } catch {
            /* sin almacenamiento: el link del ticket sigue sirviendo */
          }
          trackEvent('raffle_reserved', 'raffle', { slug: raffle.slug, numbers: numbers.length, amount_ars: total });
          haptic(20);
          router.push(`/rifas/numero/${id}`);
        }}
      />
    </div>
  );
}

type Field = 'name' | 'phone' | 'email' | 'accept';

function CheckoutSheet({
  open, onClose, raffle, prize, size, numbers, digits, total, onBusy, onReserved,
}: {
  open: boolean;
  onClose: () => void;
  raffle: PublicRaffle;
  prize: RafflePrize | null;
  size: string | null;
  numbers: number[];
  digits: number;
  total: number;
  onBusy: (busy: number[], text: string) => void;
  onReserved: (id: string) => void;
}) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', accept: false });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) setForm((f) => ({ ...f, phone: f.phone || rememberedPhone() }));
  }, [open]);

  const set = (patch: Partial<typeof form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || !prize) return;
    const found: typeof errors = {};
    if (form.name.trim().split(/\s+/).length < 2) found.name = 'Poné tu nombre y apellido.';
    if (!validPhone(form.phone)) found.phone = 'Revisá el número, con el código de área.';
    if (form.email.trim() && !/^\S+@\S+\.\S+$/.test(form.email.trim())) found.email = 'Revisá el email.';
    if (!form.accept) found.accept = 'Para comprar tenés que ser mayor de 18 y aceptar las bases.';
    setErrors(found);
    setFailure(null);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`rifa-${first}`)?.focus();
      return;
    }
    setSending(true);
    try {
      const res = await fetch('/api/rifas/reservar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raffleId: raffle.id, prizeId: prize.id, size, numbers, name: form.name.trim(), phone: form.phone, email: form.email.trim(), accept: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.id) {
        // El botón sigue ocupado hasta que abre el ticket: no se reserva dos veces
        onReserved(data.id);
        return;
      }
      setSending(false);
      if (data?.code === 'NUMEROS_OCUPADOS') onBusy(data.busy ?? [], data.error);
      else setFailure(data?.error || 'No pudimos reservar tus números. Probá de nuevo.');
    } catch {
      setSending(false);
      setFailure('Sin conexión. Probá de nuevo.');
    }
  };

  const field = (key: 'name' | 'phone' | 'email', label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label htmlFor={`rifa-${key}`} className="field-label">
        {label}
      </label>
      <input
        id={`rifa-${key}`}
        value={form[key]}
        onChange={(e) => set({ [key]: e.target.value } as Partial<typeof form>)}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `rifa-${key}-error` : undefined}
        className="field"
        {...props}
      />
      {errors[key] && (
        <p id={`rifa-${key}-error`} className="field-error">
          {errors[key]}
        </p>
      )}
    </div>
  );

  return (
    <Sheet open={open} onClose={sending ? undefined : onClose} labelledBy="rifa-datos" size="lg">
      <form onSubmit={submit} noValidate>
        <SheetHandleArea className="px-6 pt-3 sm:px-8 sm:pt-8">
          <h2 id="rifa-datos" className="pr-10 text-[26px] font-semibold leading-tight tracking-[-0.02em]">
            {numbers.length === 1 ? `Reservá el ${padNumber(numbers[0], digits)}` : `Reservá tus ${numbers.length} números`}
          </h2>
          <p className="mt-1.5 text-[15px] leading-snug text-gray-600">
            {numbers.length > 1 ? `${joinNumbers(numbers, digits)}, por ` : 'Por '}
            {prize?.title}
            {size && `, ${sizeLabel(size).toLowerCase()}`}.
          </p>
        </SheetHandleArea>
        <div className="space-y-4 px-6 pb-2 pt-5 sm:px-8 sm:pb-8">
          {field('name', 'Nombre y apellido', { autoComplete: 'name', autoCapitalize: 'words', maxLength: 80 })}
          {field('phone', 'WhatsApp', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', placeholder: '264 480 2994', maxLength: 30 })}
          {field('email', 'Email (opcional)', { type: 'email', inputMode: 'email', autoComplete: 'email', maxLength: 120 })}
          <div>
            <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-[15px] leading-[1.43] text-gray-700">
              <input
                id="rifa-accept"
                type="checkbox"
                checked={form.accept}
                onChange={(e) => set({ accept: e.target.checked })}
                aria-invalid={Boolean(errors.accept)}
                aria-describedby={errors.accept ? 'rifa-accept-error' : undefined}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[#0071e3]"
              />
              <span>Soy mayor de 18 años y acepto las bases de la rifa.</span>
            </label>
            {errors.accept && (
              <p id="rifa-accept-error" className="field-error">
                {errors.accept}
              </p>
            )}
            <details className="faq-item group">
              <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 text-[15px] text-primary [&::-webkit-details-marker]:hidden">
                Leer las bases
                <span className="transition-transform duration-200 group-open:rotate-90" aria-hidden>
                  ›
                </span>
              </summary>
              <RaffleRules rules={raffle.rules} />
            </details>
          </div>
          {failure && (
            <p role="alert" className="text-[15px] font-semibold text-[#d70015]">
              {failure}
            </p>
          )}
          <button type="submit" disabled={sending} className="btn-apple w-full disabled:opacity-60">
            {sending ? 'Reservando' : `Reservar por ${formatARS(total)}`}
          </button>
          <p className="text-center text-[14px] leading-snug text-gray-600">Ahora te mostramos el alias para transferir. Te guardamos {numbers.length === 1 ? 'el número' : 'los números'} {HOLD_MINUTES / 60} horas.</p>
        </div>
      </form>
    </Sheet>
  );
}

"use client";
import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Clock } from '@/components/subastas/Clock';
import { Pesos } from '@/components/ui/Money';
import { useServerClock } from '@/components/subastas/useServerClock';
import { formatWhen, phaseOf, timeLabel, type AuctionSummary } from '@/lib/auctions/shared';
import { waLink } from '@/lib/contact';
import { cn, sizeLabel } from '@/lib/utils';
import calco from '@/public/marca/logo-calco.svg';

const bidsText = (n: number) => (n === 0 ? 'Todavía sin pujas' : n === 1 ? '1 puja' : `${n} pujas`);
const priceLabel = (a: AuctionSummary) => (a.bidCount === 0 ? 'Precio de salida' : 'Puja más alta');

/** La que termina antes: foto grande y marcador negro. Toda la tarjeta se toca */
function Feature({ a, now }: { a: AuctionSummary; now: number }) {
  return (
    <Link href={`/subastas/${a.id}`} className="auction-feature">
      <div className="auction-feature-photo">
        {a.image && <Image src={a.image} alt={a.title} fill priority sizes="(max-width: 767px) 100vw, 50vw" className={cn('mix-blend-multiply', a.sneaker ? 'object-cover' : 'object-contain')} />}
      </div>
      <div className="auction-feature-copy">
        <h2 className="text-[26px] font-semibold leading-[1.08] tracking-[-0.028em] text-white md:text-[40px]">{a.title}</h2>
        <p className="mt-1.5 text-[15px] leading-snug text-[#a1a1a6] md:text-[17px]">
          {sizeLabel(a.size)}
          {a.sizeInfo && ` · ${a.sizeInfo}`}
        </p>
        <p className="mt-6 text-[15px] leading-tight text-[#a1a1a6]">Termina {formatWhen(a.endAt, now)}</p>
        <div className="mt-2.5 md:max-w-[420px]">
          <Clock ms={new Date(a.endAt).getTime() - now} />
        </div>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-5">
          <div>
            <p className="text-[15px] leading-tight text-[#a1a1a6]">{priceLabel(a)}</p>
            <p className="mt-1 text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-white md:text-[56px]">
              <Pesos value={a.price} />
            </p>
          </div>
          <span className="inline-flex min-h-[48px] items-center rounded-full bg-white px-7 text-[17px] text-black">Pujar</span>
        </div>
      </div>
    </Link>
  );
}

function Card({ a, now }: { a: AuctionSummary; now: number }) {
  return (
    <Link href={`/subastas/${a.id}`} className="store-card block">
      <div className="store-media relative aspect-square overflow-hidden">
        {a.image && <Image src={a.image} alt={a.title} fill sizes="(max-width: 767px) 50vw, (max-width: 1279px) 33vw, 25vw" className="object-contain mix-blend-multiply" />}
        <span className="absolute left-2.5 top-2.5 rounded-full bg-black px-2.5 py-1.5 text-[13px] font-semibold leading-none tabular-nums text-white md:left-4 md:top-4">
          <span className="sr-only">Termina en </span>
          {timeLabel(new Date(a.endAt).getTime() - now)}
        </span>
      </div>
      <div className="pt-3">
        <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.016em] text-gray-900 md:text-[17px]">{a.title}</h2>
        <p className="mt-0.5 text-[13px] text-gray-600 md:text-[15px]">{sizeLabel(a.size)}</p>
        <p className="mt-2 text-[13px] text-gray-600">{priceLabel(a)}</p>
        <p className="text-[21px] font-semibold leading-tight tracking-[-0.03em] tabular-nums text-gray-900 md:text-[24px]">
          <Pesos value={a.price} />
        </p>
        <p className="mt-0.5 text-[13px] text-gray-600">{bidsText(a.bidCount)}</p>
      </div>
    </Link>
  );
}

/** Sin subastas: la marca, qué es esto y cómo enterarse de la próxima */
function Empty() {
  return (
    <div className="auction-empty">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={calco.src} alt="Tkicks" width={calco.width} height={calco.height} className="h-auto w-[min(250px,68%)] -rotate-[5deg] md:w-[320px]" />
      <h2 className="mt-9 text-[28px] font-semibold leading-[1.08] tracking-[-0.028em] text-white md:mt-12 md:text-[44px]">Ahora no hay subastas en marcha</h2>
      <p className="mt-2.5 max-w-[34ch] text-[17px] leading-[1.4] text-[#a1a1a6] md:text-[21px]">Escribinos y te avisamos por WhatsApp cuando abramos la próxima.</p>
      <div className="mt-7 flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
        <a href={waLink('Hola! Avisame cuando abran la próxima subasta.')} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-white px-7 text-[17px] text-black transition-transform duration-150 active:scale-[0.97]">
          Avisame por WhatsApp
        </a>
        <Link href="/ofertas" className="inline-flex min-h-[48px] items-center justify-center rounded-full px-7 text-[17px] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.4)] transition-transform duration-150 active:scale-[0.97]">
          Ver ofertas
        </Link>
      </div>
    </div>
  );
}

/** Las subastas en marcha, al día sin recargar. `initial` en null: el servidor no las pudo leer. */
export function AuctionList({ initial, serverNow }: { initial: AuctionSummary[] | null; serverNow: number }) {
  const [items, setItems] = useState(initial);
  const [failed, setFailed] = useState(initial === null);
  const { now, sync } = useServerClock(serverNow);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/auctions', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { auctions: AuctionSummary[]; now: number };
      setItems(data.auctions);
      sync(data.now);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [sync]);

  const live = (items ?? []).filter((a) => phaseOf(a, now) === 'live');
  const some = live.length > 0;
  useEffect(() => {
    const run = () => {
      if (!document.hidden) void load();
    };
    const timer = setInterval(run, some ? 10_000 : 30_000);
    document.addEventListener('visibilitychange', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
    };
  }, [load, some]);

  // Con algo ya cargado, un corte de conexión no borra la lista
  if (!items && failed)
    return (
      <div className="rounded-[22px] bg-parchment px-6 py-10 text-center md:rounded-[28px] md:py-16" role="alert">
        <p className="t-tagline text-gray-900">No pudimos cargar las subastas</p>
        <button type="button" onClick={load} className="btn-apple mt-5">
          Probar de nuevo
        </button>
      </div>
    );
  if (!some) return <Empty />;

  const [first, ...rest] = live;
  return (
    <>
      <Feature a={first} now={now} />
      {rest.length > 0 && (
        <div className="product-grid mt-8 md:mt-14">
          {rest.map((a) => (
            <Card key={a.id} a={a} now={now} />
          ))}
        </div>
      )}
    </>
  );
}

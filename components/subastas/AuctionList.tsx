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

/** Cuando hay una sola: foto grande y marcador negro. Toda la tarjeta se toca */
function Feature({ a, now }: { a: AuctionSummary; now: number }) {
  return (
    <Link href={`/subastas/${a.id}`} className="auction-feature">
      <div className="auction-feature-photo" data-square={!a.sneaker}>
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

/** Con dos o más: todas iguales, una al lado de la otra. Ninguna se destaca */
function Card({ a, now, wide, priority }: { a: AuctionSummary; now: number; wide: boolean; priority: boolean }) {
  const left = new Date(a.endAt).getTime() - now;
  return (
    <Link href={`/subastas/${a.id}`} className="auction-card">
      <div className="auction-card-photo">
        {a.image && (
          <Image
            src={a.image}
            alt={a.title}
            fill
            priority={priority}
            sizes={wide ? '(max-width: 1279px) 50vw, 28vw' : '(max-width: 767px) 50vw, (max-width: 1023px) 33vw, 25vw'}
            className={cn('mix-blend-multiply', a.sneaker ? 'object-cover' : 'object-contain')}
          />
        )}
        {/* En el celular el reloj de cuatro casilleros no entra: va corto, sobre la foto */}
        <span className="absolute left-2.5 top-2.5 rounded-full bg-black px-2.5 py-1.5 text-[13px] font-semibold leading-none tabular-nums text-white md:hidden">
          <span className="sr-only">Termina en </span>
          {timeLabel(left)}
        </span>
      </div>
      <div className="auction-card-copy">
        <h2 className="auction-card-title line-clamp-2">{a.title}</h2>
        <p className="mt-1 text-[13px] leading-snug text-[#a1a1a6] md:text-[15px]">{sizeLabel(a.size)}</p>
        <div className="mt-auto pt-4">
          <div className="hidden pb-4 md:block">
            <Clock ms={left} />
          </div>
          <div className="auction-card-foot">
            <div className="min-w-0">
              <p className="text-[13px] leading-tight text-[#a1a1a6] md:text-[15px]">{priceLabel(a)}</p>
              <p className="auction-card-price">
                <Pesos value={a.price} />
              </p>
              <p className="mt-1.5 text-[13px] leading-tight text-[#a1a1a6] md:text-[15px]">{bidsText(a.bidCount)}</p>
            </div>
            <span className="auction-card-cta">Pujar</span>
          </div>
        </div>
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

  if (live.length === 1) return <Feature a={live[0]} now={now} />;
  return (
    <div className="auction-grid" data-count={Math.min(live.length, 4)}>
      {live.map((a, i) => (
        <Card key={a.id} a={a} now={now} wide={live.length === 2} priority={i < 2} />
      ))}
    </div>
  );
}

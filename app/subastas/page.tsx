"use client";
import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useState } from 'react';
import { Gavel, Clock } from 'lucide-react';
import { cn, formatARS, sizeLabel } from '@/lib/utils';
import type { ActiveAuctionRow } from '@/types/db';
import { AuctionPolicyTrigger } from '@/components/subastas/AuctionPolicy';

function useCountdown(endAt: string) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, []);
  const ms = new Date(endAt).getTime() - now;
  if (ms <= 0) return { ended: true, label: 'Finalizó' };
  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  let label = '';
  if (d > 0) label = `${d}d ${h}h ${m}m`;
  else if (h > 0) label = `${h}h ${m}m ${s}s`;
  else label = `${m}m ${s}s`;
  return { ended: false, label };
}

function AuctionCard({ a }: { a: ActiveAuctionRow }) {
  const cd = useCountdown(a.end_at);
  return (
    <Link href={`/subastas/${a.id}`} className="store-card block">
      <div className="store-media relative aspect-square overflow-hidden">
        {a.product_image ? (
          <Image
            src={a.product_image}
            alt={a.product_title}
            fill
            sizes="(max-width: 767px) 50vw, (max-width: 1279px) 33vw, 25vw"
            className="object-contain"
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-gray-400">
            <Gavel className="h-10 w-10" strokeWidth={1.4} aria-hidden />
          </span>
        )}
      </div>
      <div className="pt-3 text-[13px] tracking-[-0.016em]">
        <h2 className="line-clamp-2 text-[15px] font-semibold leading-snug text-gray-900">{a.product_title}</h2>
        <p className="mt-1 text-gray-600">{sizeLabel(a.size)}</p>
        <p className="mt-2 text-gray-600">Puja actual</p>
        <p className="text-[21px] font-semibold leading-tight tracking-[-0.025em] text-gray-900 tabular-nums">{formatARS(Number(a.current_price))}</p>
        <p className={cn('mt-1.5 flex items-center gap-1.5 font-semibold tabular-nums', cd.ended ? 'text-red-600' : 'text-gray-900')}>
          <Clock className="h-3.5 w-3.5" aria-hidden />
          {cd.ended ? cd.label : `Termina en ${cd.label}`}
        </p>
        <p className="mt-1.5 text-gray-600">
          {a.bid_count === 0 ? 'Todavía sin pujas' : `${a.bid_count} ${a.bid_count === 1 ? 'puja' : 'pujas'}`}
          {a.top_bidder_alias && `, va ganando ${a.top_bidder_alias}`}
        </p>
      </div>
    </Link>
  );
}

export default function SubastasPage() {
  const [items, setItems] = useState<ActiveAuctionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch('/api/auctions', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Error');
        if (!cancelled) setItems(data.auctions || []);
      } catch (e: any) {
        if (!cancelled) setErr(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    const i = setInterval(load, 5_000);
    return () => { cancelled = true; clearInterval(i); };
  }, []);

  return (
    <div className="pb-12 pt-3 md:pt-0">
      <h1 className="t-display text-gray-900">Subastas</h1>
      <p className="mt-2 max-w-[44ch] text-[17px] leading-[1.4] tracking-[-0.022em] text-gray-600">
        Pujás en pesos por sneakers y streetwear. Si ganás, pagás por transferencia.
      </p>

      <div className="mt-6 md:mt-9">
        {loading ? (
          <div className="product-grid" aria-busy="true" aria-label="Cargando subastas">
            {[0, 1].map((i) => (
              <div key={i}>
                <div className="skeleton aspect-square rounded-[22px] md:rounded-[28px]" />
                <div className="skeleton mt-3 h-4 w-4/5 rounded" />
                <div className="skeleton mt-2 h-6 w-1/2 rounded" />
              </div>
            ))}
          </div>
        ) : err ? (
          <div className="rounded-[22px] bg-parchment px-6 py-10 text-center md:rounded-[28px]" role="alert">
            <p className="t-tagline text-gray-900">No pudimos cargar las subastas</p>
            <button type="button" onClick={() => window.location.reload()} className="btn-apple mt-5">
              Probar de nuevo
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-[22px] bg-parchment px-6 py-10 text-center md:rounded-[28px] md:py-16">
            <Gavel className="mx-auto h-9 w-9 text-gray-900" strokeWidth={1.4} aria-hidden />
            <p className="mt-4 t-tagline text-gray-900">Ahora no hay subastas activas</p>
            <p className="mx-auto mt-1.5 max-w-[32ch] text-[15px] leading-[1.43] tracking-[-0.016em] text-gray-600">
              Cuando abramos una, la vas a ver en esta página.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href="/ofertas" className="btn-apple">
                Ver ofertas
              </Link>
              <Link href="/productos" className="btn-apple-ghost">
                Ver catálogo
              </Link>
            </div>
          </div>
        ) : (
          <div className="product-grid">
            {items.map((a) => (
              <AuctionCard key={a.id} a={a} />
            ))}
          </div>
        )}
      </div>

      {/* Bases y condiciones */}
      <p className="mt-8 text-[14px] leading-[1.43] tracking-[-0.016em] text-gray-600">
        Participar en una subasta es un compromiso de compra.{' '}
        <AuctionPolicyTrigger className="hit-44 text-primary underline underline-offset-2" label="Ver bases y condiciones" />
      </p>
    </div>
  );
}

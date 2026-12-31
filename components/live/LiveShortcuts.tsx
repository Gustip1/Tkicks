"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Gavel, Ticket } from 'lucide-react';
import { LiveCard } from '@/components/live/LiveCard';
import { shortcutsOf, tickEvery, type LiveNow, type Shortcut } from '@/lib/live/shared';
import { trackEvent } from '@/lib/analytics/track';
import { cn } from '@/lib/utils';

/** Los accesos al día: una subasta que termina con la página abierta desaparece sola */
export function useShortcuts(live: LiveNow): Shortcut[] {
  const [now, setNow] = useState(live.at);
  useEffect(() => {
    if (!live.raffles.length && !live.auctions.length) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      timer = setTimeout(tick, tickEvery(live, t));
    };
    tick();
    return () => clearTimeout(timer);
  }, [live]);
  return shortcutsOf(live, now);
}

const track = (place: string, s: Shortcut) => trackEvent('live_shortcut_click', 'promo', { place, kind: s.kind });

/** Portada: lo primero después del título, antes que las categorías */
export function LiveShortcuts({ live }: { live: LiveNow }) {
  const items = useShortcuts(live);
  if (!items.length) return null;
  return (
    <section className="bleed tile-parchment [--ticket-behind:#f5f5f7]" aria-labelledby="abiertas">
      <div className="tile-inner pt-4 md:pt-10">
        <h2 id="abiertas" className="sr-only">
          Rifas y subastas abiertas
        </h2>
        <div className="live-grid" data-count={items.length}>
          {items.map((s) => (
            <LiveCard
              key={s.kind}
              href={s.href}
              photos={s.photos}
              stack={s.stack}
              title={s.title}
              lines={[s.price, s.left]}
              cta={s.cta}
              ticket={s.kind === 'rifa'}
              priority
              sizes="(max-width: 767px) 50vw, 320px"
              onClick={() => track('home', s)}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * La tira del catálogo, debajo de la franja de beneficios. Solo en los listados:
 * en la ficha distrae de la compra, y es adonde llevan los anuncios de Meta, que
 * no permite anunciar rifas sin su autorización.
 */
const LISTS = ['/productos', '/ofertas', '/nuevos-ingresos'];

export function LiveStrip({ live }: { live: LiveNow }) {
  const pathname = usePathname();
  const items = useShortcuts(live);
  if (!items.length || !LISTS.includes(pathname)) return null;
  return (
    <nav aria-label="Rifas y subastas abiertas" className="border-b border-[#d6d6d6] bg-parchment">
      <ul className="mx-auto flex max-w-[1440px] divide-x divide-[#d6d6d6]">
        {items.map((s) => {
          const Icon = s.kind === 'rifa' ? Ticket : Gavel;
          return (
            <li key={s.kind} className="min-w-0 flex-auto">
              <Link
                prefetch={false}
                href={s.href}
                onClick={() => track('catalogo', s)}
                className="flex min-h-[46px] items-center justify-center gap-2 px-2 text-[14px] font-semibold leading-none tracking-[-0.016em] text-gray-900 transition-opacity duration-150 active:opacity-60 md:text-[15px]"
              >
                <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.9} aria-hidden />
                <span className="truncate">{s.short}</span>
                <ChevronRight className="-ml-1 h-4 w-4 shrink-0 text-gray-600" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Menú del celular: van arriba de todo, con lo que queda al lado */
export function LiveMenuItems({ items, onNavigate, className }: { items: Shortcut[]; onNavigate: () => void; className: string }) {
  return (
    <>
      {items.map((s) => (
        <li key={s.kind} className="hero-rise">
          <Link
            prefetch={false}
            href={s.href}
            onClick={() => {
              track('menu', s);
              onNavigate();
            }}
            className={cn(className, 'flex items-center justify-between gap-3')}
          >
            {s.kind === 'rifa' ? 'Rifas' : 'Subastas'}
            <span className="shrink-0 rounded-full bg-[#1d1d1f] px-3 py-[7px] text-[13px] font-semibold leading-none tracking-[-0.01em] text-white tabular-nums">{s.note}</span>
          </Link>
        </li>
      ))}
    </>
  );
}

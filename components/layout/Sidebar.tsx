"use client";
import Link from 'next/link';
import Image from 'next/image';
import logo from '@/public/logo-white.png';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useUIStore } from '@/store/ui';
import { cn } from '@/lib/utils';
import { X, ChevronDown } from 'lucide-react';
import { STREETWEAR_SUBCATEGORIES, Brand } from '@/types/db';
import { createBrowserClient } from '@/lib/supabase/client';
import { INSTAGRAM_URL } from '@/lib/accountNotice';
import { LiveMenuItems, useShortcuts } from '@/components/live/LiveShortcuts';
import { NOTHING_LIVE, type LiveNow } from '@/lib/live/shared';

export function Sidebar({ live = NOTHING_LIVE }: { live?: LiveNow }) {
  const open = useShortcuts(live);
  const isOpen = useUIStore((s) => s.isSidebarOpen);
  const close = useUIStore((s) => s.closeSidebar);
  const pathname = usePathname();

  // Si se navega por otro lado (atrás, un link del contenido), el menú se cierra
  useEffect(() => {
    close();
  }, [pathname, close]);
  const [streetwearOpen, setStreetwearOpen] = useState(false);
  const [marcasOpen, setMarcasOpen] = useState(false);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    const supabase = createBrowserClient();
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('brands')
        .select('*')
        .eq('active', true)
        .order('name');
      if (!cancelled && data) setBrands(data as Brand[]);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // El link "Admin" del header desktop está oculto en mobile (hidden sm:flex);
  // este es el único acceso al panel de administración en la versión móvil.
  useEffect(() => {
    const supabase = createBrowserClient();
    let cancelled = false;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        if (!cancelled) setHasSession(false);
        return;
      }
      if (!cancelled) setHasSession(true);
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();
      if (!cancelled) setIsAdmin(profile?.role === 'admin');
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ESC to close + lock body scroll while open
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, close]);

  // Cada ítem entra escalonado, como el menú móvil de apple.com
  const item = (i: number) => ({ style: { animationDelay: `${60 + i * 35}ms` } });
  const bigLink =
    'block py-1.5 text-[28px] leading-[1.14] font-semibold tracking-[-0.015em] text-[#1d1d1f] hover:text-[#0066cc] transition-colors';

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 bg-[#fafafc] text-[#1d1d1f] xl:hidden flex flex-col pt-[env(safe-area-inset-top)] transition-[opacity,visibility] duration-300 ease-apple',
        isOpen ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'
      )}
      role="dialog"
      aria-modal="true"
      aria-label="Menú de navegación"
      aria-hidden={!isOpen}
    >
      {/* Barra superior: misma altura que la nav, con el logo y la X */}
      <div className="h-12 shrink-0 flex items-center justify-between px-2">
        <Link prefetch={false} href="/" onClick={close} className="flex min-h-[44px] items-center px-2" aria-label="Inicio">
          <Image src={logo} alt="Tkicks" className="h-8 w-auto invert" />
        </Link>
        <button
          onClick={close}
          className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-full text-black/80 hover:text-black transition-colors"
          aria-label="Cerrar menú"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* prefetch={false} en todos los links: el menú está siempre montado aunque no se vea, y
          precargaba 11 páginas (unos 210 KB) en cada visita desde el celular */}
      {/* key: al abrir se vuelve a montar la lista y la entrada escalonada se repite */}
      <nav key={isOpen ? 'abierto' : 'cerrado'} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-8 pt-4 pb-10">
        <ul>
          {/* Con algo abierto, rifas y subastas van primero */}
          <LiveMenuItems items={open} onNavigate={close} className={bigLink} />
          <li className="hero-rise" {...item(0)}>
            <Link prefetch={false} href="/nuevos-ingresos" onClick={close} className={bigLink}>Nuevos ingresos</Link>
          </li>

          {brands.length > 0 && (
            <li className="hero-rise" {...item(1)}>
              <button
                type="button"
                onClick={() => setMarcasOpen((v) => !v)}
                aria-expanded={marcasOpen}
                className={cn(bigLink, 'w-full text-left flex items-center justify-between')}
              >
                Marcas
                <ChevronDown className={cn('w-5 h-5 text-black/40 transition-transform duration-300', marcasOpen && 'rotate-180')} />
              </button>
              {marcasOpen && (
                <ul className="pl-1 pb-3 grid grid-cols-2 gap-x-4">
                  {brands.map((brand) => (
                    <li key={brand.id}>
                      <Link
                        prefetch={false}
                        href={`/productos?brand=${brand.slug}`}
                        onClick={close}
                        className="block py-1.5 t-body text-[#6e6e73] hover:text-[#1d1d1f]"
                      >
                        {brand.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )}

          <li className="hero-rise" {...item(2)}>
            <Link prefetch={false} href="/productos?sneakers" onClick={close} className={bigLink}>Sneakers</Link>
          </li>

          <li className="hero-rise" {...item(3)}>
            <button
              type="button"
              onClick={() => setStreetwearOpen((v) => !v)}
              aria-expanded={streetwearOpen}
              className={cn(bigLink, 'w-full text-left flex items-center justify-between')}
            >
              Streetwear
              <ChevronDown className={cn('w-5 h-5 text-black/40 transition-transform duration-300', streetwearOpen && 'rotate-180')} />
            </button>
            {streetwearOpen && (
              <ul className="pl-1 pb-3">
                {STREETWEAR_SUBCATEGORIES.map((sub) => (
                  <li key={sub.value}>
                    <Link
                      prefetch={false}
                      href={`/productos?streetwear&sub=${sub.value}`}
                      onClick={close}
                      className="block py-1.5 t-body text-[#6e6e73] hover:text-[#1d1d1f]"
                    >
                      {sub.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link prefetch={false} href="/productos?streetwear" onClick={close} className="block py-1.5 t-body text-[#0066cc]">
                    Ver todo streetwear
                  </Link>
                </li>
              </ul>
            )}
          </li>

          <li className="hero-rise" {...item(4)}>
            <Link prefetch={false} href="/ofertas" onClick={close} className={bigLink}>Ofertas</Link>
          </li>
          {!open.some((s) => s.kind === 'subasta') && (
            <li className="hero-rise" {...item(5)}>
              <Link prefetch={false} href="/subastas" onClick={close} className={bigLink}>Subastas</Link>
            </li>
          )}
          {/* Sin números para vender pero todavía sin sortear */}
          {live.raffles.length > 0 && !open.some((s) => s.kind === 'rifa') && (
            <li className="hero-rise" {...item(5)}>
              <Link prefetch={false} href="/rifas" onClick={close} className={bigLink}>Rifas</Link>
            </li>
          )}
          <li className="hero-rise" {...item(6)}>
            <Link prefetch={false} href="/encargos" onClick={close} className={bigLink}>Encargos</Link>
          </li>
          <li className="hero-rise" {...item(7)}>
            <Link prefetch={false} href="/nosotros" onClick={close} className={bigLink}>Nosotros</Link>
          </li>
        </ul>

        {/* Links chicos al pie, como "Cuenta" / "Pedidos" en el menú de Apple */}
        <ul className="hero-rise mt-5 text-[15px] tracking-[-0.016em] text-[#6e6e73]" {...item(9)}>
          {/* El link "Admin" del header está oculto en celular: éste es el único acceso al panel */}
          {isAdmin && (
            <li><Link prefetch={false} href="/admin" onClick={close} className="flex min-h-[44px] items-center hover:text-[#1d1d1f]">Panel de administración</Link></li>
          )}
          {!isAdmin && !hasSession && (
            <li><Link prefetch={false} href="/login" onClick={close} className="flex min-h-[44px] items-center hover:text-[#1d1d1f]">Ingresar</Link></li>
          )}
          <li><Link prefetch={false} href="/track" onClick={close} className="flex min-h-[44px] items-center hover:text-[#1d1d1f]">Seguí tu pedido</Link></li>
          <li>
            <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className="flex min-h-[44px] items-center hover:text-[#1d1d1f]">Instagram</a>
          </li>
          <li>
            <a href="https://www.tiktok.com/@tkicks.sj" target="_blank" rel="noreferrer" className="flex min-h-[44px] items-center hover:text-[#1d1d1f]">TikTok</a>
          </li>
        </ul>
      </nav>
    </div>
  );
}

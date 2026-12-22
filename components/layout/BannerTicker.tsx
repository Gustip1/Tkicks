"use client";
import Link from 'next/link';
import { CreditCard, ShieldCheck, Truck } from 'lucide-react';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { DolarWidget } from '@/components/DolarWidget';
import { trackEvent } from '@/lib/analytics/track';

/**
 * La franja de arriba, en todas las páginas: envío gratis y, con la promo
 * activa, 3 cuotas sin interés.
 *
 * Las dos cosas van juntas y fijas (dic 2026). Antes era una franja gris con un
 * mensaje a la vez que cambiaba cada 5 segundos: quien llega del anuncio decide
 * en 4 y se podía ir sin enterarse de la mitad. En tinta y no en gris: es lo
 * único de la primera pantalla que dice por qué comprar acá.
 *
 * `data-ticker`: ProductPreview mide su alto y la repite del mismo color.
 */
export function BannerTicker() {
  const { active } = useInstallmentsPromo();

  const items = [
    { Icon: Truck, short: 'Envío gratis', long: 'Envío gratis a todo el país' },
    ...(active ? [{ Icon: CreditCard, short: '3 cuotas sin interés', long: '3 cuotas sin interés con tarjeta' }] : []),
    { Icon: ShieldCheck, short: '100% originales', long: '100% originales, con comprobante' },
  ];

  return (
    <div data-ticker className="bg-[#1d1d1f] text-white" role="region" aria-label="Beneficios">
      <div className="relative mx-auto max-w-[1440px]">
        <Link
          prefetch={false}
          href="/productos"
          onClick={() => trackEvent('promo_banner_click', 'promo', { place: 'strip' })}
          className="flex min-h-[44px] items-center justify-center px-3 transition-opacity duration-150 active:opacity-70 md:min-h-[46px]"
        >
          <ul className="flex items-center">
            {items.map(({ Icon, short, long }, i) => (
              <li
                key={short}
                className={`flex items-center gap-2 whitespace-nowrap text-[14px] font-semibold leading-none tracking-[-0.016em] ${
                  // En celular y tablet entran dos: con la promo, lo de originales queda para pantallas grandes
                  i === 2 ? 'hidden lg:flex' : ''
                } ${i > 0 ? 'ml-3.5 border-l border-white/25 pl-3.5 md:ml-6 md:pl-6' : ''}`}
              >
                <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.9} aria-hidden />
                <span className="md:hidden">{short}</span>
                <span className="hidden md:inline">{long}</span>
              </li>
            ))}
          </ul>
        </Link>
        <div className="pointer-events-none absolute right-6 top-1/2 hidden -translate-y-1/2 xl:flex">
          <DolarWidget />
        </div>
      </div>
    </div>
  );
}

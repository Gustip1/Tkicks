"use client";
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { trackEvent } from '@/lib/analytics/track';
import modelo from '@/public/campana/modelo-buzo.webp';
import modeloChico from '@/public/campana/modelo-buzo-chico.webp';
import zapatilla from '@/public/campana/zapatilla.webp';

/**
 * El banner de la portada: envío gratis y, mientras la promo esté activa, 3
 * cuotas sin interés. Va pegado a las categorías, sobre la misma franja gris,
 * para que asome en la primera pantalla sin empujarlas.
 *
 * Tarjetas de color pleno con letra enorme y el producto recortado por delante
 * (fotos de portada de la tienda): negro para las cuotas, azul para el envío.
 * Sin la promo queda solo la del envío, más grande.
 */
export function Campaign() {
  const { active } = useInstallmentsPromo();
  const track = (place: string) => trackEvent('promo_banner_click', 'promo', { place });

  return (
    <section className="bleed tile-parchment" aria-labelledby="campaign-title">
      <div className="tile-inner pb-10 md:pb-[72px]">
        <h2 id="campaign-title" className="sr-only">
          {active ? 'Envío gratis y 3 cuotas sin interés' : 'Envío gratis a todo el país'}
        </h2>
        <div className={cn('grid grid-cols-1 gap-2.5 md:gap-5', active && 'md:grid-cols-[1.36fr_1fr]')}>
          {active && (
            <Link prefetch={false} href="/productos" onClick={() => track('home_cuotas')} className="campaign-card campaign-cuotas">
              <span aria-hidden className="campaign-three">
                3
              </span>
              {/* En el celular asoma en la primera pantalla y es la foto más grande: va en
                  tamaño de celular (la mitad de peso) y se pide con la página, sin `lazy` */}
              <picture>
                <source media="(max-width: 767px)" srcSet={modeloChico.src} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={modelo.src} alt="" width={modelo.width} height={modelo.height} decoding="async" className="campaign-model" />
              </picture>
              <span className="campaign-copy">
                <span className="campaign-title block">
                  <span className="sr-only">3 </span>
                  cuotas
                  <br />
                  sin interés
                </span>
                <span className="mt-3 hidden text-[17px] leading-snug text-white/70 lg:block">
                  Con tarjeta de crédito,
                  <br />
                  al mismo precio
                  <br />
                  que en efectivo.
                </span>
              </span>
            </Link>
          )}
          <Link
            prefetch={false}
            href="/productos"
            onClick={() => track('home_envio')}
            className={cn('campaign-card campaign-envio', !active && 'campaign-envio--sola')}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={zapatilla.src} alt="" width={zapatilla.width} height={zapatilla.height} loading="lazy" decoding="async" className="campaign-shoe" />
            <span className="campaign-copy">
              <span className="campaign-title block">Envío gratis</span>
              <span className="mt-1.5 block text-[15px] leading-snug text-white md:mt-2 md:text-[19px]">A todo el país</span>
            </span>
          </Link>
        </div>
      </div>
    </section>
  );
}

/**
 * El mismo aviso adentro de las grillas (catálogo, nuevos, ofertas), después de
 * tres filas de productos: quien ya bajó no tiene la franja de arriba a la
 * vista. No es un link: la persona ya está mirando productos.
 */
export function CampaignBand({ products }: { /** Cuántos productos hay en la grilla */ products: number }) {
  const { active } = useInstallmentsPromo();
  // Con menos de tres filas completas quedaría suelto abajo de todo
  if (products < 6) return null;

  return (
    <aside
      aria-label="Beneficios"
      className={cn('grid-band', products < 9 && 'md:hidden', products < 12 && 'xl:hidden')}
    >
      <div className="campaign-band">
        <p>
          <span className="block text-[22px] font-semibold leading-[1.08] tracking-[-0.028em] md:text-[40px]">
            {active ? '3 cuotas sin interés' : 'Envío gratis'}
          </span>
          <span className="mt-1.5 block text-[15px] font-semibold leading-snug tracking-[-0.016em] text-white/70 md:mt-2 md:text-[21px]">
            {active ? 'y envío gratis a todo el país' : 'a todo el país'}
          </span>
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={zapatilla.src} alt="" width={zapatilla.width} height={zapatilla.height} loading="lazy" decoding="async" className="campaign-band-shoe" />
      </div>
    </aside>
  );
}

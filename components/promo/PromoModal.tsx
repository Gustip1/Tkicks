"use client";
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sheet } from '@/components/ui/Sheet';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { useAccountNotice } from '@/components/announcement/AccountNoticeProvider';
import { createBrowserClient } from '@/lib/supabase/client';
import { popupImage } from '@/lib/couponPopup';
import { QUIET } from '@/components/promo/CouponPopup';
import logo from '@/public/logo-white.png';

/**
 * Popup de la promo de 3 cuotas sin interés. Aparece al entrar mientras la
 * promo esté activa y el popup prendido (los dos interruptores están en
 * /admin/ajustes: la promo puede seguir sin anunciarse). Si el aviso de
 * cuenta está en pantalla espera su turno, y no interrumpe en el panel ni en
 * el checkout.
 *
 * Mismo lenguaje que el popup de cupón (dic 2026): tarjeta negra centrada
 * también en el celular, una foto real de la tienda, el logo y el dato como
 * titular tipográfico grande. Sin recuadros, íconos ni colores de oferta.
 */

/** Cuánto se espera la foto antes de abrir sin ella */
const PHOTO_WAIT_MS = 1500;

export function PromoModal() {
  const id = useId();
  const pathname = usePathname();
  const { active, popup } = useInstallmentsPromo();
  const { open: noticeOpen } = useAccountNotice();
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  /** undefined = todavía buscando la foto; null = sin foto */
  const [ready, setReady] = useState<string | null | undefined>(undefined);
  const shown = useRef(false);

  const quiet = QUIET.some((p) => pathname.startsWith(p));
  const wanted = active && popup;

  // La foto (la portada de zapatillas de Admin → Portada) se baja antes de
  // abrir: si no llega a tiempo, el popup sale sin foto y no cambia después
  useEffect(() => {
    if (!wanted || ready !== undefined) return;
    let cancelled = false;
    const done = (url: string | null) => {
      if (!cancelled) setReady((current) => (current === undefined ? url : current));
    };
    const timer = setTimeout(() => done(null), PHOTO_WAIT_MS);
    createBrowserClient()
      .from('settings')
      .select('value')
      .eq('key', 'homepage_categories')
      .maybeSingle()
      .then(({ data }) => {
        const url = popupImage(data?.value);
        if (!url) return done(null);
        const img = new Image();
        img.onload = () => done(url);
        img.onerror = () => done(null);
        img.src = url;
      }, () => done(null));
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wanted, ready]);

  // Una vez por entrada a la web
  useEffect(() => {
    if (!wanted || ready === undefined || noticeOpen || quiet || shown.current) return;
    shown.current = true;
    setPhoto(ready);
    setOpen(true);
  }, [wanted, ready, noticeOpen, quiet]);

  // Si el dueño apaga la promo o el popup con la web abierta, se va
  useEffect(() => {
    if (!wanted) setOpen(false);
  }, [wanted]);

  const dismiss = () => setOpen(false);

  return (
    <Sheet
      open={open}
      onClose={dismiss}
      labelledBy={`${id}-title`}
      describedBy={`${id}-text`}
      tone="dark"
      placement="center"
      flushBottom
      className={photo ? 'max-w-[400px] sm:max-w-[420px] md:max-w-[860px]' : 'max-w-[400px] sm:max-w-[440px]'}
      // En el celular la X queda sobre la foto; en escritorio, sobre el panel negro
      closeClassName={photo ? 'bg-black/45 text-white backdrop-blur-md md:bg-white/10 md:text-white/70 md:backdrop-blur-none' : undefined}
    >
      <div className={photo ? 'md:grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]' : undefined}>
        {photo && (
          <div className="promo-photo-frame relative overflow-hidden bg-[#0b0b0c] md:min-h-[480px]" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photo}
              alt=""
              // Un poco más ancha que el marco: las portadas subidas traen un filo blanco en los bordes
              className="promo-photo absolute inset-y-0 left-[-2%] h-full w-[104%] max-w-none object-cover object-[center_46%]"
            />
          </div>
        )}

        <div className="flex min-w-0 flex-col justify-center px-6 pb-6 pt-6 sm:px-8 sm:pb-8 sm:pt-8 md:px-11 md:py-11">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo.src} alt="Tkicks" width={logo.width} height={logo.height} className="promo-rise h-[26px] w-auto self-start md:h-[30px]" style={{ ['--i' as string]: 0 }} />

          {/* El dato es el titular: el 3 en grande y, al lado, qué significa */}
          <h2 id={`${id}-title`} style={{ ['--i' as string]: 1 }} className="promo-rise mt-6 flex items-end gap-3 pr-8 text-white md:mt-8">
            <span className="sr-only">3 cuotas sin interés</span>
            <span aria-hidden className="text-[104px] font-semibold leading-[0.8] tracking-[-0.055em] tabular-nums md:text-[136px]">
              3
            </span>
            <span aria-hidden className="pb-[0.2em] text-[24px] font-semibold leading-[1.08] tracking-[-0.02em] md:text-[30px]">
              cuotas
              <br />
              sin interés
            </span>
          </h2>

          <div style={{ ['--i' as string]: 2 }} className="promo-rise">
            <p id={`${id}-text`} className="mt-5 max-w-[34ch] text-[16px] leading-snug text-white/70 md:mt-6 md:text-[17px]">
              Con tarjeta de crédito pagás lo mismo que en efectivo o por transferencia.
            </p>
            <p className="mt-1.5 text-[13px] leading-snug text-white/45">Lo elegís al pagar, en el checkout.</p>

            <Link href="/productos" onClick={dismiss} className="promo-cta mt-6 md:mt-8">
              Ver productos
            </Link>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

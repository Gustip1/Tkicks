"use client";
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sheet } from '@/components/ui/Sheet';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { useAccountNotice } from '@/components/announcement/AccountNoticeProvider';
import { CampaignArt } from '@/components/promo/CampaignArt';
import { useCampaignArt } from '@/components/promo/useCampaignArt';
import { QUIET } from '@/components/promo/CouponPopup';
import { trackEvent } from '@/lib/analytics/track';

/**
 * Popup de la promo: 3 cuotas sin interés y envío gratis. Aparece al entrar
 * mientras la promo esté activa y el popup prendido (los dos interruptores
 * están en /admin/ajustes: la promo puede seguir sin anunciarse). Si el aviso
 * de cuenta está en pantalla espera su turno, y no interrumpe en el panel ni
 * en el checkout.
 *
 * Es un afiche (dic 2026): el 3 gigante con el logo de Tkicks pegado encima y,
 * con la misma letra, el envío gratis. Las dos cosas pesan lo mismo. Se lee de
 * corrido "3 cuotas sin interés + envío gratis". Sin fotos, recuadros, íconos ni
 * colores de oferta.
 */

export function PromoModal() {
  const id = useId();
  const pathname = usePathname();
  const { active, popup, confirmed } = useInstallmentsPromo();
  const { open: noticeOpen } = useAccountNotice();
  const [open, setOpen] = useState(false);
  const shown = useRef(false);

  const quiet = QUIET.some((p) => pathname.startsWith(p));
  const wanted = active && popup && confirmed;
  const artReady = useCampaignArt(wanted);

  // Una vez por entrada a la web
  useEffect(() => {
    if (!wanted || !artReady || noticeOpen || quiet || shown.current) return;
    shown.current = true;
    setOpen(true);
    trackEvent('promo_popup_shown', 'promo', {});
  }, [wanted, artReady, noticeOpen, quiet]);

  // Si el dueño apaga la promo o el popup con la web abierta, se va
  useEffect(() => {
    if (!active || !popup) setOpen(false);
  }, [active, popup]);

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
      className="max-w-[400px] sm:max-w-[420px] md:max-w-[880px]"
      closeClassName="bg-white/15 text-white"
    >
      <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <h2 id={`${id}-title`} className="sr-only">
          3 cuotas sin interés y envío gratis
        </h2>

        <CampaignArt figure="3" className="promo-art--poster">
          {/* En el celular el renglón va sobre el afiche, abajo del 3; en escritorio, entero en el panel */}
          <p aria-hidden style={{ ['--i' as string]: 2 }} className="promo-rise promo-line absolute inset-x-6 bottom-0 md:hidden">
            cuotas sin interés
          </p>
        </CampaignArt>

        <div className="flex min-w-0 flex-col px-6 pb-6 pt-0.5 md:justify-center md:px-10 md:py-10">
          <p aria-hidden style={{ ['--i' as string]: 3 }} className="promo-rise promo-line">
            <span className="hidden md:inline">
              3 cuotas
              <br />
              sin interés
              <br />
            </span>
            + envío gratis
          </p>
          <div style={{ ['--i' as string]: 4 }} className="promo-rise">
            <p id={`${id}-text`} className="mt-2.5 text-[15px] leading-[1.38] text-white/75 [text-wrap:pretty] md:mt-4 md:text-[17px]">
              Con tarjeta de crédito, al mismo precio que en efectivo. Enviamos a todo el país.
            </p>
            <Link
              href="/productos"
              onClick={() => {
                trackEvent('promo_popup_click', 'promo', {});
                dismiss();
              }}
              className="promo-cta mt-5 md:mt-7"
            >
              Ver productos
            </Link>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

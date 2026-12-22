"use client";
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Check, Copy } from 'lucide-react';
import { Sheet } from '@/components/ui/Sheet';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { CampaignArt } from '@/components/promo/CampaignArt';
import { useCampaignArt } from '@/components/promo/useCampaignArt';
import { rememberedPhone } from '@/lib/contact';
import { validPhone } from '@/lib/leads';
import { trackEvent } from '@/lib/analytics/track';
import { haptic } from '@/lib/haptics';
import { calmCase, validEmail, type CouponPopupPublic } from '@/lib/couponPopup';
import logo from '@/public/logo-white.png';

/**
 * Popup de cupón: el visitante deja su WhatsApp y recibe un cupón. Se prende
 * y se configura en /admin/cupones.
 *
 * Aparece a los pocos segundos de entrar y nunca encima de otro popup, del
 * menú o del carrito. Quien lo cierra lo vuelve a ver cada vez que entra a la
 * web (pedido del dueño, nov 2026: antes se escondía dos semanas y casi nadie
 * lo veía dos veces); mientras navega por la tienda no se repite. Quien ya
 * dejó sus datos no lo ve más.
 *
 * El código no viaja al navegador hasta que dejan el número: si WhatsApp está
 * conectado llega por ahí; si no, se muestra acá mismo.
 *
 * Misma familia que el de la promo (PromoModal): tarjeta negra, la foto de la
 * zapatilla y el número en letra enorme. Recuerda el envío gratis y, si está
 * activa, las 3 cuotas: se suman al descuento.
 */

const SEEN_KEY = 'tk-cupon-popup';
/** El cupón que recibió en pantalla: el checkout lo deja escrito */
export const SAVED_COUPON_KEY = 'tk-cupon';

/** Páginas donde no se interrumpe: está comprando, entrando o leyendo algo puntual */
export const QUIET = ['/admin', '/checkout', '/login', '/register', '/account', '/orders', '/track', '/terminos', '/privacidad', '/sorteo'];

type Result = { delivery: 'whatsapp' } | { delivery: 'later' } | { delivery: 'screen'; code: string; headline: string; conditions: string[] };

function alreadyHandled(): boolean {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    if (!raw) return false;
    // Solo cuenta haber dejado los datos; haberlo cerrado no lo esconde
    return (JSON.parse(raw) as { done?: boolean }).done === true;
  } catch {
    return false;
  }
}

function remember(value: { done: true }) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(value));
  } catch {
    /* sin almacenamiento: a lo sumo vuelve a aparecer en otra visita */
  }
}

export function CouponPopup() {
  const pathname = usePathname();
  const id = useId();
  const [content, setContent] = useState<CouponPopupPublic | null>(null);
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [copied, setCopied] = useState(false);
  const { active: promoOn } = useInstallmentsPromo();
  const artReady = useCampaignArt(content !== null);
  const artReadyRef = useRef(artReady);
  artReadyRef.current = artReady;

  const quiet = QUIET.some((p) => pathname.startsWith(p));
  const quietRef = useRef(quiet);
  quietRef.current = quiet;
  const shown = useRef(false);

  // Se pregunta una sola vez si hay popup, y solo a quien todavía no lo vio
  useEffect(() => {
    if (alreadyHandled()) return;
    let cancelled = false;
    fetch('/api/subscribers')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CouponPopupPublic | null) => {
        if (!cancelled && data?.enabled) setContent(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!content || shown.current) return;
    let timer: ReturnType<typeof setTimeout>;
    const tryOpen = () => {
      // Espera si no está mirando, si está en una página tranquila o si hay otra
      // cosa abierta (los popups, el menú y el carrito bloquean el scroll del body)
      const busy = document.visibilityState !== 'visible' || quietRef.current || document.body.style.overflow === 'hidden';
      if (!busy && !artReadyRef.current) {
        timer = setTimeout(tryOpen, 300);
        return;
      }
      if (busy) {
        timer = setTimeout(tryOpen, 4000);
        return;
      }
      shown.current = true;
      setPhone(rememberedPhone());
      setOpen(true);
      trackEvent('coupon_popup_shown', 'promo', {});
    };
    timer = setTimeout(tryOpen, content.delaySeconds * 1000);
    return () => clearTimeout(timer);
  }, [content]);

  const dismiss = () => {
    setOpen(false);
    // No se guarda que lo cerró: la próxima vez que entre le vuelve a aparecer
    if (!result) trackEvent('coupon_popup_dismissed', 'promo', {});
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    // Modo lista: además del WhatsApp se pide el email
    const list = content?.mode === 'list';
    const badEmail = list && !validEmail(email);
    const badPhone = !validPhone(phone);
    setEmailError(badEmail ? 'Escribí tu email, por ejemplo nombre@gmail.com' : null);
    setError(badPhone ? 'Escribí tu número con característica, por ejemplo 264 480 2994' : null);
    if (badEmail || badPhone) return;
    setSending(true);
    try {
      const res = await fetch('/api/subscribers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(list ? { phone, email: email.trim() } : { phone }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const message = data?.error || 'No pudimos guardar tu número. Probá de nuevo.';
        if (data?.field === 'email') setEmailError(message);
        else setError(message);
        return;
      }
      remember({ done: true });
      haptic();
      trackEvent('coupon_popup_submitted', 'promo', { delivery: data.delivery });
      if (data.delivery === 'screen') {
        try {
          localStorage.setItem(SAVED_COUPON_KEY, data.code);
        } catch {
          /* igual lo ve en pantalla */
        }
        setResult({ delivery: 'screen', code: data.code, headline: data.headline, conditions: data.conditions ?? [] });
      } else {
        setResult({ delivery: data.delivery === 'later' ? 'later' : 'whatsapp' });
      }
    } catch {
      setError('Sin conexión. Probá de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      haptic();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* el código está a la vista: se puede copiar a mano */
    }
  };

  if (!content) return null;

  const list = content.mode === 'list';
  // El dueño escribe los textos en /admin/cupones; si van todos en mayúsculas se muestran como oración
  const title = calmCase(content.title);
  const text = calmCase(content.text);
  const figures = content.highlights.map((h) => {
    const m = /^(US\$|\$)?\s*([\d.,]+)\s*(%)?$/.exec(h);
    return { raw: h, currency: m?.[1] ?? '', number: m ? m[2] : h, percent: Boolean(m?.[3]) };
  });
  const single = figures.length === 1;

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
      // En el celular la X queda sobre la foto; en escritorio, sobre el panel negro
      closeClassName="bg-black/45 text-white backdrop-blur-md md:bg-white/10 md:text-white/70 md:backdrop-blur-none"
    >
      <div className="promo-coupon-grid md:grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]">
        <CampaignArt className={list ? 'promo-art--coupon promo-art--list' : 'promo-art--coupon'}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo.src} alt="Tkicks" width={logo.width} height={logo.height} className="absolute left-5 top-4 h-[24px] w-auto md:hidden" />
        </CampaignArt>

        <div className="flex min-w-0 flex-col justify-center px-6 pb-5 pt-5 sm:px-8 sm:pb-7 md:px-11 md:py-10">
          {/* En el celular el logo va sobre la foto; sin lugar para la foto (pantalla baja, teclado abierto), acá */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo.src} alt="" width={logo.width} height={logo.height} className="promo-panel-logo mb-4 h-[24px] w-auto self-start md:mb-6 md:h-[32px]" />

          {result ? (
            <div className="step-enter">
              {result.delivery === 'screen' ? (
                <>
                  <h2 id={`${id}-title`} className="pr-8 text-[26px] font-semibold leading-[1.1] tracking-[-0.02em] text-white md:text-[32px]">
                    Este es tu cupón
                  </h2>
                  <p id={`${id}-text`} className="mt-2.5 text-[15px] leading-snug text-white/70">
                    {result.headline}. Lo cargás en el checkout, antes de pagar.
                  </p>
                  <button
                    type="button"
                    onClick={() => copy(result.code)}
                    className="mt-5 flex min-h-[64px] w-full items-center justify-between gap-3 border-y border-white/20 text-left transition-opacity duration-150 active:opacity-60"
                  >
                    <span className="min-w-0 truncate font-mono text-[24px] font-semibold tracking-[0.04em] text-white">{result.code}</span>
                    <span className="flex shrink-0 items-center gap-1.5 text-[15px] text-white/80" aria-live="polite">
                      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                      {copied ? 'Copiado' : 'Copiar'}
                    </span>
                  </button>
                  {result.conditions.length > 0 && <p className="mt-3 text-[13px] leading-snug text-white/60">{result.conditions.join(' · ')}</p>}
                </>
              ) : (
                <>
                  <h2 id={`${id}-title`} className="pr-8 text-[26px] font-semibold leading-[1.1] tracking-[-0.02em] text-white md:text-[32px]">
                    {result.delivery === 'later' ? 'Listo, ya estás en la lista' : 'Listo, ya te lo mandamos'}
                  </h2>
                  <p id={`${id}-text`} className="mt-2.5 text-[15px] leading-snug text-white/70">
                    {result.delivery === 'later'
                      ? `Te mandamos tu descuento por WhatsApp al ${phone} o por email. Lo cargás en el checkout, antes de pagar.`
                      : `Te escribimos por WhatsApp al ${phone} con tu cupón. Lo cargás en el checkout, antes de pagar.`}
                  </p>
                </>
              )}
              <div className="mt-7">
                <Link href="/productos" onClick={() => setOpen(false)} className="promo-cta">
                  Ver productos
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} noValidate>
              <h2
                id={`${id}-title`}
                style={{ ['--i' as string]: 1 }}
                className={`promo-rise pr-8 font-semibold tracking-[-0.022em] text-white ${figures.length > 0 ? 'text-[20px] leading-[1.2] md:text-[22px]' : 'text-[28px] leading-[1.1] md:text-[34px]'}`}
              >
                {title}
              </h2>

              {/* El descuento es el titular: el número en grande, sin recuadro */}
              {figures.length > 0 && (
                <div style={{ ['--i' as string]: 2 }} className="promo-rise mt-2 md:mt-3">
                  {single ? (
                    <p className="flex items-end gap-3 text-white">
                      <span className="sr-only">{figures[0].raw} de descuento</span>
                      <span aria-hidden className="-ml-[3px] flex items-start font-semibold leading-[0.86] tracking-[-0.055em]">
                        {figures[0].currency && (
                          <span className="mr-1.5 mt-[0.5em] text-[22px] leading-none tracking-[-0.01em] text-white/60 md:text-[26px]">{figures[0].currency}</span>
                        )}
                        <span className="promo-figure text-[88px] md:text-[120px]">{figures[0].number}</span>
                        {figures[0].percent && <span className="mt-[0.12em] text-[44px] leading-none tracking-[-0.02em] md:text-[58px]">%</span>}
                      </span>
                      <span aria-hidden className="pb-[0.35em] text-[17px] leading-[1.15] text-white/70 md:text-[19px]">
                        de
                        <br />
                        descuento
                      </span>
                    </p>
                  ) : (
                    <>
                      <ul className="flex" aria-label="Descuentos">
                        {figures.map((f, i) => (
                          <li key={f.raw} className={`flex items-start font-semibold leading-none tracking-[-0.045em] text-white ${i > 0 ? 'ml-3.5 border-l border-white/20 pl-3.5 lg:ml-5 lg:pl-5' : ''}`}>
                            <span className="sr-only">{f.raw} de descuento</span>
                            {f.currency && <span aria-hidden className="mr-1 mt-[0.35em] text-[13px] tracking-normal text-white/60">{f.currency}</span>}
                            <span aria-hidden className="text-[44px] lg:text-[56px]">{f.number}</span>
                            {f.percent && <span aria-hidden className="mt-[0.1em] text-[22px] lg:text-[28px]">%</span>}
                          </li>
                        ))}
                      </ul>
                      <p aria-hidden className="mt-1.5 text-[15px] leading-tight text-white/70">de descuento</p>
                    </>
                  )}
                </div>
              )}

              <div style={{ ['--i' as string]: 3 }} className="promo-rise">
                <p id={`${id}-text`} className={`${single ? 'mt-3' : 'mt-2.5'} text-[15px] leading-snug text-white/75 [text-wrap:pretty] md:mt-4`}>
                  {text}
                </p>
                {content.conditions.length > 0 && <p className="mt-1.5 text-[13px] leading-snug text-white/60">{content.conditions.join(' · ')}</p>}
                <p className="mt-2.5 text-[15px] font-semibold leading-snug tracking-[-0.016em] text-white">
                  {promoOn ? '+ envío gratis y 3 cuotas sin interés' : '+ envío gratis a todo el país'}
                </p>

                <div className="mt-1.5 md:mt-4">
                  {list && (
                    <div>
                      <label htmlFor={`${id}-email`} className="sr-only">
                        Tu email
                      </label>
                      <input
                        id={`${id}-email`}
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Tu email"
                        aria-invalid={Boolean(emailError)}
                        aria-describedby={emailError ? `${id}-email-error` : undefined}
                        className="promo-field"
                      />
                      {emailError && (
                        <p id={`${id}-email-error`} className="mt-1.5 text-[13px] text-[#ff6961]">
                          {emailError}
                        </p>
                      )}
                    </div>
                  )}
                  <div>
                    <label htmlFor={`${id}-phone`} className="sr-only">
                      Tu WhatsApp
                    </label>
                    <input
                      id={`${id}-phone`}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Tu WhatsApp, con característica"
                      aria-invalid={Boolean(error)}
                      aria-describedby={error ? `${id}-phone-error` : undefined}
                      className="promo-field tabular-nums"
                    />
                    {error && (
                      <p id={`${id}-phone-error`} className="mt-1.5 text-[13px] text-[#ff6961]">
                        {error}
                      </p>
                    )}
                  </div>
                </div>

                <button type="submit" disabled={sending} className="promo-cta mt-[18px] md:mt-6">
                  {sending ? 'Enviando…' : list ? 'Quiero mi descuento' : 'Quiero mi cupón'}
                </button>
                <p className="mt-3 text-[12px] leading-snug text-white/60">
                  {list ? 'Te escribimos por WhatsApp o email con tu descuento y novedades.' : 'Te escribimos por WhatsApp con el cupón y novedades.'} Podés pedir la baja
                  cuando quieras.{' '}
                  <Link href="/privacidad" onClick={() => setOpen(false)} className="underline">
                    Privacidad
                  </Link>
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </Sheet>
  );
}

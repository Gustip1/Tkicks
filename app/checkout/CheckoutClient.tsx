"use client";
import { Pesos, Usd } from '@/components/ui/Money';
import Link from 'next/link';
import { useEffect, useId, useMemo, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';
import { useCartStore } from '@/store/cart';
import { useCheckoutStore, PaymentMethod } from '@/store/checkout';
import { formatARS, formatCurrency, cn, sizeLabel } from '@/lib/utils';
import { useDolarRate } from '@/components/DolarRateProvider';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';
import { getCardSurchargeRate } from '@/lib/promo';
import { trackEvent } from '@/lib/analytics/track';
import { PAYMENT_SCOPE_LABELS, paymentGroup } from '@/lib/coupons';
import { CardPayment, CardToken, ProvinceSelect } from '@/components/checkout/CardPayment';
import { TransferInstructions } from '@/components/checkout/TransferInstructions';
import { uploadProof } from '@/lib/images/prepareProof';
import type { PaymentAccount } from '@/lib/paymentAccount';
import { closeCheckoutLead, saveLead, waLink } from '@/lib/contact';
import { CardInstallments, cardTotalArs, cardTotalUsd, CARD_BRAND_LABEL, cardBrandOf, canonicalProvince, surchargeLabel } from '@/lib/payments/card';
import type { PaywayPublicConfig } from '@/lib/payments/payway';
import {
  Truck,
  Store,
  CreditCard,
  Banknote,
  Landmark,
  ChevronRight,
  ChevronLeft,
  Check,
  Clock,
  ShieldCheck,
  AlertCircle,
  Lock,
} from 'lucide-react';

type Step = 1 | 2;

const WHATSAPP_NUMBER = '5492644802994';

const CARD_BRANDS = ['Visa', 'Mastercard', 'American Express'] as const;
type CardBrand = (typeof CARD_BRANDS)[number];

/** Resultado del pago con tarjeta, para la pantalla final */
interface CardOutcome {
  status: 'approved' | 'review' | 'unknown';
  sandbox: boolean;
  totalArs: number;
  installments: CardInstallments;
  brand: string | null;
  lastFour: string;
  orderRef: string | null;
  /** Retira en el showroom (el checkout se limpia al terminar) */
  pickup: boolean;
}

export default function CheckoutClient({ payway }: { payway: PaywayPublicConfig | null }) {
  // Recupera los datos que el cliente ya había escrito (ver store/checkout.ts)
  useEffect(() => {
    useCheckoutStore.persist.rehydrate();
  }, []);

  // El carrito vive en el navegador y el servidor lo ve vacío: si el checkout
  // se dibujara igual en los dos, no coinciden y React tira la página entera y
  // la vuelve a pintar (un parpadeo justo donde se cierra la venta). Hasta
  // montar se muestra un esqueleto neutro, idéntico en servidor y navegador.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const router = useRouter();
  const supabase = createBrowserClient();
  const cart = useCartStore();
  const checkout = useCheckoutStore();
  const { rate: dolarOficial, ready: rateReady } = useDolarRate();
  const [step, setStep] = useState<Step>(1);
  const [submitting, setSubmitting] = useState(false);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofUploading, setProofUploading] = useState(false);
  const [proofUploaded, setProofUploaded] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [orderComplete, setOrderComplete] = useState(false);
  const [completedOrderNumber, setCompletedOrderNumber] = useState<string | null>(null);
  const [completedPaymentMethod, setCompletedPaymentMethod] = useState<string | null>(null);
  // Marca de la tarjeta para cuotas: va en el WhatsApp así el link de pago se
  // arma de una, sin tener que preguntar
  const [cardBrand, setCardBrand] = useState<CardBrand | null>(null);
  const [cardBrandError, setCardBrandError] = useState(false);
  const [completedProofUploaded, setCompletedProofUploaded] = useState(false);
  // Transferencia: el pedido se confirma primero y recién después se muestran los datos para pagar
  const [completedTransfer, setCompletedTransfer] = useState<{ orderId: string; totalUsd: number; totalArs: number; account: PaymentAccount | null } | null>(null);
  // Identifica este checkout para guardar la "compra sin terminar" una sola vez y borrarla al pagar
  const checkoutRef = useRef<string>('');
  if (!checkoutRef.current && typeof window !== 'undefined') {
    try {
      checkoutRef.current = sessionStorage.getItem('tk-checkout-ref') || '';
      if (!checkoutRef.current) {
        checkoutRef.current = crypto.randomUUID();
        sessionStorage.setItem('tk-checkout-ref', checkoutRef.current);
      }
    } catch {
      checkoutRef.current = `c-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
  }
  /** La compra terminó: se borra la "compra sin terminar" y el próximo checkout usa otra referencia */
  const finishCheckoutLead = () => {
    if (checkoutRef.current) closeCheckoutLead(checkoutRef.current);
    try {
      sessionStorage.removeItem('tk-checkout-ref');
    } catch {
      /* nada */
    }
    checkoutRef.current = '';
  };
  // Tarjeta con Payway: cuotas elegidas, error del cobro y resultado final
  const [cardInstallments, setCardInstallments] = useState<CardInstallments>(1);
  const [cardError, setCardError] = useState<string | null>(null);
  const [cardOutcome, setCardOutcome] = useState<CardOutcome | null>(null);
  // Si el servidor avisa que cambió el dólar o la promo, se usa su cotización
  const [cardQuote, setCardQuote] = useState<{ dollarRate: number; promoOn: boolean } | null>(null);

  // La pantalla final reemplaza al formulario: sin esto quedaba a la altura del
  // botón de pagar y en el celular no se veía el "Pago aprobado"
  useEffect(() => {
    if (orderComplete) window.scrollTo({ top: 0 });
  }, [orderComplete]);

  // Al cambiar de paso se vuelve arriba: el paso nuevo arrancaba a la altura
  // del botón "Continuar" y había que subir para ver de qué se trataba.
  const stepChanged = useRef(false);
  const lastStep = useRef(step);
  if (lastStep.current !== step) stepChanged.current = true;
  useEffect(() => {
    if (lastStep.current === step) return;
    lastStep.current = step;
    window.scrollTo({ top: 0 });
  }, [step]);

  // En el checkout el carrito no vence: antes, a los 10 minutos se vaciaba y
  // mandaba a la persona al catálogo aunque estuviera cargando la tarjeta o
  // volviendo de la app del banco. Solo se respeta si ya llegó vencido.
  useEffect(() => {
    if (useCartStore.getState().checkExpiry()) {
      router.push('/productos');
      return;
    }
    useCartStore.getState().keepAlive();
    const interval = setInterval(() => useCartStore.getState().keepAlive(), 30_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Qué forma de pago mira cada persona: sirve para ver en cuál se van
  useEffect(() => {
    if (step === 2 && checkout.paymentMethod) {
      trackEvent('payment_method_selected', 'ecommerce', { method: checkout.paymentMethod });
    }
  }, [step, checkout.paymentMethod]);

  // Redirect if cart is empty
  // Espera a estar montado: en el primer dibujo React usa el carrito como lo ve
  // el servidor (vacío) y, sin esta guarda, mandaba afuera a quien sí tenía productos.
  useEffect(() => {
    if (mounted && cart.items.length === 0 && !orderComplete) {
      router.push('/productos');
    }
  }, [mounted, cart.items.length, orderComplete, router]);

  // Track: llegó al checkout con productos (una vez por visita a la página)
  const checkoutTrackedRef = useRef(false);
  useEffect(() => {
    if (cart.items.length > 0 && !checkoutTrackedRef.current) {
      checkoutTrackedRef.current = true;
      trackEvent('checkout_started', 'ecommerce', {
        items: cart.items.length,
        units: cart.items.reduce((acc, it) => acc + it.quantity, 0),
        // Para Meta: qué lleva y por cuánto
        value_usd: cart.items.reduce((acc, it) => acc + it.price * it.quantity, 0),
        slugs: cart.items.map((it) => it.slug),
      });
    }
  }, [cart.items]);

  const subtotalUSD = useMemo(
    () => cart.items.reduce((acc, it) => acc + it.price * it.quantity, 0),
    [cart.items]
  );
  // Recargo en tarjeta: 10% normal, 0% cuando el admin activa la promo en /admin/ajustes.
  // installments_3 = link de pago por WhatsApp (sin Payway); card = Payway en la web
  const isCardPayment = checkout.paymentMethod === 'installments_3';
  const isPayway = checkout.paymentMethod === 'card' && !!payway;
  const { active: promoOn } = useInstallmentsPromo();
  const surchargeRate = getCardSurchargeRate(promoOn);
  const cardPromoOn = cardQuote?.promoOn ?? promoOn;
  const cardRate = cardQuote?.dollarRate ?? dolarOficial;

  // Con la promo activa, 3 cuotas cuestan lo mismo que 1 pago: se ofrece primero.
  // Si se apaga antes de que elija, vuelve a 1 pago (3 cuotas ya tendrían recargo).
  const installmentsChosen = useRef(false);
  useEffect(() => {
    if (installmentsChosen.current) return;
    if (cardPromoOn) setCardInstallments(3);
    else if (!cardQuote) setCardInstallments(1);
  }, [cardPromoOn, cardQuote]);

  // ─── Cupón de descuento ───
  const [couponInput, setCouponInput] = useState('');
  const [couponValidating, setCouponValidating] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  // El cupón que recibió en el popup queda escrito: solo le falta tocar "Aplicar"
  useEffect(() => {
    try {
      const saved = localStorage.getItem('tk-cupon');
      if (saved) setCouponInput((current) => current || saved);
    } catch {
      /* sin almacenamiento: lo escribe a mano */
    }
  }, []);
  // Un cupón puede valer solo con transferencia/efectivo o solo con tarjeta: si
  // el medio elegido no corresponde, no descuenta (y no se manda con el pedido),
  // pero queda cargado por si cambia de medio de pago.
  const couponScope = checkout.appliedDiscount?.paymentScope ?? null;
  const chosenPaymentGroup = paymentGroup(checkout.paymentMethod);
  const couponBlocked = !!couponScope && !!chosenPaymentGroup && chosenPaymentGroup !== couponScope;
  const activeCouponCode = couponBlocked ? null : checkout.appliedDiscount?.code ?? null;
  const discountAmount = couponBlocked ? 0 : Math.min(checkout.appliedDiscount?.amount ?? 0, subtotalUSD);
  const discountedSubtotalUSD = subtotalUSD - discountAmount;

  const handleApplyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setCouponValidating(true);
    setCouponError(null);
    try {
      const res = await fetch('/api/coupons/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          subtotal: subtotalUSD,
          // Con el carrito el servidor sabe a qué productos aplica (marca, categoría, ofertas)
          items: cart.items.map((it) => ({ productId: it.productId, quantity: it.quantity })),
          email: checkout.contact.email || null,
          document: checkout.contact.document || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCouponError(data.error || 'No se pudo validar el cupón');
        checkout.setAppliedDiscount(null);
        return;
      }
      checkout.setAppliedDiscount({
        code: code.toUpperCase(),
        type: data.type,
        value: data.value,
        amount: data.discountAmount,
        paymentScope: data.paymentScope ?? null,
        headline: data.headline,
        partial: !!data.partial,
      });
    } catch {
      setCouponError('Error de conexión. Intentá de nuevo.');
    } finally {
      setCouponValidating(false);
    }
  };

  const handleRemoveCoupon = () => {
    checkout.setAppliedDiscount(null);
    setCouponInput('');
    setCouponError(null);
  };

  const totalUSD = isPayway
    ? cardTotalUsd(discountedSubtotalUSD, cardInstallments, cardPromoOn)
    : isCardPayment
      ? discountedSubtotalUSD * (1 + surchargeRate)
      : discountedSubtotalUSD;
  // Con Payway el monto en pesos sale de la misma cuenta que hace el servidor al cobrar
  const totalARS = isPayway
    ? cardTotalArs(discountedSubtotalUSD, cardInstallments, cardPromoOn, cardRate)
    : totalUSD * dolarOficial;
  // Qué líneas lleva el resumen: recargo, promo y valor de la cuota
  // El link por WhatsApp es siempre en 3 cuotas; con Payway, lo que eligió el cliente
  const installmentsCount = isCardPayment ? 3 : isPayway ? cardInstallments : 1;
  const inInstallments = installmentsCount > 1;
  const surchargePct = isPayway
    ? surchargeLabel(cardInstallments, cardPromoOn)
    : isCardPayment && !promoOn
      ? '10%'
      : null;
  const showSurcharge = inInstallments && !!surchargePct;
  const showPromo = installmentsCount === 3 && (isPayway ? cardPromoOn : isCardPayment && promoOn);

  // ─── Step 1 Validation ───
  const validateStep1 = useCallback((): boolean => {
    const e: Record<string, string> = {};

    if (checkout.fulfillment === 'shipping') {
      if (!checkout.contact.firstName.trim()) e.firstName = 'Nombre requerido';
      if (!checkout.contact.lastName.trim()) e.lastName = 'Apellido requerido';
      if (!checkout.contact.email.trim()) e.email = 'Email requerido';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(checkout.contact.email)) e.email = 'Email inválido';
      if (!checkout.contact.phone.trim()) e.phone = 'Teléfono requerido';
      if (!checkout.address.street.trim()) e.street = 'Dirección requerida';
      if (!checkout.address.postalCode.trim()) e.postalCode = 'Código postal requerido';
      if (!checkout.address.city.trim()) e.city = 'Localidad requerida';
      if (!canonicalProvince(checkout.address.province)) e.province = 'Elegí la provincia';
      if (!checkout.contact.document.trim()) e.document = 'DNI requerido';
    } else {
      // Pickup: todos los datos personales
      if (!checkout.contact.firstName.trim()) e.firstName = 'Nombre requerido';
      if (!checkout.contact.lastName.trim()) e.lastName = 'Apellido requerido';
      if (!checkout.contact.email.trim()) e.email = 'Email requerido';
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(checkout.contact.email)) e.email = 'Email inválido';
      if (!checkout.contact.phone.trim()) e.phone = 'Teléfono requerido';
      if (!checkout.contact.document.trim()) e.document = 'DNI requerido';
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  }, [checkout]);

  const handleContinueToPayment = () => {
    if (validateStep1()) {
      setStep(2);
      trackEvent('checkout_payment_step', 'ecommerce', { total_usd: totalUSD, fulfillment: checkout.fulfillment });
      // Queda guardada como "compra sin terminar" en /admin/consultas; si paga, se borra sola.
      // Con el teléfono el dueño puede escribirle y ayudarla a terminar.
      const first = cart.items[0];
      if (first && checkout.contact.phone.trim()) {
        const lines = cart.items.map((it) => `• ${it.title} (talle ${it.size}) x${it.quantity}`).join('\n');
        void saveLead({
          kind: 'checkout',
          ref: checkoutRef.current || null,
          phone: checkout.contact.phone,
          name: `${checkout.contact.firstName} ${checkout.contact.lastName}`.trim(),
          product_slug: first.slug,
          product_title: cart.items.length > 1 ? `${first.title} y ${cart.items.length - 1} más` : first.title,
          size: cart.items.length === 1 ? first.size : null,
          message:
            `${lines}\nTotal: US$ ${discountedSubtotalUSD.toFixed(2)} (${formatARS(discountedSubtotalUSD * dolarOficial)})\n` +
            `${checkout.fulfillment === 'shipping' ? `Envío a ${checkout.address.city}, ${checkout.address.province}` : 'Retiro en showroom'}\n` +
            `Email: ${checkout.contact.email}`,
        });
      }
      return;
    }
    trackEvent('checkout_field_error', 'ecommerce', { step: 1 });
    // En el celular el error suele quedar fuera de pantalla y parecía que el
    // botón no hacía nada: se lleva al primer campo que falta y se enfoca.
    requestAnimationFrame(() => {
      const first = document.querySelector<HTMLInputElement>('[aria-invalid="true"]');
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      first?.focus({ preventScroll: true });
    });
  };

  // ─── Submit Order ───
  const handleSubmitOrder = async () => {
    if (!checkout.paymentMethod) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.items.map((it) => ({
            productId: it.productId,
            title: it.title,
            slug: it.slug,
            price: it.price,
            size: it.size,
            quantity: it.quantity,
          })),
          fulfillment: checkout.fulfillment,
          paymentMethod: checkout.paymentMethod,
          contact: checkout.contact,
          address: checkout.fulfillment === 'shipping' ? checkout.address : null,
          couponCode: activeCouponCode,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setErrors({ submit: data.error || 'Error al procesar la orden' });
        trackEvent('order_error', 'ecommerce', { method: checkout.paymentMethod, status: res.status });
        setSubmitting(false);
        return;
      }

      const orderId = data.orderId;
      checkout.setOrderId(orderId);

      trackEvent('purchase', 'ecommerce', {
        order: data.orderNumber || orderId.slice(0, 8),
        total_usd: totalUSD,
        method: checkout.paymentMethod,
        slugs: cart.items.map((it) => it.slug),
        units: cart.items.reduce((acc, it) => acc + it.quantity, 0),
      });

      // Upload proof if provided (optional) — swallow errors so order success always shows
      if (checkout.paymentMethod === 'crypto_transfer' && proofFile) {
        await uploadProof(orderId, proofFile);
      }

      setCompletedOrderNumber(data.orderNumber || orderId.slice(0, 8));
      setCompletedPaymentMethod(checkout.paymentMethod);
      setCompletedProofUploaded(proofUploaded);
      if (checkout.paymentMethod === 'crypto_transfer') {
        setCompletedTransfer({ orderId, totalUsd: discountedSubtotalUSD, totalArs: discountedSubtotalUSD * dolarOficial, account: data.paymentAccount ?? null });
      }
      finishCheckoutLead();
      setOrderComplete(true);
      cart.clear();
      checkout.reset();
    } catch (err) {
      setErrors({ submit: 'Error de conexión. Intentá de nuevo.' });
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Installments: solo abre WhatsApp con el link de pago — no crea ninguna orden ───
  const handleInstallmentsWhatsApp = () => {
    if (!cardBrand) {
      setCardBrandError(true);
      document.getElementById('card-brand')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setSubmitting(true);
    try {
      trackEvent('installments_link_requested', 'ecommerce', {
        total_usd: totalUSD,
        method: 'installments_3',
        card_brand: cardBrand,
      });

      const waMessage =
        `¡Hola! Quiero pagar en *3 cuotas${promoOn ? ' sin interés' : ''}* con tarjeta de crédito.\n` +
        `💳 *Tarjeta:* ${cardBrand}\n\n` +
        `📦 *Productos:*\n${cart.items
          .map((it) => `• ${it.title} (Talle ${it.size}) x${it.quantity} — $${it.price.toFixed(2)} USD`)
          .join('\n')}\n\n` +
        `💰 *Subtotal (precio base):* $${subtotalUSD.toFixed(2)} USD\n` +
        (discountAmount > 0
          ? `🎟 *Cupón ${checkout.appliedDiscount?.code}:* -$${discountAmount.toFixed(2)} USD\n`
          : '') +
        (promoOn
          ? `🔥 *PROMO: SIN recargo*\n`
          : `➕ *Recargo tarjeta (10%):* +$${(discountedSubtotalUSD * surchargeRate).toFixed(2)} USD\n`) +
        `✅ *TOTAL A COBRAR:* $${totalUSD.toFixed(2)} USD (${formatCurrency(totalARS)})\n` +
        `💳 *3 cuotas de:* ${formatCurrency(totalARS / 3)}\n\n` +
        `👤 *Datos del comprador:*\n` +
        `Nombre: ${checkout.contact.firstName} ${checkout.contact.lastName}\n` +
        `DNI: ${checkout.contact.document}\n` +
        `Email: ${checkout.contact.email}\n` +
        `Teléfono: ${checkout.contact.phone}\n\n` +
        (checkout.fulfillment === 'shipping'
          ? `🚚 *Envío a domicilio:*\n` +
            `Dirección: ${checkout.address.street}\n` +
            `Localidad: ${checkout.address.city}\n` +
            `Provincia: ${checkout.address.province}\n` +
            `CP: ${checkout.address.postalCode}`
          : `🏪 *Retiro en Showroom*`);

      window.open(
        `https://api.whatsapp.com/send?phone=${WHATSAPP_NUMBER}&text=${encodeURIComponent(waMessage)}`,
        '_blank'
      );

      setCompletedOrderNumber(null);
      setCompletedPaymentMethod('installments_3');
      setCompletedProofUploaded(false);
      finishCheckoutLead();
      setOrderComplete(true);
      cart.clear();
      checkout.reset();
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Tarjeta con Payway: el token ya está, el servidor reserva y cobra ───
  const handleCardToken = async (card: CardToken) => {
    if (submitting) return;
    setSubmitting(true);
    setCardError(null);
    const installments = cardInstallments;
    const shownArs = totalARS;
    try {
      const res = await fetch('/api/payments/card', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.items.map((it) => ({
            productId: it.productId,
            title: it.title,
            slug: it.slug,
            price: it.price,
            size: it.size,
            quantity: it.quantity,
          })),
          fulfillment: checkout.fulfillment,
          paymentMethod: 'card',
          contact: checkout.contact,
          address: checkout.fulfillment === 'shipping' ? checkout.address : null,
          couponCode: activeCouponCode,
          card: { ...card, installments, totalArs: shownArs },
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (data?.code === 'price_changed' && data.quote) {
        setCardQuote({ dollarRate: data.quote.dollarRate, promoOn: data.quote.promoOn });
        setCardError(data.error);
        return;
      }

      if (data?.status === 'approved' || data?.status === 'review' || data?.status === 'unknown') {
        const brand = cardBrandOf(card.bin);
        if (data.status === 'approved' && !data.sandbox) {
          trackEvent('purchase', 'ecommerce', {
            order: data.orderNumber || String(data.orderId || '').slice(0, 8),
            total_usd: totalUSD,
            method: 'card',
            installments,
            slugs: cart.items.map((it) => it.slug),
            units: cart.items.reduce((acc, it) => acc + it.quantity, 0),
          });
        }
        setCardOutcome({
          status: data.status,
          sandbox: !!data.sandbox,
          totalArs: Number(data.totalArs) || shownArs,
          installments,
          brand: brand ? CARD_BRAND_LABEL[brand] : null,
          lastFour: card.lastFour,
          orderRef: data.orderNumber || (data.orderId ? String(data.orderId).slice(0, 8) : null),
          pickup: checkout.fulfillment === 'pickup',
        });
        setCompletedOrderNumber(data.orderNumber || null);
        setCompletedPaymentMethod('card');
        setCompletedProofUploaded(false);
        finishCheckoutLead();
        setOrderComplete(true);
        cart.clear();
        checkout.reset();
        return;
      }

      // Rechazado por el banco, stock que cambió o datos que faltan: el error va arriba del botón
      trackEvent('card_payment_failed', 'ecommerce', {
        installments,
        status: res.status,
        reason: typeof data?.reason === 'string' ? data.reason.slice(0, 80) : undefined,
      });
      setCardError(data?.error || 'No pudimos procesar el pago. Probá de nuevo o elegí otro medio de pago.');
    } catch {
      setCardError('Se cortó la conexión. Antes de volver a intentar, fijate si te llegó el aviso del banco o escribinos por WhatsApp.');
    } finally {
      setSubmitting(false);
    }
  };

  // ─── Proof Upload ───
  const handleProofUpload = (file: File) => {
    setProofFile(file);
    setProofUploaded(true);
    setErrors((e) => {
      const { proof, ...rest } = e;
      return rest;
    });
  };

  if (!mounted) {
    return (
      <div className="mx-auto max-w-6xl py-3 md:px-4 md:py-10" aria-busy="true" aria-label="Cargando checkout">
        <h1 className="t-display text-gray-900">Finalizar compra</h1>
        <div className="mt-4 grid grid-cols-2 gap-2 lg:max-w-[420px]">
          <div className="skeleton h-1 rounded-full" />
          <div className="skeleton h-1 rounded-full" />
        </div>
        <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
          <div className="space-y-2.5">
            <div className="skeleton h-[72px] rounded-[20px] lg:hidden" />
            <div className="skeleton !mt-8 h-7 w-48 rounded-lg lg:!mt-0" />
            <div className="skeleton h-[76px] rounded-[18px]" />
            <div className="skeleton h-[76px] rounded-[18px]" />
          </div>
          <div className="skeleton hidden h-[320px] rounded-[20px] lg:block" />
        </div>
      </div>
    );
  }

  // ─── Pago con tarjeta terminado ───
  if (orderComplete && cardOutcome) {
    const o = cardOutcome;
    const approved = o.status === 'approved';
    const paidLine = `${formatCurrency(o.totalArs)}${o.installments > 1 ? ` en ${o.installments} cuotas de ${formatCurrency(o.totalArs / o.installments)}` : ' en 1 pago'}${o.brand ? ` con ${o.brand}` : ''}${o.lastFour ? ` terminada en ${o.lastFour}` : ''}`;
    const waText = encodeURIComponent(
      `Hola, pagué con tarjeta en la web y quiero confirmar el pago.${o.orderRef ? ` Pedido ${o.orderRef}.` : ''}`
    );
    return (
      <Outcome
        icon={approved ? <DrawnCheck /> : <Clock className="h-9 w-9 text-white" strokeWidth={1.7} aria-hidden />}
        title={o.sandbox && approved ? 'Pago de prueba aprobado' : approved ? 'Pago aprobado' : 'Estamos confirmando tu pago'}
        body={
          o.sandbox ? (
            'Modo de prueba de Payway: no se cobró nada y el pedido no se guardó.'
          ) : approved ? (
            <>
              {completedOrderNumber ? (
                <>
                  Tu pedido <span className="font-semibold text-gray-900">{completedOrderNumber}</span> está confirmado.{' '}
                </>
              ) : (
                'Tu pedido está confirmado. '
              )}
              Pagaste {paidLine}.
            </>
          ) : (
            'El banco todavía no nos confirmó el cobro. No lo intentes de nuevo: te escribimos apenas se acredite.'
          )
        }
        next={
          o.sandbox
            ? []
            : [
                approved
                  ? o.pickup
                    ? 'Te contactamos para coordinar el retiro en el showroom.'
                    : 'Te avisamos por WhatsApp o email cuando lo despachemos.'
                  : 'Tu pedido queda reservado mientras se confirma el pago.',
                <>
                  Si tenés dudas,{' '}
                  <a href={`https://wa.me/${WHATSAPP_NUMBER}?text=${waText}`} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                    escribinos por WhatsApp
                  </a>
                  .
                </>,
              ]
        }
      />
    );
  }

  // ─── Transferencia: pedido reservado, falta pagar ───
  if (orderComplete && completedTransfer) {
    return (
      <div className="bg-white py-8 md:py-14">
        <div className="success-enter mx-auto max-w-md space-y-6 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gray-900">
            <DrawnCheck />
          </div>
          <h1 className="t-display text-gray-900">Tu pedido está reservado</h1>
          <p className="t-body text-gray-600">
            Pedido <span className="font-semibold text-gray-900">{completedOrderNumber}</span>. Para confirmarlo, transferí el
            total y mandanos el comprobante.
          </p>
          <TransferInstructions
            account={completedTransfer.account}
            orderId={completedTransfer.orderId}
            orderRef={completedOrderNumber || ''}
            totalUsd={completedTransfer.totalUsd}
            totalArs={completedTransfer.totalArs}
          />
          <Link href="/productos" className="link-apple inline-flex t-body">
            Seguir mirando
          </Link>
        </div>
      </div>
    );
  }

  // ─── Order Complete Screen ───
  if (orderComplete) {
    return (
      <Outcome
        icon={<DrawnCheck />}
        title={completedPaymentMethod === 'installments_3' ? 'Listo' : 'Pedido confirmado'}
        body={
          completedPaymentMethod === 'installments_3' ? (
            'Te enviamos tu pedido por WhatsApp para coordinar el link de pago con tarjeta.'
          ) : (
            <>
              Registramos tu pedido <span className="font-semibold text-gray-900">{completedOrderNumber}</span>.
            </>
          )
        }
        next={[
          completedPaymentMethod === 'crypto_transfer' &&
            (completedProofUploaded ? (
              'Recibimos el comprobante. Lo validamos a la brevedad.'
            ) : (
              <>
                Mandanos el comprobante de la transferencia por{' '}
                <a href={`https://wa.me/${WHATSAPP_NUMBER}`} target="_blank" rel="noopener noreferrer" className="text-primary underline">
                  WhatsApp
                </a>
                .
              </>
            )),
          completedPaymentMethod === 'installments_3' && 'Te mandamos el link de pago con tarjeta por WhatsApp.',
          completedPaymentMethod === 'cash' && 'Te contactamos para coordinar el retiro en el showroom.',
          'Te avisamos cada novedad por WhatsApp o email.',
        ]}
      />
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-6xl mx-auto py-3 md:px-4 md:py-10">
        {/* Header */}
        <h1 className="t-display text-gray-900">Finalizar compra</h1>
        <ol className="mt-4 grid grid-cols-2 gap-2 lg:max-w-[420px]" aria-label="Pasos">
          {['Entrega', 'Pago'].map((label, i) => (
            <li key={label} aria-current={step === i + 1 ? 'step' : undefined}>
              <span aria-hidden className={cn('block h-1 rounded-full transition-colors duration-300', step >= i + 1 ? 'bg-[#1d1d1f]' : 'bg-[#d2d2d7]')} />
              <span className={cn('mt-2 block text-[14px] tracking-[-0.016em]', step === i + 1 ? 'font-semibold text-gray-900' : 'text-gray-600')}>
                {i + 1}. {label}
              </span>
            </li>
          ))}
        </ol>

        {/* Celular: qué estás comprando y cuánto, arriba. El resumen completo queda al final. */}
        <details className="faq-item group mt-5 rounded-[20px] bg-parchment px-4 lg:hidden">
          <summary className="flex min-h-[72px] cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span className="flex min-w-0 items-center gap-3">
              {cart.items[0]?.imageUrl && (
                <img src={cart.items[0].imageUrl} alt="" className="h-12 w-12 shrink-0 rounded-[12px] bg-white object-contain" />
              )}
              <span className="min-w-0 leading-tight">
                <span className="block truncate text-[15px] font-semibold tracking-[-0.016em] text-gray-900">
                  {cart.items.reduce((n, it) => n + it.quantity, 0) === 1 ? '1 producto' : `${cart.items.reduce((n, it) => n + it.quantity, 0)} productos`}
                </span>
                <span className="mt-0.5 block text-[13px] text-gray-600">Envío gratis</span>
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              <span className="text-right leading-tight">
                <span className="block text-[17px] font-semibold tracking-[-0.022em] text-gray-900 tabular-nums">{formatARS(totalARS)}</span>
                {inInstallments && (
                  <span className="mt-0.5 block text-[13px] text-gray-600 tabular-nums">
                    {installmentsCount} × {formatARS(totalARS / installmentsCount)}
                  </span>
                )}
              </span>
              <ChevronRight className="h-4 w-4 text-gray-600 transition-transform duration-200 group-open:rotate-90" aria-hidden />
            </span>
          </summary>
          <ul className="space-y-2.5 border-t border-[#d6d6d6] py-3.5">
            {cart.items.map((it) => (
              <li key={`${it.productId}-${it.size}`} className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="min-w-0 truncate text-gray-900">
                  {it.title} <span className="text-gray-600">· {sizeLabel(it.size)}{it.quantity > 1 ? ` · x${it.quantity}` : ''}</span>
                </span>
                <span className="shrink-0 text-gray-700 tabular-nums">US$ {(it.price * it.quantity).toFixed(2)}</span>
              </li>
            ))}
          </ul>
        </details>

        <div className="mt-7 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10">
          {/* Main content — al cambiar de paso entra de nuevo */}
          <div key={step} className={`space-y-7 ${stepChanged.current ? 'step-enter' : ''}`}>
            {/* ═══════════════ STEP 1: DELIVERY ═══════════════ */}
            {step === 1 && (
              <>
                {/* Delivery method selector */}
                <section aria-labelledby="entrega-title">
                  <h2 id="entrega-title" className="t-tagline text-gray-900">
                    ¿Cómo lo recibís?
                  </h2>
                  <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    <PaymentOption
                      selected={checkout.fulfillment === 'pickup'}
                      onClick={() => checkout.setFulfillment('pickup')}
                      icon={<Store className="h-5 w-5" strokeWidth={1.7} />}
                      title="Retiro en el showroom"
                      description="Gratis, en San Juan"
                    />
                    <PaymentOption
                      selected={checkout.fulfillment === 'shipping'}
                      onClick={() => checkout.setFulfillment('shipping')}
                      icon={<Truck className="h-5 w-5" strokeWidth={1.7} />}
                      title="Envío a domicilio"
                      description="Gratis a todo el país"
                    />
                  </div>
                </section>

                {/* Contact info & shipping address */}
                <section aria-labelledby="datos-title">
                  <h2 id="datos-title" className="t-tagline text-gray-900">
                    {checkout.fulfillment === 'shipping' ? '¿A dónde lo mandamos?' : 'Tus datos'}
                  </h2>

                  {/* Los datos cortos van de a dos por renglón también en el celular: el formulario queda más corto */}
                  <div className="mt-3 grid grid-cols-2 items-start gap-x-3 gap-y-4">
                    <InputField label="Nombre" value={checkout.contact.firstName} error={errors.firstName}
                      autoComplete="given-name" inputMode="text"
                      onChange={(v) => checkout.updateContact({ firstName: v })} />
                    <InputField label="Apellido" value={checkout.contact.lastName} error={errors.lastName}
                      autoComplete="family-name" inputMode="text"
                      onChange={(v) => checkout.updateContact({ lastName: v })} />

                    <div className="col-span-2">
                      <InputField label="Email" type="email" value={checkout.contact.email} error={errors.email}
                        autoComplete="email" inputMode="email"
                        onChange={(v) => checkout.updateContact({ email: v })} />
                    </div>

                    <InputField label="Teléfono" type="tel" value={checkout.contact.phone} error={errors.phone}
                      autoComplete="tel" inputMode="tel"
                      onChange={(v) => checkout.updateContact({ phone: v })} />
                    {/* DNI: requerido siempre */}
                    <InputField label="DNI" value={checkout.contact.document} error={errors.document}
                      autoComplete="off" inputMode="numeric"
                      onChange={(v) => checkout.updateContact({ document: v })} />

                    {/* Campos de envío */}
                    {checkout.fulfillment === 'shipping' && (
                      <>
                        <div className="col-span-2">
                          <InputField label="Dirección" value={checkout.address.street} error={errors.street}
                            autoComplete="street-address" inputMode="text"
                            onChange={(v) => checkout.updateAddress({ street: v })} placeholder="Calle, número, piso y depto" />
                        </div>
                        <InputField label="Código postal" value={checkout.address.postalCode} error={errors.postalCode}
                          autoComplete="postal-code" inputMode="numeric"
                          onChange={(v) => checkout.updateAddress({ postalCode: v })} />
                        <InputField label="Localidad" value={checkout.address.city} error={errors.city}
                          autoComplete="address-level2" inputMode="text"
                          onChange={(v) => checkout.updateAddress({ city: v })} />
                        <div className="col-span-2">
                          <ProvinceSelect label="Provincia" value={checkout.address.province} error={errors.province}
                            autoComplete="address-level1"
                            onChange={(v) => checkout.updateAddress({ province: v })} />
                        </div>
                      </>
                    )}
                  </div>

                  <button type="button" onClick={handleContinueToPayment} className="btn-apple mt-6 min-h-[52px] w-full">
                    Continuar al pago
                  </button>
                </section>
              </>
            )}

            {/* ═══════════════ STEP 2: PAYMENT ═══════════════ */}
            {step === 2 && (
              <>
                <button
                  onClick={() => setStep(1)}
                  className="-mb-3 -mt-2 -ml-1 inline-flex min-h-[44px] items-center gap-0.5 text-[15px] tracking-[-0.016em] text-primary active:opacity-60"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                  Volver a entrega
                </button>

                <section aria-labelledby="pago-title">
                  <h2 id="pago-title" className="t-tagline text-gray-900">
                    ¿Cómo querés pagar?
                  </h2>

                  <div className="mt-3 space-y-2.5">
                    {/* Option A: Cash — ONLY for pickup */}
                    {checkout.fulfillment === 'pickup' && (
                      <PaymentOption
                        selected={checkout.paymentMethod === 'cash'}
                        onClick={() => checkout.setPaymentMethod('cash')}
                        icon={<Banknote className="h-5 w-5" strokeWidth={1.7} />}
                        title="Efectivo"
                        description="Pagás al retirar en el showroom"
                      />
                    )}

                    {/* Option B: Crypto / Transfer */}
                    <PaymentOption
                      selected={checkout.paymentMethod === 'crypto_transfer'}
                      onClick={() => checkout.setPaymentMethod('crypto_transfer')}
                      icon={<Landmark className="h-5 w-5" strokeWidth={1.7} />}
                      title="Transferencia o cripto"
                      description={rateReady ? `${formatARS(discountedSubtotalUSD * dolarOficial)}, sin recargo` : 'Sin recargo'}
                    />

                    {/* Option C: tarjeta en la web con Payway, o el link por WhatsApp si no está configurado */}
                    {payway ? (
                      <PaymentOption
                        selected={checkout.paymentMethod === 'card'}
                        onClick={() => {
                          checkout.setPaymentMethod('card');
                          setCardError(null);
                        }}
                        icon={<CreditCard className="h-5 w-5" strokeWidth={1.7} />}
                        title="Tarjeta de crédito"
                        description={
                          cardPromoOn
                            ? rateReady
                              ? `3 × ${formatARS((discountedSubtotalUSD * cardRate) / 3)} sin interés`
                              : '3 cuotas sin interés'
                            : 'En 1 pago sin recargo, o en 3 o 6 cuotas con recargo'
                        }
                        highlight={cardPromoOn}
                      />
                    ) : (
                    <PaymentOption
                      selected={checkout.paymentMethod === 'installments_3'}
                      onClick={() => checkout.setPaymentMethod('installments_3')}
                      icon={<CreditCard className="h-5 w-5" strokeWidth={1.7} />}
                      title="Tarjeta de crédito"
                      description={
                        promoOn
                          ? rateReady
                            ? `3 × ${formatARS((discountedSubtotalUSD * dolarOficial) / 3)} sin interés`
                            : '3 cuotas sin interés'
                          : '3 cuotas con 10% de recargo'
                      }
                      highlight={promoOn}
                    />
                    )}
                  </div>
                </section>

                {/* Tarjeta de crédito con Payway */}
                {isPayway && payway && (
                  <div className="step-enter border-t border-[#d6d6d6] pt-6">
                    <CardPayment
                      config={payway}
                      subtotalUsd={discountedSubtotalUSD}
                      installments={cardInstallments}
                      onInstallmentsChange={(n) => {
                        installmentsChosen.current = true;
                        setCardInstallments(n);
                        setCardError(null);
                      }}
                      promoOn={cardPromoOn}
                      dollarRate={cardRate}
                      rateReady={rateReady || !!cardQuote}
                      defaultName={`${checkout.contact.firstName} ${checkout.contact.lastName}`.trim()}
                      defaultDocument={checkout.contact.document.replace(/\D/g, '')}
                      shippingAddress={
                        checkout.fulfillment === 'shipping'
                          ? {
                              street: [checkout.address.street, checkout.address.number].filter((x) => x.trim()).join(' '),
                              postalCode: checkout.address.postalCode,
                              city: checkout.address.city,
                              province: checkout.address.province,
                            }
                          : null
                      }
                      submitting={submitting}
                      error={cardError}
                      onToken={handleCardToken}
                    />
                  </div>
                )}

                {/* Payment details panel */}
                {checkout.paymentMethod === 'cash' && (
                  <p className="step-enter rounded-[20px] bg-parchment px-4 py-3.5 text-[15px] leading-[1.45] tracking-[-0.016em] text-gray-700">
                    <span className="font-semibold text-gray-900">Pagás al retirar.</span> Tu pedido queda reservado y te mandamos la dirección exacta por email.
                  </p>
                )}

                {checkout.paymentMethod === 'crypto_transfer' && (
                  <div className="step-enter space-y-4 border-t border-[#d6d6d6] pt-6">
                    <h3 className="t-tagline text-gray-900">Pagás por transferencia</h3>
                    <div className="rounded-[20px] bg-parchment p-4">
                      <p className="text-[13px] text-gray-600">Total a transferir</p>
                      <p className="text-[28px] font-semibold leading-tight tracking-[-0.02em] text-gray-900 tabular-nums">
                        {formatARS(discountedSubtotalUSD * dolarOficial)}
                      </p>
                      <p className="text-[14px] text-gray-600 tabular-nums">US$ {discountedSubtotalUSD.toFixed(2)}, también en dólares o USDT</p>
                    </div>
                    {/* Primero queda el pedido, después se paga: así no se pierde si sale a la app del banco */}
                    <ol className="space-y-2.5 text-[15px] text-gray-700">
                      <li className="flex gap-3"><span className="font-semibold text-gray-900">1.</span>Confirmás el pedido y queda reservado a tu nombre.</li>
                      <li className="flex gap-3"><span className="font-semibold text-gray-900">2.</span>Te mostramos el alias y el monto para copiar.</li>
                      <li className="flex gap-3"><span className="font-semibold text-gray-900">3.</span>Transferís y nos mandás el comprobante.</li>
                    </ol>
                  </div>
                )}

                {checkout.paymentMethod === 'installments_3' && (
                  <div className="step-enter space-y-5 border-t border-[#d6d6d6] pt-6">
                    <div>
                      <h3 className="t-tagline text-gray-900">{promoOn ? '3 cuotas sin interés' : '3 cuotas con tarjeta'}</h3>
                      <p className="mt-1 text-[15px] leading-[1.45] tracking-[-0.016em] text-gray-600">
                        {promoOn ? 'Sin recargo: pagás lo mismo que en efectivo.' : 'Con 10% de recargo sobre el precio.'} Te mandamos el link de pago por WhatsApp.
                      </p>
                    </div>

                    {/* Marca de la tarjeta: obligatoria, viaja en el mensaje de WhatsApp */}
                    <fieldset id="card-brand" className="scroll-mt-24">
                      <legend className="field-label !mb-0">¿Con qué tarjeta vas a pagar?</legend>
                      <div role="radiogroup" aria-label="Tarjeta de crédito" className="mt-2.5 grid grid-cols-3 gap-2">
                        {CARD_BRANDS.map((b) => (
                          <button
                            key={b}
                            type="button"
                            role="radio"
                            aria-checked={cardBrand === b}
                            onClick={() => {
                              setCardBrand(b);
                              setCardBrandError(false);
                            }}
                            className={cn(
                              'min-h-[52px] rounded-[14px] px-2 text-[14px] leading-tight text-gray-900 transition-[transform,box-shadow] duration-150 active:scale-[0.98]',
                              cardBrand === b
                                ? 'font-semibold shadow-[inset_0_0_0_2px_#0071e3]'
                                : cardBrandError
                                  ? 'shadow-[inset_0_0_0_1px_#e30000]'
                                  : 'shadow-[inset_0_0_0_1px_#c7c7cc]'
                            )}
                          >
                            {b}
                          </button>
                        ))}
                      </div>
                      {cardBrandError && (
                        <p role="alert" className="field-error">
                          Elegí la tarjeta para que te mandemos el link de pago.
                        </p>
                      )}
                    </fieldset>

                    <div className="rounded-[20px] bg-parchment p-4 tabular-nums">
                      <p className="text-[28px] font-semibold leading-tight tracking-[-0.02em] text-gray-900">3 × {formatARS(totalARS / 3)}</p>
                      <p className="mt-0.5 text-[14px] text-gray-600">
                        Total {formatARS(totalARS)}
                        {!promoOn && `, incluye 10% de recargo (US$ ${(discountedSubtotalUSD * surchargeRate).toFixed(2)})`}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleInstallmentsWhatsApp}
                      disabled={submitting}
                      className="btn-apple min-h-[52px] w-full disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting ? (
                        <>
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />
                          Procesando…
                        </>
                      ) : (
                        'Confirmar y abrir WhatsApp'
                      )}
                    </button>
                  </div>
                )}

                {/* Submit error */}
                {errors.submit && (
                  <div role="alert" className="flex items-start gap-2.5 rounded-[16px] bg-red-50 px-4 py-3.5">
                    <AlertCircle className="mt-0.5 h-[18px] w-[18px] shrink-0 text-red-600" aria-hidden />
                    <p className="text-[15px] leading-[1.4] text-red-700">{errors.submit}</p>
                  </div>
                )}

                {/* Confirm button */}
                {checkout.paymentMethod && checkout.paymentMethod !== 'installments_3' && checkout.paymentMethod !== 'card' && (
                  <button
                    onClick={handleSubmitOrder}
                    disabled={submitting}
                    className="btn-apple min-h-[52px] w-full disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submitting ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" aria-hidden />
                        Procesando…
                      </>
                    ) : (
                      <>
                        {checkout.paymentMethod === 'crypto_transfer' ? 'Confirmar pedido y ver datos de pago' : 'Confirmar pedido'}
                      </>
                    )}
                  </button>
                )}
              </>
            )}
            <div className="lg:hidden">
              <CheckoutHelp />
            </div>
          </div>

          {/* ═══════════════ ORDER SUMMARY SIDEBAR ═══════════════ */}
          <div className="lg:sticky lg:top-6 lg:self-start space-y-4">
            <div className="space-y-4 rounded-[20px] bg-parchment p-5">
              <h2 className="t-tagline text-gray-900">Resumen del pedido</h2>

              <div className="space-y-3.5 lg:max-h-[320px] lg:overflow-y-auto">
                {cart.items.map((it) => (
                  <div key={`${it.productId}-${it.size}`} className="flex items-center gap-3.5">
                    <span className="h-[60px] w-[60px] shrink-0 overflow-hidden rounded-[14px] bg-white">
                      {it.imageUrl && <img src={it.imageUrl} alt="" className="h-full w-full object-contain" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[14px] font-semibold leading-snug tracking-[-0.016em] text-gray-900">{it.title}</p>
                      <p className="mt-0.5 text-[13px] text-gray-600">
                        {sizeLabel(it.size)}
                        {it.quantity > 1 && ` · ${it.quantity} unidades`}
                      </p>
                    </div>
                    <p className="whitespace-nowrap text-[14px] font-semibold text-gray-900 tabular-nums">${(it.price * it.quantity).toFixed(2)}</p>
                  </div>
                ))}
              </div>

              {/* Cupón de descuento */}
              <div className="border-t border-[#d6d6d6] pt-4">
                {checkout.appliedDiscount ? (
                  <div className="space-y-1.5">
                    <div className={cn('flex items-center justify-between gap-2 rounded-lg px-3 py-2', couponBlocked ? 'bg-gray-100' : 'bg-gray-900')}>
                      <span className={cn('min-w-0 text-xs font-black', couponBlocked ? 'text-gray-600' : 'text-white')}>
                        Cupón {checkout.appliedDiscount.code} {couponBlocked ? 'sin aplicar' : 'aplicado'}
                      </span>
                      <button
                        onClick={handleRemoveCoupon}
                        className={cn('-my-2 shrink-0 py-2 text-xs font-bold underline', couponBlocked ? 'text-gray-700' : 'text-white hover:text-gray-300')}
                      >
                        Quitar
                      </button>
                    </div>
                    {couponBlocked && couponScope ? (
                      <p role="status" className="text-xs font-bold text-red-600">
                        Este cupón vale solo pagando con {PAYMENT_SCOPE_LABELS[couponScope]}. Con el medio de pago que elegiste no descuenta.
                      </p>
                    ) : (
                      <p className="text-xs text-gray-600">
                        {checkout.appliedDiscount.headline}
                        {checkout.appliedDiscount.partial ? ' en los productos que participan' : ''}
                        {couponScope ? ` · pagando con ${PAYMENT_SCOPE_LABELS[couponScope]}` : ''}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder="¿Tenés un cupón?"
                        aria-label="Cupón de descuento"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        enterKeyHint="done"
                        className="field !min-h-[44px] !w-auto min-w-0 flex-1 !py-2"
                      />
                      <button
                        onClick={handleApplyCoupon}
                        disabled={couponValidating || !couponInput.trim()}
                        className="btn-apple-ghost min-h-[44px] shrink-0 !px-5 !text-[15px] disabled:opacity-40"
                      >
                        {couponValidating ? '...' : 'Aplicar'}
                      </button>
                    </div>
                    {couponError && <p role="alert" className="field-error">{couponError}</p>}
                  </div>
                )}
              </div>

              <dl className="space-y-2 border-t border-[#d6d6d6] pt-4 text-[15px] tracking-[-0.016em] tabular-nums">
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-600">Subtotal</dt>
                  <dd className="text-gray-900">${subtotalUSD.toFixed(2)} USD</dd>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between gap-4">
                    <dt className="min-w-0 truncate text-gray-600">Cupón {checkout.appliedDiscount?.code}</dt>
                    <dd className="shrink-0 text-gray-900">-${discountAmount.toFixed(2)} USD</dd>
                  </div>
                )}
                {showSurcharge && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-gray-600">Recargo {installmentsCount} cuotas ({surchargePct})</dt>
                    <dd className="text-gray-900">+${(totalUSD - discountedSubtotalUSD).toFixed(2)} USD</dd>
                  </div>
                )}
                {showPromo && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-gray-600">3 cuotas sin interés</dt>
                    <dd className="font-semibold text-gray-900">Sin recargo</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-600">Envío</dt>
                  <dd className="font-semibold text-gray-900">Gratis</dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-[#d6d6d6] pt-3.5">
                  <dt className="text-[19px] font-semibold tracking-[-0.02em] text-gray-900">Total</dt>
                  {/* El total rueda al aplicar un cupón o cambiar las cuotas */}
                  <dd className="text-right">
                    <span className="block text-[19px] font-semibold leading-tight tracking-[-0.02em] text-gray-900">
                      <Pesos value={totalARS} />
                    </span>
                    <span className="mt-0.5 block text-[14px] text-gray-600">
                      <Usd value={totalUSD} /> USD
                    </span>
                    {inInstallments && (
                      <span className="mt-1 block text-[14px] font-semibold text-gray-900">
                        {installmentsCount} × {formatARS(totalARS / installmentsCount)}
                        {showPromo && ' sin interés'}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Ayuda a mano: en el checkout no está el botón flotante de WhatsApp. En celular ya salió arriba del resumen */}
            <div className="hidden lg:block">
              <CheckoutHelp />
            </div>

            <div className="px-1">
              <ul className="space-y-2 text-[14px] tracking-[-0.016em] text-gray-700">
                <li className="flex items-center gap-2.5">
                  <ShieldCheck className="h-[18px] w-[18px] shrink-0 text-gray-900" strokeWidth={1.7} aria-hidden /> 100% original, con comprobante de compra
                </li>
                <li className="flex items-center gap-2.5">
                  <Lock className="h-[18px] w-[18px] shrink-0 text-gray-900" strokeWidth={1.7} aria-hidden /> Los pagos con tarjeta los procesa Payway
                </li>
              </ul>
              <p className="mt-3 text-[12px] leading-relaxed text-gray-600">
                Las ventas son finales: los productos exclusivos no tienen cambio ni devolución. Al comprar aceptás los{' '}
                <Link href="/terminos" target="_blank" className="text-primary underline">
                  Términos y condiciones
                </Link>{' '}
                y la{' '}
                <Link href="/privacidad" target="_blank" className="text-primary underline">
                  Política de privacidad
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ─── Reusable Components ─── */

/** "¿Te trabaste?": salida a WhatsApp para quien duda justo antes de pagar */
function CheckoutHelp() {
  return (
    <a
      href={waLink('Hola! Estoy por comprar en la web y tengo una duda.')}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => trackEvent('whatsapp_click', 'contact', { source: 'checkout' })}
      className="flex min-h-[64px] items-center justify-between gap-3 rounded-[20px] bg-parchment px-4 py-3.5 transition-transform duration-150 active:scale-[0.98]"
    >
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-gray-900">¿Tenés una duda antes de pagar?</span>
        <span className="mt-0.5 block text-[14px] leading-[1.35] text-gray-600">Escribinos por WhatsApp y te ayudamos.</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-600" aria-hidden />
    </a>
  );
}

/** Cómo terminó la compra: qué pasó y qué sigue */
function Outcome({ icon, title, body, next }: { icon: React.ReactNode; title: string; body: React.ReactNode; next: React.ReactNode[] }) {
  const steps = next.filter(Boolean);
  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-white py-8">
      <div className="success-enter w-full max-w-md text-center">
        <span className="mx-auto flex h-[72px] w-[72px] items-center justify-center rounded-full bg-[#1d1d1f]">{icon}</span>
        <h1 className="mt-6 t-display text-gray-900">{title}</h1>
        <p className="mt-3 text-[17px] leading-[1.45] tracking-[-0.022em] text-gray-600">{body}</p>
        {steps.length > 0 && (
          <div className="mt-7 rounded-[20px] bg-parchment px-5 py-4 text-left">
            <h2 className="text-[15px] font-semibold tracking-[-0.016em] text-gray-900">Qué sigue</h2>
            <ul className="mt-2 space-y-2 text-[15px] leading-[1.4] tracking-[-0.016em] text-gray-700">
              {steps.map((s, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <Check className="mt-[3px] h-4 w-4 shrink-0 text-gray-900" aria-hidden />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <Link href="/productos" className="btn-apple mt-7 min-h-[52px] w-full">
          Seguir mirando
        </Link>
      </div>
    </div>
  );
}

/** Tilde que se dibuja al confirmar la compra */
function DrawnCheck() {
  return (
    <svg viewBox="0 0 24 24" className="h-10 w-10 text-white" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path className="check-draw" pathLength={1} d="M20 6 9 17l-5-5" />
    </svg>
  );
}

function InputField({
  label,
  value,
  onChange,
  error,
  type = 'text',
  placeholder,
  required = true,
  autoComplete,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  type?: string;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  inputMode?: 'text' | 'email' | 'tel' | 'numeric' | 'decimal' | 'search' | 'url' | 'none';
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        className="field"
      />
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

/** Una opción para elegir (entrega o medio de pago): ícono, título y qué implica */
function PaymentOption({
  selected,
  onClick,
  icon,
  title,
  description,
  highlight = false,
}: {
  selected: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  description: string;
  /** La descripción es un beneficio: va en tinta y con peso */
  highlight?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'flex min-h-[76px] w-full items-center gap-3.5 rounded-[18px] px-4 py-3 text-left transition-[transform,box-shadow] duration-150 active:scale-[0.985]',
        selected ? 'shadow-[inset_0_0_0_2px_#0071e3]' : 'shadow-[inset_0_0_0_1px_#c7c7cc]'
      )}
    >
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-full', selected ? 'bg-[#1d1d1f] text-white' : 'bg-parchment text-gray-900')}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold leading-tight tracking-[-0.022em] text-gray-900">{title}</span>
        <span className={cn('mt-1 block text-[14px] leading-tight tracking-[-0.016em] tabular-nums', highlight ? 'font-semibold text-gray-900' : 'text-gray-600')}>{description}</span>
      </span>
      <span aria-hidden className={cn('flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full', selected ? 'bg-[#0071e3] text-white' : 'shadow-[inset_0_0_0_1px_#86868b]')}>
        {selected && <Check className="h-3.5 w-3.5" strokeWidth={2.6} />}
      </span>
    </button>
  );
}

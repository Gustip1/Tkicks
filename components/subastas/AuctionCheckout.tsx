"use client";
import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Check, Upload } from 'lucide-react';
import { ProvinceSelect } from '@/components/checkout/CardPayment';
import { CopyRow } from '@/components/checkout/TransferInstructions';
import { waLink } from '@/lib/contact';
import { haptic } from '@/lib/haptics';
import { PROOF_ACCEPT, uploadProof } from '@/lib/images/prepareProof';
import { aliasLabel, type PaymentAccount } from '@/lib/paymentAccount';
import { cn, formatARS, sizeLabel } from '@/lib/utils';

export interface WonAuction {
  id: string;
  title: string;
  size: string;
  image: string | null;
  price: number;
}

const EMPTY = { firstName: '', lastName: '', email: '', phone: '', document: '', street: '', number: '', unit: '', city: '', province: '', postalCode: '', notes: '' };
type Key = keyof typeof EMPTY;

/** El ganador elige cómo recibirlo, deja sus datos y recién ahí ve a dónde transferir */
export function AuctionCheckout({ auction, email }: { auction: WonAuction; email: string }) {
  const [shipping, setShipping] = useState(true);
  const [form, setForm] = useState({ ...EMPTY, email });
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [order, setOrder] = useState<{ id: string; ref: string; account: PaymentAccount | null } | null>(null);
  const [proof, setProof] = useState<'idle' | 'uploading' | 'done'>('idle');

  const set = (key: Key, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    const found: typeof errors = {};
    if (!form.firstName.trim()) found.firstName = 'Poné tu nombre.';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) found.email = 'Revisá el email.';
    if (shipping && !form.street.trim()) found.street = 'Poné la calle.';
    if (shipping && !form.postalCode.trim()) found.postalCode = 'Poné el código postal.';
    setErrors(found);
    setFailure(null);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`pago-${first}`)?.focus();
      return;
    }
    setSending(true);
    try {
      const { firstName, lastName, email: mail, phone, document: dni, ...address } = form;
      const res = await fetch(`/api/auctions/${auction.id}/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fulfillment: shipping ? 'shipping' : 'pickup', contact: { firstName, lastName, email: mail, phone, document: dni }, address: shipping ? address : null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.orderId) return setFailure(data?.error || 'No pudimos guardar tus datos. Probá de nuevo.');
      haptic(20);
      setOrder({ id: data.orderId, ref: data.orderNumber || String(data.orderId).slice(0, 8), account: data.paymentAccount ?? null });
      window.scrollTo({ top: 0 });
    } catch {
      setFailure('Sin conexión. Probá de nuevo.');
    } finally {
      setSending(false);
    }
  };

  const upload = async (file: File) => {
    if (!order) return;
    setFailure(null);
    setProof('uploading');
    const result = await uploadProof(order.id, file);
    if (!result.ok) setFailure(`${result.error} También podés mandarlo por WhatsApp.`);
    setProof(result.ok ? 'done' : 'idle');
  };

  const field = (key: Key, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, className?: string) => (
    <div className={className}>
      <label htmlFor={`pago-${key}`} className="field-label">
        {label}
      </label>
      <input id={`pago-${key}`} value={form[key]} onChange={(e) => set(key, e.target.value)} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `pago-${key}-error` : undefined} className="field" {...props} />
      {errors[key] && <p id={`pago-${key}-error`} className="field-error">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="mx-auto max-w-[620px] pb-14 pt-3 md:pt-2">
      <h1 className="t-display text-gray-900">{proof === 'done' ? 'Recibimos tu comprobante' : order ? 'Ahora transferí' : 'Ganaste la subasta'}</h1>
      <p className="mt-2 text-[17px] leading-[1.4] text-gray-600">
        {proof === 'done' ? `Pedido ${order!.ref}. Apenas confirmemos el pago te escribimos para la entrega.` : order ? `Tu pedido es el ${order.ref}. Cuando transfieras, mandanos el comprobante.` : 'Decinos cómo lo recibís y te mostramos a dónde transferir.'}
      </p>

      <div className="mt-6 flex items-center gap-4 rounded-[22px] bg-black p-4 text-[#f5f5f7]">
        <span className="relative h-[76px] w-[76px] shrink-0 overflow-hidden rounded-[16px] bg-[#f5f5f7]">{auction.image && <Image src={auction.image} alt="" fill sizes="76px" className="object-contain mix-blend-multiply" />}</span>
        <div className="min-w-0">
          <p className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.016em]">{auction.title}</p>
          <p className="text-[14px] text-[#a1a1a6]">{sizeLabel(auction.size)}</p>
          <p className="mt-1 text-[26px] font-semibold leading-none tracking-[-0.035em] tabular-nums text-white">{formatARS(auction.price)}</p>
        </div>
      </div>

      {!order && (
        <form onSubmit={submit} noValidate className="mt-9 space-y-9">
          <fieldset>
            <legend className="t-tagline text-gray-900">¿Cómo lo recibís?</legend>
            <div role="radiogroup" aria-label="Entrega" className="mt-3 grid grid-cols-2 gap-2.5">
              {([[true, 'Envío', 'Gratis a todo el país'], [false, 'Retiro', 'En el showroom']] as const).map(([value, name, detail]) => (
                <button key={name} type="button" role="radio" aria-checked={shipping === value} onClick={() => setShipping(value)} className={cn('rounded-[18px] p-4 text-left transition-[box-shadow,transform] duration-150 active:scale-[0.98]', shipping === value ? 'shadow-[inset_0_0_0_2px_#1d1d1f]' : 'shadow-[inset_0_0_0_1px_#c7c7cc]')}>
                  <span className="block text-[17px] font-semibold tracking-[-0.022em] text-gray-900">{name}</span>
                  <span className="block text-[14px] leading-snug text-gray-600">{detail}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="grid grid-cols-2 gap-x-3 gap-y-4">
            <legend className="mb-3 t-tagline text-gray-900">Tus datos</legend>
            {field('firstName', 'Nombre', { autoComplete: 'given-name' })}
            {field('lastName', 'Apellido', { autoComplete: 'family-name' })}
            {field('email', 'Email', { type: 'email', inputMode: 'email', autoComplete: 'email' }, 'col-span-2')}
            {field('phone', 'WhatsApp', { type: 'tel', inputMode: 'tel', autoComplete: 'tel' })}
            {field('document', 'DNI', { inputMode: 'numeric' })}
          </fieldset>

          {shipping && (
            <fieldset className="step-enter grid grid-cols-2 gap-x-3 gap-y-4">
              <legend className="mb-3 t-tagline text-gray-900">¿A dónde lo mandamos?</legend>
              {field('street', 'Calle', { autoComplete: 'address-line1' }, 'col-span-2')}
              {field('number', 'Número', { inputMode: 'numeric' })}
              {field('unit', 'Piso o depto', {})}
              {field('city', 'Ciudad', { autoComplete: 'address-level2' })}
              {field('postalCode', 'Código postal', { autoComplete: 'postal-code' })}
              <div className="col-span-2">
                <ProvinceSelect label="Provincia" value={form.province} onChange={(v) => set('province', v)} />
              </div>
              {field('notes', 'Aclaraciones (opcional)', {}, 'col-span-2')}
            </fieldset>
          )}

          <div>
            {failure && (
              <p role="alert" className="mb-3 text-[15px] font-semibold text-[#d70015]">
                {failure}
              </p>
            )}
            <button type="submit" disabled={sending} className="btn-apple min-h-[52px] w-full disabled:opacity-60">
              {sending ? 'Guardando' : 'Ver a dónde transferir'}
            </button>
          </div>
        </form>
      )}

      {order && proof !== 'done' && (
        <>
          <div className="mt-6 divide-y divide-[#d6d6d6] border-y border-[#d6d6d6]">
            {order.account ? (
              <CopyRow label={aliasLabel(order.account.aliasArs)} value={order.account.aliasArs} />
            ) : (
              <div className="py-3.5">
                <p className="text-[15px] text-gray-900">No pudimos cargar el alias. Tu pedido ya está guardado.</p>
                <a href={waLink(`Hola! Necesito el alias para pagar el pedido ${order.ref}.`)} target="_blank" rel="noopener noreferrer" className="link-apple mt-1 min-h-[44px] items-center text-[15px]">
                  Pedinos el alias por WhatsApp
                </a>
              </div>
            )}
            <CopyRow label="Monto en pesos" value={formatARS(auction.price)} copyValue={String(Math.round(auction.price))} />
            {order.account && (
              <div className="py-3.5">
                <p className="text-[13px] text-gray-600">Titular de la cuenta</p>
                <p className="text-[17px] font-semibold text-gray-900">{order.account.holder}</p>
              </div>
            )}
          </div>
          <div className="mt-6 space-y-2.5">
            <label className={cn('btn-apple w-full cursor-pointer', proof === 'uploading' && 'pointer-events-none opacity-60')}>
              <Upload className="h-4 w-4" aria-hidden />
              {proof === 'uploading' ? 'Subiendo' : 'Subir comprobante'}
              <input
                type="file"
                accept={PROOF_ACCEPT}
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = '';
                }}
              />
            </label>
            <a href={waLink(`Hola! Te mando el comprobante de la subasta, pedido ${order.ref}.`)} target="_blank" rel="noopener noreferrer" className="btn-apple-ghost w-full">
              Enviarlo por WhatsApp
            </a>
            {failure && (
              <p role="alert" className="text-[14px] text-[#d70015]">
                {failure}
              </p>
            )}
          </div>
        </>
      )}

      {proof === 'done' && (
        <p className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-[17px] text-gray-900">
          <span className="flex items-center gap-2 font-semibold">
            <Check className="h-5 w-5" aria-hidden /> Listo
          </span>
          <Link href="/productos" className="link-apple">
            Ver el catálogo
          </Link>
        </p>
      )}
    </div>
  );
}

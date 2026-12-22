"use client";
import { useEffect, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import { waLink } from '@/lib/contact';

type OrderStatus = 'draft' | 'paid' | 'fulfilled' | 'cancelled';

interface LookupResult {
  order_number: string | null;
  status: OrderStatus | null;
  carrier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  updated_at: string | null;
}

/** Las mismas palabras que usa el panel (/admin/pedidos), dichas para el cliente */
const STATUS_LABEL: Record<OrderStatus, string> = {
  draft: 'Pendiente de pago',
  paid: 'Pagado',
  fulfilled: 'Entregado',
  cancelled: 'Cancelado',
};

export default function TrackPage() {
  const supabase = createBrowserClient();
  const [orderNumber, setOrderNumber] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // «Seguir» en Mis pedidos ya trae el número y el email
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('order')) setOrderNumber(q.get('order')!);
    if (q.get('email')) setEmail(q.get('email')!);
  }, []);

  const lookup = async () => {
    setLoading(true);
    setError(null);
    setResult(null);
    const { data, error: err } = await supabase.rpc('public_order_lookup', {
      p_order_number: orderNumber.trim(),
      p_email: email.trim()
    });
    if (err) {
      setError('No pudimos consultar el estado. Probá de nuevo en un momento.');
    } else if (!data || (Array.isArray(data) && data.length === 0)) {
      setError('No encontramos un pedido con esos datos. Revisá el número y el email.');
    } else {
      const row = Array.isArray(data) ? (data[0] as any) : (data as any);
      setResult({
        order_number: row.order_number ?? null,
        status: row.status ?? null,
        carrier: row.carrier ?? null,
        tracking_number: row.tracking_number ?? null,
        tracking_url: row.tracking_url ?? null,
        updated_at: row.updated_at ?? null
      });
    }
    setLoading(false);
  };

  return (
    <div className="mx-auto max-w-lg py-6 md:py-10">
      <h1 className="t-display text-gray-900">Seguí tu pedido</h1>
      <p className="mt-2 text-[17px] leading-[1.4] tracking-[-0.022em] text-gray-600">
        Con el número que te mandamos al confirmar la compra y el email que usaste.
      </p>

      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (orderNumber.trim() && email.trim()) void lookup();
        }}
      >
        <label className="block">
          <span className="field-label">Número de orden</span>
          <input
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value)}
            placeholder="TK-202501-00001"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            className="field"
          />
        </label>
        <label className="block">
          <span className="field-label">Email</span>
          <input
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="field"
          />
        </label>
        <button type="submit" disabled={loading || !orderNumber.trim() || !email.trim()} className="btn-apple !mt-6 min-h-[52px] w-full disabled:opacity-50">
          {loading ? 'Buscando…' : 'Buscar pedido'}
        </button>
      </form>

      {error && (
        <div role="alert" className="mt-5 rounded-[16px] bg-red-50 px-4 py-3.5 text-[15px] leading-[1.4] text-red-700">
          {error}
        </div>
      )}

      {result && (
        <section className="step-enter mt-6 rounded-[20px] bg-parchment p-5" aria-label="Estado del pedido">
          <p className="text-[14px] tracking-[-0.016em] text-gray-600">Pedido {result.order_number}</p>
          <p className="mt-0.5 text-[28px] font-semibold leading-tight tracking-[-0.025em] text-gray-900">{result.status ? STATUS_LABEL[result.status] ?? result.status : 'Sin estado'}</p>
          <dl className="mt-3 divide-y divide-[#d6d6d6] text-[15px] tracking-[-0.016em]">
            {[
              { label: 'Correo', value: result.carrier },
              { label: 'Código de seguimiento', value: result.tracking_number },
              {
                label: 'Última novedad',
                value: result.updated_at ? new Date(result.updated_at).toLocaleString('es-AR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : null,
              },
            ]
              .filter((r) => r.value)
              .map(({ label, value }) => (
                <div key={label} className="flex items-baseline justify-between gap-4 py-2.5">
                  <dt className="text-gray-600">{label}</dt>
                  <dd className="break-all text-right font-semibold text-gray-900">{value}</dd>
                </div>
              ))}
          </dl>
          {result.tracking_url && (
            <a href={result.tracking_url} target="_blank" rel="noreferrer" className="btn-apple mt-4 w-full">
              Ver el envío
            </a>
          )}
        </section>
      )}

      <p className="mt-8 text-[15px] leading-[1.43] tracking-[-0.016em] text-gray-600">
        ¿No encontrás el número?{' '}
        <a href={waLink('Hola! Quiero saber cómo va mi pedido.')} target="_blank" rel="noopener noreferrer" className="text-primary underline">
          Escribinos por WhatsApp
        </a>{' '}
        y lo buscamos.
      </p>
    </div>
  );
}

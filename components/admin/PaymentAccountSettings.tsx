"use client";
import { useCallback, useEffect, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import {
  aliasLabel,
  parsePaymentAccount,
  PAYMENT_ACCOUNT_KEY,
  PaymentAccount,
  paymentAccountErrors,
  PaymentAccountErrors,
} from '@/lib/paymentAccount';
import { cn } from '@/lib/utils';

/**
 * La cuenta a la que transfieren los clientes (en /admin/ajustes). Antes de
 * guardar pide confirmar el cambio y después vuelve a leer lo guardado: un
 * error acá manda la plata a otra cuenta.
 */

const FIELDS: { key: keyof PaymentAccount; label: string; hint: string; mono?: boolean }[] = [
  { key: 'aliasArs', label: 'Alias en pesos', hint: 'A donde te transfieren los pesos. También podés poner el CBU o CVU.', mono: true },
  { key: 'holder', label: 'Titular de la cuenta', hint: 'Tal como le aparece al cliente en el banco.' },
  { key: 'aliasUsd', label: 'Alias en dólares (opcional)', hint: 'Si lo dejás vacío, no se le muestra al cliente.', mono: true },
  { key: 'cryptoWallet', label: 'Billetera USDT, red Ethereum (opcional)', hint: 'Si la dejás vacía, no se le muestra al cliente.', mono: true },
];

const clean = (a: PaymentAccount): PaymentAccount => ({
  aliasArs: a.aliasArs.trim(),
  holder: a.holder.trim().replace(/\s+/g, ' '),
  aliasUsd: a.aliasUsd.trim(),
  cryptoWallet: a.cryptoWallet.trim(),
});

export function PaymentAccountSettings() {
  const [saved, setSaved] = useState<PaymentAccount | null>(null);
  const [form, setForm] = useState<PaymentAccount | null>(null);
  const [errors, setErrors] = useState<PaymentAccountErrors>({});
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoadError(false);
    const { data, error } = await createBrowserClient().from('settings').select('value').eq('key', PAYMENT_ACCOUNT_KEY).maybeSingle();
    if (error) {
      setLoadError(true);
      return;
    }
    const account = parsePaymentAccount(data?.value);
    setSaved(account);
    setForm(account);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const changed = !!form && !!saved && JSON.stringify(clean(form)) !== JSON.stringify(saved);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !saved) return;
    setMessage(null);
    const next = clean(form);
    const found = paymentAccountErrors(next);
    setErrors(found);
    const firstBad = FIELDS.find((f) => found[f.key]);
    if (firstBad) {
      document.getElementById(`cuenta-${firstBad.key}`)?.focus();
      return;
    }

    const changes = FIELDS.filter((f) => next[f.key] !== saved[f.key]).map((f) => `${f.label}:\n${saved[f.key] || '(vacío)'} → ${next[f.key] || '(vacío)'}`);
    if (!window.confirm(`Revisá que esté bien escrito. Los clientes van a transferir acá:\n\n${changes.join('\n\n')}`)) return;

    setSaving(true);
    const { data, error } = await createBrowserClient()
      .from('settings')
      .upsert({ key: PAYMENT_ACCOUNT_KEY, value: next }, { onConflict: 'key' })
      .select('value')
      .single();
    setSaving(false);

    if (error || !data) {
      setMessage({ ok: false, text: `No se guardó: ${error?.message ?? 'la base no confirmó el cambio'}. Los clientes siguen viendo ${saved.aliasArs}.` });
      return;
    }
    const stored = parsePaymentAccount(data.value);
    setSaved(stored);
    setForm(stored);
    setMessage({ ok: true, text: `Guardado. Desde ahora los pedidos nuevos muestran ${aliasLabel(stored.aliasArs)} ${stored.aliasArs}, a nombre de ${stored.holder}.` });
  };

  return (
    <div className="bg-white shadow-sm rounded-lg p-6">
      <h2 className="text-lg font-semibold text-gray-900">Cuenta para transferencias</h2>
      <p className="mt-1 mb-4 text-sm text-gray-500 max-w-lg">
        Es lo que ve el cliente cuando confirma un pedido por transferencia o paga una subasta. El cambio vale al instante para los pedidos nuevos.
      </p>

      {loadError ? (
        <div className="text-sm text-red-600" role="alert">
          No se pudo leer la cuenta actual.{' '}
          <button type="button" onClick={() => void load()} className="min-h-[44px] font-medium underline">
            Probar de nuevo
          </button>
        </div>
      ) : !form ? (
        <div className="max-w-lg space-y-3" aria-hidden>
          {FIELDS.map((f) => (
            <div key={f.key} className="h-16 animate-pulse rounded-md bg-gray-100" />
          ))}
        </div>
      ) : (
        <form onSubmit={save} noValidate className="max-w-lg space-y-4">
          {FIELDS.map((f) => {
            const error = errors[f.key];
            return (
              <div key={f.key}>
                <label htmlFor={`cuenta-${f.key}`} className="block text-sm font-medium text-gray-700">
                  {f.label}
                </label>
                <input
                  id={`cuenta-${f.key}`}
                  value={form[f.key]}
                  onChange={(e) => {
                    setForm({ ...form, [f.key]: e.target.value });
                    setErrors({ ...errors, [f.key]: undefined });
                    setMessage(null);
                  }}
                  autoComplete="off"
                  autoCapitalize={f.mono ? 'none' : 'words'}
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={80}
                  aria-invalid={Boolean(error)}
                  aria-describedby={`cuenta-${f.key}-hint`}
                  className={cn(
                    'mt-1 min-h-[44px] w-full rounded-md border px-3 py-2 text-sm focus:outline-none',
                    f.mono && 'font-mono',
                    error ? 'border-red-500' : 'border-gray-300 focus:border-blue-500'
                  )}
                />
                <p id={`cuenta-${f.key}-hint`} className={cn('mt-1 text-xs', error ? 'text-red-600' : 'text-gray-500')}>
                  {error || f.hint}
                </p>
              </div>
            );
          })}
          <button type="submit" disabled={saving || !changed} className="min-h-[44px] rounded bg-black px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
            {saving ? 'Guardando...' : 'Guardar cuenta'}
          </button>
          {message && (
            <p role="status" className={cn('break-words text-sm', message.ok ? 'text-green-700' : 'text-red-600')}>
              {message.text}
            </p>
          )}
        </form>
      )}
    </div>
  );
}

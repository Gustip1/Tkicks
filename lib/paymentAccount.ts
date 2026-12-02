import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * La cuenta a la que transfieren los clientes: alias, titular, alias en
 * dólares y billetera. Se cambia en /admin/ajustes (settings.payment_account)
 * y la usan el checkout, el alta de pedidos y el pago de subastas. Antes
 * estaba escrita a mano en cuatro archivos.
 */

export const PAYMENT_ACCOUNT_KEY = 'payment_account';

export interface PaymentAccount {
  /** Alias (o CBU/CVU) en pesos */
  aliasArs: string;
  holder: string;
  /** Vacío: no se le muestra al cliente */
  aliasUsd: string;
  /** USDT en la red Ethereum. Vacío: no se le muestra al cliente */
  cryptoWallet: string;
}

/** Lo que había antes de poder cambiarla: vale solo mientras no se guarde otra en Ajustes */
export const DEFAULT_PAYMENT_ACCOUNT: PaymentAccount = {
  aliasArs: 'tkicks.sj',
  holder: 'Gustavo Facundo Piñones Tello',
  aliasUsd: 'gusti.dolares',
  cryptoWallet: '0x9f5e152b579263fbb2b88f976fa4bb4bbac21e20',
};

const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v.trim() : fallback);

export function parsePaymentAccount(value: unknown): PaymentAccount {
  const v = (value && typeof value === 'object' ? value : {}) as Partial<PaymentAccount>;
  const d = DEFAULT_PAYMENT_ACCOUNT;
  return {
    // El alias y el titular no pueden quedar vacíos; los otros dos sí (se ocultan)
    aliasArs: text(v.aliasArs, '') || d.aliasArs,
    holder: text(v.holder, '') || d.holder,
    aliasUsd: text(v.aliasUsd, d.aliasUsd),
    cryptoWallet: text(v.cryptoWallet, d.cryptoWallet),
  };
}

const isCbu = (v: string) => /^\d{22}$/.test(v);

/** Un alias bancario argentino (6 a 20 letras, números, puntos o guiones) o un CBU/CVU de 22 números */
export const validAlias = (v: string) => isCbu(v) || /^[a-z0-9.-]{6,20}$/i.test(v);

export const aliasLabel = (v: string) => (isCbu(v) ? 'CBU / CVU' : 'Alias');

export type PaymentAccountErrors = Partial<Record<keyof PaymentAccount, string>>;

export function paymentAccountErrors(a: PaymentAccount): PaymentAccountErrors {
  const errors: PaymentAccountErrors = {};
  const format = 'Un alias lleva de 6 a 20 letras, números, puntos o guiones, sin espacios. Un CBU o CVU, 22 números.';
  if (!a.aliasArs) errors.aliasArs = 'Poné el alias: es a donde te transfieren.';
  else if (!validAlias(a.aliasArs)) errors.aliasArs = format;
  if (!a.holder) errors.holder = 'Poné el titular: el cliente lo compara con lo que le muestra el banco.';
  if (a.aliasUsd && !validAlias(a.aliasUsd)) errors.aliasUsd = format;
  if (a.cryptoWallet && !/^0x[0-9a-f]{40}$/i.test(a.cryptoWallet)) {
    errors.cryptoWallet = 'Una billetera de Ethereum empieza con 0x y sigue con 40 letras y números.';
  }
  return errors;
}

/**
 * Lee la cuenta actual (en el servidor, al crear el pedido). Si la base no
 * responde devuelve null: nunca se muestra la de respaldo, que puede ser una
 * cuenta que el dueño ya dejó de usar. Quien llama ofrece pedirla por WhatsApp.
 */
export async function loadPaymentAccount(supabase: SupabaseClient): Promise<PaymentAccount | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await supabase.from('settings').select('value').eq('key', PAYMENT_ACCOUNT_KEY).maybeSingle();
    if (!error) return parsePaymentAccount(data?.value);
    console.error('[PAYMENT-ACCOUNT] No se pudo leer la cuenta:', error.message);
  }
  return null;
}

import type { PurchaseStatus, RaffleStatus } from '@/lib/raffles/shared';

/** Las filas tal como las devuelve el servidor del panel (app/api/admin/raffles) */
export interface AdminRaffleRow {
  id: string;
  slug: string;
  title: string;
  status: RaffleStatus;
  price_ars: number;
  total_numbers: number;
  first_number: number;
  draws_at: string | null;
  permit: string | null;
  winner_number: number | null;
  raffle_prizes: { title: string; image: string | null; position: number }[];
  sold: number;
  collected: number;
  review: number;
}

export interface AdminPrize {
  id: string;
  product_id: string | null;
  title: string;
  product_slug: string | null;
  image: string | null;
  sizes: string[];
  position: number;
}

export interface AdminRaffle extends Omit<AdminRaffleRow, 'raffle_prizes' | 'sold' | 'collected' | 'review'> {
  description: string | null;
  draw_info: string | null;
  rules: string | null;
  winner_purchase_id: string | null;
  drawn_at: string | null;
  draw_method: 'web' | 'manual' | null;
  raffle_prizes: AdminPrize[];
}

export interface AdminPurchase {
  id: string;
  prize_id: string | null;
  prize_title: string;
  size: string | null;
  numbers: number[];
  name: string;
  phone: string;
  email: string | null;
  amount_ars: number;
  status: PurchaseStatus;
  proof_url: string | null;
  numbers_lost: boolean;
  channel: 'web' | 'manual';
  expires_at: string | null;
  created_at: string;
}

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

/** Una llamada al servidor del panel, con el motivo si falla */
export async function call<T = unknown>(url: string, method: 'GET' | 'POST' | 'PATCH' | 'DELETE' = 'GET', body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, { method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: data as T };
    return { ok: false, error: data?.error || 'No se pudo hacer. Probá de nuevo.', code: data?.code };
  } catch {
    return { ok: false, error: 'Sin conexión. Probá de nuevo.' };
  }
}

export const inputClass =
  'h-12 w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 text-[16px] text-gray-900 placeholder-gray-500 focus:border-gray-900 focus:outline-none aria-[invalid=true]:border-red-500 disabled:bg-gray-100 disabled:text-gray-600';

export const secondaryButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full border border-gray-300 bg-white px-5 text-[15px] font-medium text-gray-900 transition-[transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-40';
export const primaryButton =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full bg-gray-900 px-5 text-[15px] font-medium text-white transition-[transform,opacity] duration-150 active:scale-[0.97] disabled:opacity-40';

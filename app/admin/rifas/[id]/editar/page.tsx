"use client";
import { useEffect, useState } from 'react';
import { RaffleEditor } from '@/components/admin/raffles/RaffleEditor';
import { call, type AdminPurchase, type AdminRaffle } from '@/components/admin/raffles/api';
import { isExpired } from '@/lib/raffles/shared';

export default function EditarRifaPage({ params }: { params: { id: string } }) {
  const [data, setData] = useState<{ raffle: AdminRaffle; purchases: AdminPurchase[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void call<{ raffle: AdminRaffle; purchases: AdminPurchase[] }>(`/api/admin/raffles/${params.id}`).then((r) => (r.ok ? setData(r.data) : setError(r.error)));
  }, [params.id]);
  if (error) return <p role="alert" className="text-[15px] text-red-600">{error}</p>;
  if (!data) return <div className="h-64 animate-pulse rounded-2xl bg-gray-100" aria-busy="true" aria-label="Cargando la rifa" />;
  const locked = data.purchases.some((p) => p.status === 'paid' || p.status === 'review' || (p.status === 'pending' && !isExpired({ status: p.status, expiresAt: p.expires_at })));
  return <RaffleEditor raffle={data.raffle} locked={locked} />;
}

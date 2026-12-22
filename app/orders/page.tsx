"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';

interface Order {
  id: string;
  order_number: string | null;
  status: 'draft' | 'paid' | 'fulfilled' | 'cancelled';
  fulfillment: 'pickup' | 'shipping';
  email: string | null;
  subtotal: number;
  shipping_cost: number;
  total: number;
  created_at: string;
  updated_at: string;
}

const statusLabels = {
  draft: 'Pendiente de pago',
  paid: 'Pagado',
  fulfilled: 'Entregado',
  cancelled: 'Cancelado'
};

const fulfillmentLabels = {
  pickup: 'Retiro en el showroom',
  shipping: 'Envío a domicilio'
};

export default function OrdersPage() {
  const router = useRouter();
  const supabase = createBrowserClient();
  const [user, setUser] = useState<any>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) { router.push('/login'); return; }
      setUser(authUser);

      const { data: ordersData } = await supabase
        .from('orders')
        .select('*')
        .or(`user_id.eq.${authUser.id},email.eq.${authUser.email}`)
        .order('created_at', { ascending: false });

      setOrders(ordersData || []);
      setLoading(false);
    })();
  }, [router, supabase]);

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl py-6 md:py-10" aria-busy="true" aria-label="Cargando tus pedidos">
        <h1 className="t-display text-gray-900">Mis pedidos</h1>
        <div className="mt-6 space-y-2.5">
          <div className="skeleton h-[112px] rounded-[20px]" />
          <div className="skeleton h-[112px] rounded-[20px]" />
        </div>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="mx-auto max-w-2xl py-6 md:py-10">
      <Link href="/account" className="-ml-1 inline-flex min-h-[44px] items-center gap-0.5 text-[15px] tracking-[-0.016em] text-primary active:opacity-60">
        <ChevronLeft className="h-4 w-4" aria-hidden /> Mi cuenta
      </Link>
      <h1 className="t-display text-gray-900">Mis pedidos</h1>

      {orders.length === 0 ? (
        <div className="mt-6 rounded-[22px] bg-parchment px-6 py-10 text-center">
          <p className="t-tagline text-gray-900">Todavía no tenés pedidos</p>
          <Link href="/productos" className="btn-apple mt-5">
            Ver catálogo
          </Link>
        </div>
      ) : (
        <ul className="mt-6 space-y-2.5">
          {orders.map((order) => (
            <li key={order.id} className="rounded-[20px] bg-parchment p-5 text-[15px] tracking-[-0.016em]">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="t-strong text-gray-900">{order.order_number || `Pedido ${order.id.slice(0, 8)}`}</h2>
                <span className={order.status === 'cancelled' ? 'font-semibold text-red-600' : 'font-semibold text-gray-900'}>{statusLabels[order.status]}</span>
              </div>
              <p className="mt-1.5 text-gray-600">
                {new Date(order.created_at).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', year: 'numeric' })}, {fulfillmentLabels[order.fulfillment].toLowerCase()}
              </p>
              <div className="mt-2.5 flex items-center justify-between gap-4">
                <p className="font-semibold text-gray-900 tabular-nums">${order.total.toFixed(2)} USD</p>
                {order.order_number && (
                  <Link href={`/track?order=${encodeURIComponent(order.order_number)}&email=${encodeURIComponent(order.email ?? '')}`} className="link-apple min-h-[44px] items-center">
                    Seguir
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';

interface Profile {
  id: string;
  role: string;
  display_name: string | null;
  created_at: string;
}

export default function AccountPage() {
  const router = useRouter();
  const supabase = createBrowserClient();
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) { router.push('/login'); return; }
      setUser(authUser);

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .single();

      setProfile(profileData);
      setLoading(false);
    })();
  }, [router, supabase]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-2xl py-6 md:py-10" aria-busy="true" aria-label="Cargando tu cuenta">
        <h1 className="t-display text-gray-900">Mi cuenta</h1>
        <div className="skeleton mt-6 h-[180px] rounded-[20px]" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="mx-auto max-w-2xl py-6 md:py-10">
      <h1 className="t-display text-gray-900">Mi cuenta</h1>

      <dl className="mt-6 divide-y divide-[#d6d6d6] rounded-[20px] bg-parchment px-5 text-[15px] tracking-[-0.016em]">
        {[
          { label: 'Nombre', value: profile?.display_name || 'Sin cargar' },
          { label: 'Email', value: user.email },
          { label: 'Cliente desde', value: new Date(profile?.created_at || user.created_at).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }) },
        ].map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-3.5">
            <dt className="text-gray-600">{label}</dt>
            <dd className="min-w-0 break-all text-right font-semibold text-gray-900">{value}</dd>
          </div>
        ))}
      </dl>

      <ul className="mt-6 divide-y divide-[#d6d6d6] border-y border-[#d6d6d6]">
        {[
          { href: '/orders', label: 'Mis pedidos' },
          { href: '/track', label: 'Seguir un pedido' },
          { href: '/favoritos', label: 'Mis favoritos' },
        ].map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="flex min-h-[56px] items-center justify-between t-body text-gray-900 active:opacity-60">
              {l.label}
              <ChevronRight className="h-4 w-4 text-gray-600" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <button type="button" onClick={handleLogout} className="mt-4 min-h-[44px] t-body text-primary active:opacity-60">
        Cerrar sesión
      </button>
    </div>
  );
}

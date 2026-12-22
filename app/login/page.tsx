"use client";
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';

export default function AdminLoginPage() {
  const router = useRouter();
  const supabase = createBrowserClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error, data } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setError(/invalid login/i.test(error.message) ? 'El email o la contraseña no coinciden.' : 'No pudimos ingresar. Probá de nuevo en un momento.');
      setLoading(false);
      return;
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', data.user.id)
      .single();

    if (profile?.role === 'admin') {
      router.push('/admin');
    } else {
      setError('Esta cuenta no tiene permisos de administrador.');
      await supabase.auth.signOut();
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6 md:py-10">
      <h1 className="t-display text-gray-900">Ingresar</h1>
      <p className="mt-2 text-[17px] leading-[1.4] tracking-[-0.022em] text-gray-600">Esta entrada es para el equipo de Tkicks.</p>

      <form onSubmit={handleLogin} className="mt-6 space-y-4">
        <label className="block">
          <span className="field-label">Email</span>
          <input type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
        </label>
        <label className="block">
          <span className="field-label">Contraseña</span>
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
        </label>

        {error && (
          <p role="alert" className="rounded-[16px] bg-red-50 px-4 py-3.5 text-[15px] leading-[1.4] text-red-700">
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className="btn-apple !mt-6 min-h-[52px] w-full disabled:opacity-50">
          {loading ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>

      {/* «Ingresar» está en el menú de todos: quien compró no necesita cuenta */}
      <div className="mt-8 rounded-[20px] bg-parchment p-5">
        <h2 className="text-[17px] font-semibold tracking-[-0.022em] text-gray-900">¿Compraste en la web?</h2>
        <p className="mt-1 text-[15px] leading-[1.43] tracking-[-0.016em] text-gray-600">
          No necesitás una cuenta: seguí tu pedido con el número de orden y tu email.
        </p>
        <Link href="/track" className="link-apple mt-2 min-h-[44px] items-center t-body">
          Seguí tu pedido
        </Link>
      </div>
    </div>
  );
}

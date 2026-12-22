"use client";
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';

export default function RegisterPage() {
  const router = useRouter();
  const supabase = createBrowserClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { display_name: displayName } }
    });

    if (authError) {
      setError(friendlyError(authError.message));
      setLoading(false);
      return;
    }

    if (data.user) {
      const { error: profileError } = await supabase
        .from('profiles')
        .insert({ id: data.user.id, role: 'user', display_name: displayName });

      if (profileError) {
        setError(friendlyError(''));
        setLoading(false);
        return;
      }

      router.push('/account');
    }

    setLoading(false);
  };

  return (
    <div className="mx-auto max-w-md py-6 md:py-10">
      <h1 className="t-display text-gray-900">Crear cuenta</h1>
      <p className="mt-2 text-[17px] leading-[1.4] tracking-[-0.022em] text-gray-600">Para seguir tus pedidos desde un solo lugar.</p>

      <form onSubmit={handleRegister} className="mt-6 space-y-4">
        <label className="block">
          <span className="field-label">Nombre</span>
          <input type="text" required autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="field" />
        </label>
        <label className="block">
          <span className="field-label">Email</span>
          <input type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
        </label>
        <label className="block">
          <span className="field-label">Contraseña, 6 caracteres como mínimo</span>
          <input type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" />
        </label>

        {error && (
          <p role="alert" className="rounded-[16px] bg-red-50 px-4 py-3.5 text-[15px] leading-[1.4] text-red-700">
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className="btn-apple !mt-6 min-h-[52px] w-full disabled:opacity-50">
          {loading ? 'Creando la cuenta…' : 'Crear cuenta'}
        </button>
      </form>

      <button
        type="button"
        onClick={async () => {
          setError(null);
          const origin = typeof window !== 'undefined' ? window.location.origin : '';
          const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${origin}/account` } });
          if (error) setError(friendlyError(error.message));
        }}
        className="btn-apple-ghost mt-3 min-h-[52px] w-full"
      >
        Continuar con Google
      </button>

      <p className="mt-6 text-center text-[15px] tracking-[-0.016em] text-gray-600">
        ¿Ya tenés cuenta?{' '}
        <Link href="/login" className="text-primary">
          Ingresar
        </Link>
      </p>
    </div>
  );
}

/** Los mensajes de Supabase vienen en inglés */
function friendlyError(message: string): string {
  if (/already registered|already exists/i.test(message)) return 'Ya hay una cuenta con ese email.';
  if (/password/i.test(message)) return 'La contraseña tiene que tener 6 caracteres como mínimo.';
  if (/email/i.test(message)) return 'Revisá el email.';
  return 'No pudimos crear la cuenta. Probá de nuevo en un momento.';
}

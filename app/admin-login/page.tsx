"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [blockedUntil, setBlockedUntil] = useState<number | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const response = await fetch('/api/admin-login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        if (response.status === 429) {
          // Rate limited
          setBlockedUntil(data.blockedUntil || 120);
          setError(data.message || 'Demasiados intentos. Intenta más tarde.');
        } else {
          setError(data.error || 'Error al iniciar sesión');
        }
        setLoading(false);
        return;
      }

      // Login exitoso
      router.replace('/admin');
      router.refresh();
    } catch (err) {
      setError('Error de conexión. Intenta nuevamente.');
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-6 md:py-10">
      <h1 className="t-display text-gray-900">Panel de administración</h1>

      {blockedUntil && (
        <div role="alert" className="mt-5 rounded-[16px] bg-red-50 px-4 py-3.5 text-[15px] leading-[1.4] text-red-700">
          <p className="font-semibold">Entrada bloqueada por unos minutos</p>
          <p className="mt-0.5">Hubo demasiados intentos. Probá de nuevo en {blockedUntil} segundos.</p>
        </div>
      )}

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <label className="block">
          <span className="field-label">Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={!!blockedUntil}
            className="field disabled:opacity-50"
          />
        </label>
        <label className="block">
          <span className="field-label">Contraseña</span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={!!blockedUntil}
            className="field disabled:opacity-50"
          />
        </label>
        {error && !blockedUntil && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        <button type="submit" disabled={loading || !!blockedUntil} className="btn-apple !mt-6 min-h-[52px] w-full disabled:opacity-50">
          {loading ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>

      <p className="mt-5 text-[13px] leading-[1.4] text-gray-600">Después de 3 intentos fallidos la entrada se bloquea durante 2 minutos.</p>
    </div>
  );
}

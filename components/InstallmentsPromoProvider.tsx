"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import { InstallmentsPromoContent, DEFAULT_INSTALLMENTS_PROMO_CONTENT, parseInstallmentsPromo } from '@/lib/homeContent';

interface InstallmentsPromoState extends InstallmentsPromoContent {
  /**
   * El navegador ya confirmó el valor. Lo que llega en el HTML puede tener unos
   * minutos (las páginas se guardan en caché): alcanza para los textos, pero el
   * popup espera la confirmación para no salir si el dueño lo acaba de apagar.
   */
  confirmed: boolean;
}

const InstallmentsPromoContext = createContext<InstallmentsPromoState>({ ...DEFAULT_INSTALLMENTS_PROMO_CONTENT, confirmed: false });

/** active: true cuando el admin activó "3 cuotas sin interés sin recargo" desde /admin/ajustes. */
export function useInstallmentsPromo() {
  return useContext(InstallmentsPromoContext);
}

// Este valor se lee una vez al montar el layout raíz, que en Next.js App
// Router NO se remonta al navegar entre páginas — sin un refresco periódico,
// alguien que ya tenía el sitio abierto cuando el admin activó/desactivó la
// promo se queda con el valor viejo hasta que recarga a mano.
const REFRESH_INTERVAL_MS = 60_000;

export function InstallmentsPromoProvider({
  children,
  initial = DEFAULT_INSTALLMENTS_PROMO_CONTENT,
}: {
  children: ReactNode;
  /** Lo que leyó el servidor (lib/installmentsPromo.ts): la primera pantalla ya sale bien */
  initial?: InstallmentsPromoContent;
}) {
  const [promo, setPromo] = useState<InstallmentsPromoContent>(initial);
  const [confirmed, setConfirmed] = useState(false);

  const fetchPromo = useCallback(async () => {
    const supabase = createBrowserClient();
    const { data, error } = await supabase
      .from('settings')
      .select('value')
      .eq('key', 'installments_promo')
      .maybeSingle();
    if (error) return;
    if (data?.value) {
      const next = parseInstallmentsPromo(data.value);
      // El mismo objeto si nada cambió: se consulta cada minuto y redibujaría toda la grilla
      setPromo((prev) => (prev.active === next.active && prev.popup === next.popup ? prev : next));
    }
    setConfirmed(true);
  }, []);

  useEffect(() => {
    fetchPromo();

    const interval = setInterval(fetchPromo, REFRESH_INTERVAL_MS);

    // Al volver a la pestaña (usuario que la dejó abierta y vuelve) se
    // refresca al toque, sin esperar el intervalo.
    const onVisibility = () => {
      if (document.visibilityState === 'visible') fetchPromo();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchPromo]);

  const value = useMemo(() => ({ ...promo, confirmed }), [promo, confirmed]);

  return (
    <InstallmentsPromoContext.Provider value={value}>
      {children}
    </InstallmentsPromoContext.Provider>
  );
}

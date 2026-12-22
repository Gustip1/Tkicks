"use client";
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';

interface DolarRateContextType {
  rate: number;
  isLoading: boolean;
  lastUpdate: string | null;
  /** false hasta tener una cotización real (del servidor o de la primera consulta): mientras tanto rate vale 1000 */
  ready: boolean;
}

const DolarRateContext = createContext<DolarRateContextType>({
  rate: 1000,
  isLoading: false,
  lastUpdate: null,
  ready: false
});

export function useDolarRate() {
  return useContext(DolarRateContext);
}

/**
 * Un monto en pesos. No se muestra hasta tener la cotización: con el valor inicial
 * un producto de USD 145 decía "$ 145.000" durante varios segundos en vez de "$ 226.200".
 * Ocupa su lugar igual, así los precios no saltan cuando aparece.
 */
export function Ars({ children }: { children: ReactNode }) {
  const { ready } = useDolarRate();
  return <span className={ready ? undefined : 'invisible'}>{children}</span>;
}

export function DolarRateProvider({ initial = null, children }: { /** La que leyó el servidor (lib/pageDollarRate.ts) */ initial?: number | null; children: ReactNode }) {
  const [rate, setRate] = useState<number>(initial ?? 1000);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const [ready, setReady] = useState(initial !== null);

  useEffect(() => {
    const fetchRate = async () => {
      setIsLoading(true);
      try {
        const res = await fetch('/api/dollar-rate', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        // El valor de emergencia no pisa una cotización real que ya se esté mostrando
        if (typeof data?.rate === 'number' && data.rate > 0 && !(data.source === 'default' && initial !== null)) {
          setRate(data.rate);
          setLastUpdate(new Date().toLocaleTimeString('es-AR'));
        }
      } catch (error) {
        // Se mantiene el último valor conocido
        console.error('[DOLLAR API] Error fetching rate:', error);
      } finally {
        setIsLoading(false);
        setReady(true);
      }
    };

    // Fetch inmediatamente
    fetchRate();
    
    // Luego cada 30 minutos
    const interval = setInterval(fetchRate, 30 * 60 * 1000);
    
    return () => {
      clearInterval(interval);
    };
  }, [initial]);

  return (
    <DolarRateContext.Provider value={{ rate, isLoading, lastUpdate, ready }}>
      {children}
    </DolarRateContext.Provider>
  );
}


"use client";
import { useDolarRate } from '@/components/DolarRateProvider';

export function DolarWidget() {
  const { rate, isLoading, lastUpdate, ready } = useDolarRate();

  // Hasta tener la cotización real vale 1000: no se muestra
  if (!ready || !rate || rate <= 0) return null;

  return (
    <div className="t-fine text-white/70 flex items-center gap-1 whitespace-nowrap">
      <span>Dólar oficial</span>
      <span className={`font-semibold text-white tabular-nums ${isLoading ? 'animate-pulse' : ''}`}>
        ${rate.toFixed(2)}
      </span>
      {lastUpdate && !isLoading && <span className="hidden 2xl:inline">· {lastUpdate}</span>}
    </div>
  );
}

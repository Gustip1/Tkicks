"use client";
import { useEffect, useState } from 'react';
import { CAMPAIGN_ART_SRC } from '@/components/promo/CampaignArt';

/** Cuánto se espera la imagen antes de abrir igual */
const ART_WAIT_MS = 2500;

/**
 * Baja el logo de los popups cuando hace falta y avisa cuando está listo, para
 * que no abran con el hueco vacío. Si tarda, el popup abre igual.
 */
export function useCampaignArt(wanted: boolean): boolean {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!wanted || ready) return;
    let cancelled = false;
    const done = () => {
      if (!cancelled) setReady(true);
    };
    const timer = setTimeout(done, ART_WAIT_MS);
    const img = new Image();
    img.src = CAMPAIGN_ART_SRC;
    img.decode().catch(() => {}).then(done);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wanted, ready]);

  return ready;
}

"use client";
import { useEffect, useState } from 'react';
import { CAMPAIGN_ART_FILES } from '@/components/promo/CampaignArt';

/** Cuánto se espera la imagen antes de abrir igual */
const ART_WAIT_MS = 2500;

/**
 * Baja la imagen de los popups cuando hace falta y avisa cuando está lista: si
 * las capas entraran de a una, se vería el número suelto sobre la foto y
 * después aparecería la zapatilla. Si tarda, el popup abre igual sobre el color
 * del agua.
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
    Promise.all(
      CAMPAIGN_ART_FILES.map((src) => {
        const img = new Image();
        img.src = src;
        return img.decode().catch(() => {});
      })
    ).then(done);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [wanted, ready]);

  return ready;
}

"use client";
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * La hora del servidor, corriendo de a un segundo. Un celular con la hora mal
 * puesta mostraría minutos de más o de menos, y acá eso es perder la subasta.
 * El primer valor es el que mandó el servidor, así los dos dibujan lo mismo.
 */
export function useServerClock(serverNow: number, /** Los segundos cambian justo con esta hora de cierre */ endAt?: string) {
  const [now, setNow] = useState(serverNow);
  const offset = useRef<number | null>(null);
  const phase = endAt ? new Date(endAt).getTime() % 1000 : 0;

  const sync = useCallback((server: number) => {
    offset.current = server - Date.now();
    setNow(server);
  }, []);

  useEffect(() => {
    if (offset.current === null) {
      // Entre que el servidor armó la página y ahora pasaron los segundos de la descarga:
      // una diferencia chica es eso; una grande, un reloj mal puesto
      const gap = serverNow - Date.now();
      offset.current = Math.abs(gap) < 30_000 ? 0 : gap;
    }
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now() + (offset.current ?? 0);
      setNow(t);
      timer = setTimeout(tick, ((phase - (t % 1000) + 1000) % 1000) + 15 || 1000);
    };
    tick();
    return () => clearTimeout(timer);
  }, [serverNow, phase]);

  return { now, sync };
}

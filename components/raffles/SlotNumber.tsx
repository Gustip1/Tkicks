"use client";
import { useEffect, useRef } from 'react';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';

/** Cuánto tarda en frenar la última cifra */
export const spinTime = (digits: number) => 1300 + (digits - 1) * 420;

/**
 * Un número que gira como una máquina y frena cifra por cifra, de izquierda a
 * derecha. Cada vez que cambia `spin` da una vuelta y termina en `value`; con
 * `spin` en 0 se ve quieto, tal como sale del servidor.
 *
 * Solo mueve `transform`. Con movimiento reducido el número cambia sin girar.
 */
export function SlotNumber({ value, spin = 0, className, onStop }: { value: string; spin?: number; className?: string; onStop?: () => void }) {
  const root = useRef<HTMLSpanElement>(null);
  const stop = useRef(onStop);
  stop.current = onStop;

  useEffect(() => {
    if (!spin || !root.current) return;
    const strips = Array.from(root.current.querySelectorAll<HTMLElement>('[data-strip]'));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const t = setTimeout(() => stop.current?.(), 200);
      return () => clearTimeout(t);
    }
    const timers: ReturnType<typeof setTimeout>[] = [];
    const running = strips.map((strip, i) => {
      const digit = Number(strip.dataset.strip);
      const duration = spinTime(i + 1);
      timers.push(setTimeout(() => haptic(14), duration - 160));
      // La tira tiene cuatro vueltas: arranca en la de arriba y frena en la última
      return strip.animate(
        [{ transform: `translate3d(0, ${-((digit * 7 + i * 3) % 10)}em, 0)` }, { transform: `translate3d(0, ${-(30 + digit)}em, 0)` }],
        { duration, easing: 'cubic-bezier(0.16, 0.72, 0.16, 1)', fill: 'backwards' }
      );
    });
    timers.push(setTimeout(() => stop.current?.(), spinTime(strips.length)));
    return () => {
      timers.forEach(clearTimeout);
      running.forEach((a) => a.cancel());
    };
  }, [spin, value]);

  return (
    <span className={cn('slot-number', className)}>
      <span className="sr-only">{value}</span>
      <span ref={root} aria-hidden className="flex">
        {value.split('').map((digit, i) => (
          <span key={i} className="slot-digit">
            <span data-strip={digit} className="block" style={{ transform: `translate3d(0, ${-(30 + Number(digit))}em, 0)` }}>
              {Array.from({ length: 40 }, (_, n) => (
                <span key={n} className="block h-[1em] leading-none">
                  {n % 10}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

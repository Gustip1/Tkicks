"use client";
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const EVERY = 2200;
/** Después de un rato se queda quieto: ya se entendió y no compite con lo que se lee */
const ROLLS = 10;

/**
 * El hueco del número mientras no eligió: van pasando los que quedan libres,
 * como en el bolillero. Solo mueve `transform`, y solo con el ticket a la vista.
 */
export function IdleNumber({ numbers, className }: { numbers: string[]; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const list = useRef(numbers);
  list.current = numbers;
  // El servidor y el navegador arrancan por el mismo
  const [value, setValue] = useState(numbers[0]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let rolls = 0;
    const timer = setInterval(() => {
      const box = root.current?.getBoundingClientRect();
      if (document.hidden || !box || !box.width || box.bottom < 0 || box.top > window.innerHeight) return;
      setValue((now) => {
        const others = list.current.filter((n) => n !== now);
        return others.length ? others[Math.floor(Math.random() * others.length)] : now;
      });
      if (++rolls >= ROLLS) clearInterval(timer);
    }, EVERY);
    return () => clearInterval(timer);
  }, []);

  return (
    <span ref={root} className={cn('slot-number', className)}>
      <span className="sr-only">Todavía no elegiste un número</span>
      <span aria-hidden className="flex">
        {value.split('').map((digit, i) => (
          <span key={i} className="slot-digit">
            <span className="idle-strip block" style={{ transform: `translate3d(0, ${-Number(digit)}em, 0)`, transitionDelay: `${i * 90}ms` }}>
              {Array.from({ length: 10 }, (_, n) => (
                <span key={n} className="block h-[1em] leading-none">
                  {n}
                </span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

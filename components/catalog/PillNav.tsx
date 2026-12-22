"use client";
import { useEffect, useRef } from 'react';
import Link from 'next/link';

export type PillItem = { key: string; label: string; href: string };

/**
 * Las categorías como píldoras, en una fila que en el celular se desliza de
 * borde a borde. La elegida queda siempre a la vista: si está más a la derecha
 * de lo que entra, la fila arranca corrida (sin animación, no es algo que la
 * persona haya pedido mover).
 */
export function PillNav({ label, items, current }: { label: string; items: PillItem[]; current?: string | null }) {
  const nav = useRef<HTMLElement>(null);

  useEffect(() => {
    const row = nav.current;
    const on = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!row || !on) return;
    const offset = on.getBoundingClientRect().left - row.getBoundingClientRect().left;
    if (offset + on.offsetWidth > row.clientWidth) row.scrollLeft += offset - (row.clientWidth - on.offsetWidth) / 2;
  }, [current]);

  return (
    <nav
      ref={nav}
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:flex-wrap md:px-0"
    >
      {items.map((item) => (
        <Link
          key={item.key}
          prefetch={false}
          href={item.href}
          aria-current={item.key === current ? 'page' : undefined}
          className="pill-apple"
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

"use client";
import { useState } from 'react';
import { ProductVariant } from '@/types/db';
import { formatSize, readSneakerSize, sizeLineFor } from '@/lib/sneakerSizes';

export function VariantEditor({
  value,
  onChange,
  sneakers = false,
  title = '',
}: {
  value: ProductVariant[];
  onChange: (v: ProductVariant[]) => void;
  /** Zapatillas: al escribir el talle US se muestra su equivalencia de la tabla de Nike */
  sneakers?: boolean;
  /** Nombre del producto: decide si la tabla es de hombre, mujer "(W)" o niños "(GS)" */
  title?: string;
}) {
  const [rows, setRows] = useState<ProductVariant[]>(value);
  const commit = (next: ProductVariant[]) => {
    setRows(next);
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {sneakers && (
        <p className="text-xs text-gray-500">
          Cargá el talle en US, como viene en la caja (9, 9.5, 8.5W, 5Y). El talle argentino y los cm se completan solos.
        </p>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_96px_72px] items-center gap-2 text-xs font-medium text-neutral-300">
        <div>Talle</div>
        <div>Stock</div>
        <div></div>
      </div>
      {rows.map((r, idx) => {
        const known = sneakers && r.size.trim() ? readSneakerSize(r.size, sizeLineFor(title)) : null;
        return (
        <div key={r.id || idx}>
        <div className="grid grid-cols-[minmax(0,1fr)_96px_72px] items-center gap-2">
          <input
            className="w-full min-w-0 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-white placeholder-neutral-400"
            value={r.size}
            onChange={(e) => {
              const next = [...rows];
              next[idx] = { ...next[idx], size: e.target.value };
              commit(next);
            }}
            placeholder={sneakers ? '9 / 9.5 / 10' : '42 / M / XL'}
          />
          <input
            type="number"
            min={0}
            className="w-full min-w-0 rounded border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm text-white"
            value={r.stock}
            onChange={(e) => {
              const next = [...rows];
              next[idx] = { ...next[idx], stock: Number(e.target.value) };
              commit(next);
            }}
          />
          <button
            type="button"
            className="rounded bg-red-600/10 px-2 py-1 text-xs text-red-400 hover:bg-red-600/20"
            onClick={() => commit(rows.filter((_, i) => i !== idx))}
          >
            Quitar
          </button>
        </div>
        {sneakers && r.size.trim() !== '' && (
          <p className={`mt-1 text-xs tabular-nums ${known ? 'text-gray-600' : 'text-amber-700'}`}>
            {known
              ? `ARG ${formatSize(known.arg)} · EU ${formatSize(known.eu)} · ${formatSize(known.cm)} cm${known.line === 'women' ? ' · tabla de mujer' : known.line === 'kids' ? ' · tabla de niños' : ''}`
              : 'No es un talle US de la tabla de Nike: en la ficha sale sin equivalencia.'}
          </p>
        )}
        </div>
        );
      })}
      <button
        type="button"
        className="rounded bg-neutral-900 px-3 py-2 text-xs font-medium text-white"
        onClick={() => commit([...rows, { id: crypto.randomUUID(), product_id: '', size: '', stock: 0 }])}
      >
        Agregar variante
      </button>
    </div>
  );
}



"use client";
import { useId } from 'react';
import { cn } from '@/lib/utils';
import { FIT_NOTE_MAX, fitOptions, fitText, type FitAdvice, type SizeFit } from '@/lib/sizeGuide';

/**
 * Recomendación de talle de un producto: si calza normal, chico o grande, y una
 * aclaración libre. Se guarda con las medidas en `products.size_guide.fit`
 * (lib/sizeGuide.ts) y el cliente la ve debajo de los talles de la ficha.
 *
 * En zapatillas se elige por puntos y medios puntos; en ropa, por talles.
 */
export function FitAdviceEditor({
  value,
  onChange,
  sneakers,
  disabled = false,
}: {
  value: SizeFit | null;
  onChange: (fit: SizeFit | null) => void;
  sneakers: boolean;
  /** Falta la columna en la base: no se puede guardar */
  disabled?: boolean;
}) {
  const id = useId();
  const advice = value?.advice ?? null;
  const note = value?.note ?? '';
  const set = (next: { advice?: FitAdvice | null; note?: string }) => {
    const fit = { advice: next.advice !== undefined ? next.advice : advice, note: next.note !== undefined ? next.note : note };
    onChange(fit.advice || fit.note.trim() ? fit : null);
  };
  const preview = fitText(value ? { ...value, note: value.note.trim() } : null, sneakers);

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="font-semibold text-gray-900">Recomendación de talle</legend>
      <p className="mt-1 text-sm text-gray-500">
        Lo que le dirías a un cliente que duda entre dos talles. Se ve en la ficha, debajo de los talles.
      </p>

      <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Cómo calza">
        {[{ value: null, label: 'Sin recomendación' }, ...fitOptions(sneakers)].map((o) => {
          const on = advice === o.value;
          return (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set({ advice: o.value as FitAdvice | null })}
              className={cn(
                'min-h-[44px] rounded-full border px-4 text-[15px] transition-[background-color,border-color,color] duration-150',
                on ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-900 hover:border-gray-500'
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>

      <label htmlFor={`${id}-nota`} className="mt-4 block text-sm font-medium text-gray-900">
        Aclaración (opcional)
      </label>
      <input
        id={`${id}-nota`}
        type="text"
        value={note}
        maxLength={FIT_NOTE_MAX}
        onChange={(e) => set({ note: e.target.value })}
        placeholder={sneakers ? 'Ej.: Horma angosta. El 9 calza como un 8,5' : 'Ej.: Corte oversize, hombros caídos'}
        className="mt-1.5 w-full min-w-0 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-[15px] text-gray-900 placeholder-gray-400 focus:border-gray-900 focus:outline-none"
      />

      {preview ? (
        <p className="mt-4 rounded-[14px] bg-[#f5f5f7] px-4 py-3 text-[15px] leading-[1.4] text-gray-600">
          <span className="block text-[12px] font-semibold text-gray-500">Así lo ve el cliente</span>
          <span className="mt-1 block">
            <span className="font-semibold text-gray-900">{preview.title}.</span> {preview.body}
          </span>
        </p>
      ) : (
        <p className="mt-4 text-sm text-gray-500">Sin recomendación, en la ficha no se muestra nada.</p>
      )}
      {disabled && (
        <p className="mt-3 text-sm text-amber-800">
          Para guardar la recomendación falta correr supabase/migration-size-guide.sql en Supabase.
        </p>
      )}
    </fieldset>
  );
}

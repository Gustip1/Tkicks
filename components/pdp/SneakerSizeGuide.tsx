"use client";
import { useId } from 'react';
import { cn } from '@/lib/utils';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { formatSize, type SneakerSize } from '@/lib/sneakerSizes';

/**
 * Guía de talles de zapatillas: la tabla de Nike (lib/sneakerSizes.ts) alrededor
 * de los talles del par, con el talle argentino y los centímetros. El talle
 * elegido va resaltado y los que hay en stock, en negrita.
 */
export function SneakerSizeGuide({
  open,
  onClose,
  rows,
  available,
  selected,
  productTitle,
  fit,
}: {
  open: boolean;
  onClose: () => void;
  /** Las filas de la tabla a mostrar */
  rows: SneakerSize[];
  /** Talles US que hay en stock */
  available: string[];
  /** Talle US elegido en la ficha */
  selected?: string | null;
  productTitle: string;
  /** Recomendación de calce cargada por el dueño */
  fit?: { title: string; body: string } | null;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const titleId = `ssg-title-${uid}`;
  const descId = `ssg-desc-${uid}`;
  const hasFoot = rows.some((r) => r.footCm !== null);

  return (
    <Sheet open={open} onClose={onClose} labelledBy={titleId} describedBy={descId} size="xl" flushBottom>
      <SheetHandleArea className="px-6 pt-4 sm:px-8 sm:pt-8">
        <h2 id={titleId} className="pr-10 text-[22px] sm:text-[26px] font-semibold leading-tight tracking-[-0.015em]">
          Guía de talles
        </h2>
        <p id={descId} className="mt-1.5 line-clamp-2 text-[15px] leading-snug text-gray-500">
          {productTitle}
        </p>
      </SheetHandleArea>

      <div className="mt-5 grid grid-cols-1 gap-x-10 gap-y-7 px-6 sm:px-8 md:mt-6 md:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        <div className="min-w-0">
          {fit && (
            <p className="mb-4 rounded-[14px] bg-[#f5f5f7] px-4 py-3 text-[15px] leading-[1.4] text-gray-600">
              <span className="font-semibold text-gray-900">{fit.title}.</span> {fit.body}
            </p>
          )}
          <table className="w-full border-separate border-spacing-0 text-[15px] tabular-nums">
            <caption className="sr-only">Equivalencia de talles: US, argentino, europeo y centímetros</caption>
            <thead>
              <tr className="text-[13px] text-gray-500">
                <th scope="col" className="pb-2 pl-2.5 pr-1 text-left align-bottom font-normal">US</th>
                <th scope="col" className="pb-2 px-1 text-right align-bottom font-normal">ARG</th>
                <th scope="col" className="pb-2 px-1 text-right align-bottom font-normal">EU</th>
                <th scope="col" className={cn('pb-2 pl-1 text-right align-bottom font-normal', hasFoot ? 'pr-1' : 'pr-2.5')}>CM</th>
                {hasFoot && <th scope="col" className="pb-2 pl-1 pr-2.5 text-right align-bottom font-normal">Pie</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const on = r.us === selected;
                const inStock = available.includes(r.us);
                return (
                  <tr
                    key={r.us}
                    aria-current={on ? 'true' : undefined}
                    className={cn(on && 'bg-[#f5f5f7]', inStock ? 'font-semibold text-gray-900' : 'font-normal text-gray-500')}
                  >
                    {/* El US va con punto, como figura en la caja (9.5) */}
                    <th scope="row" className={cn('whitespace-nowrap rounded-l-[10px] py-2.5 pl-2.5 pr-1 text-left', inStock ? 'font-semibold' : 'font-normal')}>
                      {r.us}
                      {inStock && <span className="sr-only"> (en stock)</span>}
                    </th>
                    <td className="py-2.5 px-1 text-right">{formatSize(r.arg)}</td>
                    <td className="py-2.5 px-1 text-right">{formatSize(r.eu)}</td>
                    <td className={cn('py-2.5 pl-1 text-right', hasFoot ? 'pr-1' : 'rounded-r-[10px] pr-2.5')}>{formatSize(r.cm)}</td>
                    {hasFoot && (
                      <td className="rounded-r-[10px] py-2.5 pl-1 pr-2.5 text-right">
                        {r.footCm === null ? '—' : formatSize(r.footCm)}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 pl-2.5 text-[13px] leading-[1.4] text-gray-500">
            En negrita, los talles que hay en stock. CM es el número de la etiqueta de la zapatilla
            {hasFoot && '; Pie, el largo del pie en cm'}.
          </p>
        </div>

        <div className="min-w-0">
          <h3 className="text-[17px] font-semibold tracking-[-0.022em]">Cómo saber tu talle</h3>
          <ol className="mt-3 space-y-3 text-[15px] leading-[1.4] text-gray-600">
            <li>
              <span className="font-semibold text-gray-900">Mirá una zapatilla tuya.</span> En la etiqueta de adentro
              figura el CM: buscá ese número en la tabla.
            </li>
            <li>
              <span className="font-semibold text-gray-900">O medí tu pie.</span> Parate sobre una hoja, marcá la punta
              del dedo más largo y el talón, y medí la distancia. Hacelo con los dos pies y quedate con el más largo.
            </li>
            <li>
              <span className="font-semibold text-gray-900">Entre dos talles, el más grande.</span> Es lo que recomienda
              Nike.
            </li>
          </ol>
          <p className="mt-4 text-[13px] leading-[1.4] text-gray-500">
            Equivalencias de la tabla de talles de Nike. El talle argentino es el que usan las tiendas Nike del país.
          </p>
        </div>
      </div>

      <div className="sticky bottom-0 mt-8 bg-white px-6 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-16px_24px_#fff] sm:px-8 sm:pb-7 md:flex md:justify-end">
        <button type="button" onClick={onClose} className="btn-apple w-full md:w-auto md:min-w-[180px]">
          Listo
        </button>
      </div>
    </Sheet>
  );
}

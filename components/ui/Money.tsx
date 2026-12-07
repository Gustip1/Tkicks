"use client";
import NumberFlow from '@number-flow/react';

/**
 * Importes que cambian a la vista (total del carrito, cupón aplicado, cuotas):
 * los dígitos ruedan hasta el valor nuevo en vez de saltar (librería number-flow).
 * Solo para números que el cliente mueve con una acción; un precio fijo va como texto.
 *
 * Mismo formato que el texto que reemplazan (`toFixed(2)` y `formatARS`).
 * Sin rebote y corto, como el resto del movimiento de la web; con movimiento
 * reducido la librería cambia el número sin animar.
 */
const MOVE = { duration: 420, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' } as const;
const FADE = { duration: 220, easing: 'ease-out' } as const;
const USD_FORMAT = { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false } as const;
const ARS_FORMAT = { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 } as const;

/** Dólares: `$150.00` */
export function Usd({ value, prefix = '$' }: { value: number; prefix?: string }) {
  return (
    <NumberFlow
      value={Number(value) || 0}
      locales="en-US"
      format={USD_FORMAT}
      prefix={prefix}
      transformTiming={MOVE}
      spinTiming={MOVE}
      opacityTiming={FADE}
    />
  );
}

/** Pesos sin centavos: `$ 150.000` */
export function Pesos({ value }: { value: number }) {
  return (
    <NumberFlow
      value={Math.round(Number(value) || 0)}
      locales="es-AR"
      format={ARS_FORMAT}
      transformTiming={MOVE}
      spinTiming={MOVE}
      opacityTiming={FADE}
    />
  );
}

/** Cantidad entera */
export function Count({ value }: { value: number }) {
  return <NumberFlow value={value} transformTiming={MOVE} spinTiming={MOVE} opacityTiming={FADE} />;
}

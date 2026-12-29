"use client";
import NumberFlow from '@number-flow/react';
import { timeLabel, timeParts } from '@/lib/auctions/shared';

const MOVE = { duration: 360, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' } as const;
const TWO = { minimumIntegerDigits: 2 } as const;

/** Desde acá el reloj se pone blanco: es el tramo en que se define */
export const LAST_CALL_MS = 120_000;

/** El reloj del marcador: los dígitos ruedan hacia abajo. Sobre negro. */
export function Clock({ ms }: { ms: number }) {
  const t = timeParts(ms);
  const cells: [number, string][] = [[t.hours, 'h'], [t.minutes, 'min'], [t.seconds, 's']];
  if (t.days) cells.unshift([t.days, t.days === 1 ? 'día' : 'días']);
  return (
    <div role="timer" aria-label={`Termina en ${timeLabel(ms)}`} className="auction-clock" data-last={ms <= LAST_CALL_MS}>
      {cells.map(([value, unit]) => (
        <span key={unit} className="auction-clock-cell" aria-hidden>
          <NumberFlow value={value} trend={-1} format={TWO} transformTiming={MOVE} spinTiming={MOVE} className="auction-clock-num" />
          <span className="auction-clock-unit">{unit}</span>
        </span>
      ))}
    </div>
  );
}

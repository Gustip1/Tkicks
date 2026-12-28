"use client";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { HapticLayer } from '@/components/HapticLayer';
import { SlotNumber } from '@/components/raffles/SlotNumber';
import { padNumber, pickRandom } from '@/lib/raffles/shared';
import { haptic } from '@/lib/haptics';
import calco from '@/public/marca/logo-calco.svg';

/**
 * «Elegime uno»: gira el número gigante y frena en uno que está libre. Se queda
 * con ese o vuelve a girar las veces que quiera. Nada se compra acá: el número
 * recién se reserva al confirmar los datos.
 */
export function RaffleSpin({ open, free, digits, onKeep, onClose }: { open: boolean; free: number[]; digits: number; onKeep: (n: number) => void; onClose: () => void }) {
  const [number, setNumber] = useState<number | null>(null);
  const [spin, setSpin] = useState(0);
  const [stopped, setStopped] = useState(false);
  const pool = useRef(free);
  pool.current = free;

  const turn = useCallback(() => {
    setNumber((prev) => {
      // Que el nuevo no sea el mismo, si hay otro
      const others = pool.current.filter((n) => n !== prev);
      return pickRandom(others.length ? others : pool.current);
    });
    setStopped(false);
    setSpin((s) => s + 1);
  }, []);

  useEffect(() => {
    if (open) turn();
  }, [open, turn]);

  const text = number === null ? '0'.repeat(digits) : padNumber(number, digits);

  return (
    <Sheet open={open} onClose={onClose} labelledBy="raffle-spin-title" tone="dark" placement="center">
      <div className="px-6 pb-6 pt-7 text-center sm:px-8 sm:pb-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={calco.src} alt="" width={calco.width} height={calco.height} className="mx-auto h-auto w-[132px] -rotate-[5deg]" />
        <div className={`mt-4 flex justify-center font-semibold leading-none tracking-[-0.03em] text-white ${digits > 3 ? 'text-[104px]' : digits > 2 ? 'text-[132px]' : 'text-[168px]'}`}>
          <SlotNumber value={text} spin={spin} onStop={() => { setStopped(true); haptic(28); }} />
        </div>
        <h2 id="raffle-spin-title" aria-live="polite" className="mt-3 text-[21px] font-semibold tracking-[-0.022em]">
          {stopped ? `Te tocó el ${text}` : 'Buscando tu número'}
        </h2>
        <div className={`mt-6 space-y-1.5 transition-opacity duration-200 ${stopped ? 'opacity-100' : 'opacity-40'}`}>
          <button type="button" disabled={!stopped} onClick={() => number !== null && onKeep(number)} className="promo-cta relative disabled:opacity-100">
            Me lo quedo
            <HapticLayer />
          </button>
          <button type="button" disabled={!stopped || free.length < 2} onClick={turn} className="min-h-[48px] w-full text-[17px] text-[#2997ff] transition-transform duration-150 active:scale-[0.97]">
            Girar de nuevo
          </button>
        </div>
      </div>
    </Sheet>
  );
}

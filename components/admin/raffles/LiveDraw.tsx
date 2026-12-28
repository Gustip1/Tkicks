"use client";
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { SlotNumber } from '@/components/raffles/SlotNumber';
import { launchPaper } from '@/components/raffles/paper';
import calco from '@/public/marca/logo-calco.svg';

/**
 * El sorteo a pantalla completa, para grabarlo o mostrarlo en vivo: el número
 * gira y frena. En pantalla nunca aparece quién ganó; eso queda en el panel.
 */
export function LiveDraw({ winner, prize, title, onClose }: { winner: string | null; prize: string | null; title: string; onClose: () => void }) {
  const [spin, setSpin] = useState(1);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    if (!winner) return;
    setStopped(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.querySelectorAll('canvas[data-paper]').forEach((c) => c.remove());
      window.removeEventListener('keydown', onKey);
    };
  }, [winner, onClose]);

  if (!winner || typeof document === 'undefined') return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Sorteo" className="fixed inset-0 z-[130] flex flex-col items-center justify-center bg-black px-6 text-center text-white">
      <button type="button" autoFocus onClick={onClose} aria-label="Cerrar" className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white/70">
        <X className="h-5 w-5" aria-hidden />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={calco.src} alt="Tkicks" width={calco.width} height={calco.height} className="h-auto w-[min(220px,50vw)] -rotate-[5deg]" />
      <p className="mt-6 max-w-[24ch] text-[21px] font-semibold leading-tight tracking-[-0.022em] text-[#a1a1a6] md:text-[28px]">{title}</p>
      <div className="mt-4 flex font-semibold leading-none tracking-[-0.03em]" style={{ fontSize: `min(${winner.length > 3 ? 36 : winner.length > 2 ? 46 : 62}vw, 46vh)` }}>
        <SlotNumber value={winner} spin={spin} onStop={() => { setStopped(true); launchPaper({ dark: true, amount: 140 }); }} />
      </div>
      <div className={`mt-4 min-h-[112px] transition-opacity duration-300 ${stopped ? 'opacity-100' : 'opacity-0'}`} aria-live="polite">
        {stopped && (
          <>
            <p className="text-[28px] font-semibold leading-tight tracking-[-0.025em] md:text-[40px]">Salió el {winner}</p>
            {prize && <p className="mx-auto mt-1.5 max-w-[30ch] text-[17px] leading-snug text-[#a1a1a6] md:text-[21px]">Se lleva {prize}</p>}
            <button type="button" onClick={() => { setStopped(false); setSpin((s) => s + 1); }} className="mt-3 min-h-[44px] px-4 text-[17px] text-[#2997ff]">
              Ver de nuevo
            </button>
          </>
        )}
      </div>
    </div>,
    document.body
  );
}

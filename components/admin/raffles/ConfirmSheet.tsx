"use client";
import { useId, useState, type ReactNode } from 'react';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { primaryButton, secondaryButton } from '@/components/admin/raffles/api';

/** Pregunta antes de algo que no se deshace. El botón dice lo que va a pasar. */
export function ConfirmSheet({ open, title, children, action, onConfirm, onClose, disabled }: { open: boolean; title: string; children: ReactNode; action: string; onConfirm: () => Promise<string | null>; onClose: () => void; disabled?: boolean }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    const problem = await onConfirm();
    setBusy(false);
    if (problem) setError(problem);
  };
  const close = () => {
    setError(null);
    onClose();
  };
  return (
    <Sheet open={open} onClose={busy ? undefined : close} labelledBy={id} size="md">
      <SheetHandleArea className="px-6 pt-4 sm:pt-7">
        <h2 id={id} className="pr-10 text-[22px] font-semibold leading-tight tracking-[-0.015em]">
          {title}
        </h2>
      </SheetHandleArea>
      <div className="px-6 pb-2 pt-3 sm:pb-7">
        <div className="space-y-3 text-[15px] leading-relaxed text-gray-700">{children}</div>
        {error && (
          <p role="alert" className="mt-3 text-[15px] font-medium text-red-600">
            {error}
          </p>
        )}
        <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button type="button" onClick={close} disabled={busy} className={`${secondaryButton} order-2 sm:order-1`}>
            Volver
          </button>
          <button type="button" onClick={run} disabled={busy || disabled} className={`${primaryButton} order-1 sm:order-2`}>
            {busy ? 'Un momento' : action}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/** Lo que hay que saber antes de vender números. Está en el panel, no en la tienda. */
export function PermitWarning() {
  return (
    <>
      <p>
        <strong className="font-semibold text-gray-900">Vender números necesita autorización.</strong> En San Juan se pide en la Caja de Acción Social, que exige el reglamento, la fecha del sorteo, la prueba de que los premios ya están comprados y una garantía por su valor. Pide también personería jurídica: preguntá si te la dan como comercio.
      </p>
      <p>Organizar juegos de azar sin autorización es un delito (Código Penal, artículo 301 bis). Consultalo con un abogado o tu contador antes de abrir la venta.</p>
      <p>
        <a href="https://www.cas.gob.ar/institucional/tramites" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">
          Ver el trámite en la Caja de Acción Social
        </a>
      </p>
    </>
  );
}

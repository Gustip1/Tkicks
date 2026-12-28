"use client";
import { useEffect, useId, useState } from 'react';
import { Sheet, SheetHandleArea } from '@/components/ui/Sheet';
import { call, inputClass, primaryButton, type AdminRaffle } from '@/components/admin/raffles/api';
import { cn, formatARS, sizeName } from '@/lib/utils';
import { validPhone } from '@/lib/leads';

/** «7, 23 45» → [7, 23, 45] */
export const parseNumbers = (v: string) => Array.from(new Set((v.match(/\d+/g) ?? []).map(Number)));

/** Un número vendido por WhatsApp o en el showroom: entra ya pagado */
export function ManualSaleSheet({ open, raffle, onClose, onSaved }: { open: boolean; raffle: AdminRaffle; onClose: () => void; onSaved: () => void }) {
  const id = useId();
  const [form, setForm] = useState({ name: '', phone: '', numbers: '', prizeId: '', size: '' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const prizes = [...raffle.raffle_prizes].sort((a, b) => a.position - b.position);
  const prize = prizes.find((p) => p.id === form.prizeId) ?? (prizes.length === 1 ? prizes[0] : undefined);
  const numbers = parseNumbers(form.numbers);

  useEffect(() => {
    if (!open) return;
    setForm({ name: '', phone: '', numbers: '', prizeId: '', size: '' });
    setError(null);
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const size = prize && prize.sizes.length === 1 ? prize.sizes[0] : form.size;
    if (!numbers.length) return setError('Poné qué número o números compró.');
    if (!prize) return setError('Elegí el premio.');
    if (prize.sizes.length > 0 && !size) return setError('Elegí el talle.');
    if (form.name.trim().length < 2) return setError('Poné el nombre.');
    if (!validPhone(form.phone)) return setError('Revisá el teléfono: lo necesitás para avisarle si gana.');
    setSaving(true);
    setError(null);
    const r = await call(`/api/admin/raffles/${raffle.id}`, 'POST', { action: 'manual', prizeId: prize.id, size: size || null, numbers, name: form.name.trim(), phone: form.phone });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    onSaved();
  };

  const label = 'block text-sm font-medium text-gray-900';
  return (
    <Sheet open={open} onClose={saving ? undefined : onClose} labelledBy={`${id}-t`} size="lg">
      <form onSubmit={submit} noValidate>
        <SheetHandleArea className="px-6 pt-4 sm:px-8 sm:pt-8">
          <h2 id={`${id}-t`} className="pr-10 text-[22px] font-semibold leading-tight tracking-[-0.015em] sm:text-[26px]">
            Cargar una venta
          </h2>
          <p className="mt-1.5 text-[15px] leading-snug text-gray-600">Para los números que vendiste por WhatsApp o en el showroom. Quedan pagados.</p>
        </SheetHandleArea>
        <div className="space-y-4 px-6 pb-2 pt-5 sm:px-8 sm:pb-8">
          <div>
            <label htmlFor={`${id}-n`} className={label}>
              Números
            </label>
            <input id={`${id}-n`} value={form.numbers} onChange={(e) => setForm({ ...form, numbers: e.target.value })} inputMode="text" placeholder="7, 23" className={cn(inputClass, 'mt-2')} />
            {numbers.length > 0 && <p className="mt-1.5 text-[14px] text-gray-600">{numbers.length === 1 ? '1 número' : `${numbers.length} números`}, {formatARS(numbers.length * raffle.price_ars)}</p>}
          </div>
          {prizes.length > 1 && (
            <div>
              <label htmlFor={`${id}-p`} className={label}>
                Premio que eligió
              </label>
              <select id={`${id}-p`} value={form.prizeId} onChange={(e) => setForm({ ...form, prizeId: e.target.value, size: '' })} className={cn(inputClass, 'mt-2')}>
                <option value="">Elegí uno</option>
                {prizes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          {prize && prize.sizes.length > 1 && (
            <div>
              <label htmlFor={`${id}-s`} className={label}>
                Talle
              </label>
              <select id={`${id}-s`} value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} className={cn(inputClass, 'mt-2')}>
                <option value="">Elegí uno</option>
                {prize.sizes.map((s) => (
                  <option key={s} value={s}>
                    {sizeName(s)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${id}-a`} className={label}>
                Nombre
              </label>
              <input id={`${id}-a`} value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} className={cn(inputClass, 'mt-2')} />
            </div>
            <div>
              <label htmlFor={`${id}-w`} className={label}>
                WhatsApp
              </label>
              <input id={`${id}-w`} type="tel" inputMode="tel" value={form.phone} maxLength={30} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={cn(inputClass, 'mt-2')} />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-[15px] font-medium text-red-600">
              {error}
            </p>
          )}
          <button type="submit" disabled={saving} className={cn(primaryButton, 'h-12 w-full')}>
            {saving ? 'Guardando' : 'Guardar venta'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

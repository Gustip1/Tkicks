"use client";
import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Check, Plus, X } from 'lucide-react';
import { createBrowserClient } from '@/lib/supabase/client';
import { useDolarRate } from '@/components/DolarRateProvider';
import { cn, formatARS, sizeName } from '@/lib/utils';
import { call, inputClass, primaryButton, secondaryButton, type AdminRaffle } from '@/components/admin/raffles/api';
import {
  digitsOf, emptyRaffleForm, firstNumberFor, fromLocalInput, lastNumber, MAX_NUMBERS, MAX_PRIZES, MIN_NUMBERS, numbersToCover, padNumber, parsePesos, raffleFormErrors, suggestTitle, toLocalInput,
  type PrizeForm, type RaffleForm, type RaffleFormErrors,
} from '@/lib/raffles/shared';

interface ProductRow {
  id: string;
  title: string;
  slug: string;
  price: number;
  sale_price: number | null;
  images: { url: string }[] | null;
  product_variants: { size: string; stock: number }[];
}

const TOTALS = ['50', '100', '200', '500', '1000'];

export function formOf(r: AdminRaffle): RaffleForm {
  return {
    title: r.title,
    description: r.description ?? '',
    price: String(r.price_ars),
    total: String(r.total_numbers),
    drawsAt: toLocalInput(r.draws_at),
    drawInfo: r.draw_info ?? '',
    permit: r.permit ?? '',
    rules: r.rules ?? '',
    prizes: [...r.raffle_prizes].sort((a, b) => a.position - b.position).map((p) => ({ id: p.id, productId: p.product_id, title: p.title, productSlug: p.product_slug, image: p.image, sizes: p.sizes })),
  };
}

const stockSizes = (p: ProductRow) => Array.from(new Set(p.product_variants.filter((v) => v.stock > 0).map((v) => v.size)));

/**
 * Armar o editar una rifa: premios, cantidad de números y precio, y el resto
 * opcional. Las cuentas se ven mientras se escribe.
 */
export function RaffleEditor({ raffle, locked = false }: { /** Vacío: rifa nueva */ raffle?: AdminRaffle; /** Ya hay números vendidos: precio y cantidad quedan fijos */ locked?: boolean }) {
  const router = useRouter();
  const { rate, ready: rateReady } = useDolarRate();
  const [form, setForm] = useState<RaffleForm>(() => (raffle ? formOf(raffle) : emptyRaffleForm()));
  const [errors, setErrors] = useState<RaffleFormErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [products, setProducts] = useState<ProductRow[] | null>(null);
  const [q, setQ] = useState('');
  const [picking, setPicking] = useState(!raffle);
  // El nombre se propone solo hasta que el dueño escribe uno
  const ownTitle = useRef(Boolean(raffle));

  useEffect(() => {
    createBrowserClient()
      .from('products')
      .select('id, title, slug, price, sale_price, images, product_variants(size, stock)')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data }) => setProducts((data ?? []) as unknown as ProductRow[]));
  }, []);

  const set = (patch: Partial<RaffleForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
  };
  const setPrizes = (prizes: PrizeForm[]) => {
    set(ownTitle.current ? { prizes } : { prizes, title: suggestTitle(prizes) });
  };

  const results = useMemo(() => {
    const words = q.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').split(/\s+/).filter(Boolean);
    return (products ?? [])
      .filter((p) => stockSizes(p).length > 0)
      .filter((p) => {
        const t = p.title.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
        return words.every((w) => t.includes(w));
      })
      .slice(0, 24);
  }, [products, q]);

  const toggleProduct = (p: ProductRow) => {
    const already = form.prizes.find((x) => x.productId === p.id);
    if (already) return setPrizes(form.prizes.filter((x) => x !== already));
    if (form.prizes.length >= MAX_PRIZES) return;
    const sizes = stockSizes(p);
    setPrizes([
      ...form.prizes,
      { id: '', productId: p.id, title: p.title, productSlug: p.slug, image: p.images?.[0]?.url ?? null, sizes },
    ]);
  };
  const toggleSize = (prize: PrizeForm, size: string) => {
    const has = prize.sizes.includes(size);
    // Siempre queda al menos uno: sin talles el ganador no sabría qué recibe
    if (has && prize.sizes.length === 1) return;
    set({ prizes: form.prizes.map((x) => (x === prize ? { ...x, sizes: has ? x.sizes.filter((s) => s !== size) : [...x.sizes, size] } : x)) });
  };

  const price = parsePesos(form.price);
  const total = Number(form.total);
  const okNumbers = Number.isInteger(total) && total >= MIN_NUMBERS && total <= MAX_NUMBERS;
  const shape = okNumbers ? { totalNumbers: total, firstNumber: firstNumberFor(total) } : null;
  // El premio más caro, al precio de la tienda
  const topPrize = useMemo(() => {
    const prices = form.prizes.map((x) => products?.find((p) => p.id === x.productId)).filter(Boolean).map((p) => Number(p!.sale_price || p!.price));
    return prices.length ? Math.max(...prices) : 0;
  }, [form.prizes, products]);
  const topArs = rateReady ? topPrize * rate : 0;
  const cover = numbersToCover(topArs, price);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const found = raffleFormErrors(form);
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length) {
      document.getElementById(`rifa-campo-${Object.keys(found)[0]}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setSaving(true);
    const r = await call<{ id: string }>('/api/admin/raffles', 'POST', {
      id: raffle?.id ?? null, title: form.title.trim(), description: form.description, price, total, drawsAt: fromLocalInput(form.drawsAt), drawInfo: form.drawInfo, permit: form.permit, rules: form.rules, prizes: form.prizes,
    });
    if (!r.ok) {
      setSaving(false);
      setFailure(r.error);
      return;
    }
    router.push(`/admin/rifas/${r.data.id}`);
  };

  const Err = ({ of }: { of: keyof RaffleFormErrors }) => (errors[of] ? <p role="alert" className="mt-1.5 text-[14px] text-red-600">{errors[of]}</p> : null);
  const label = 'block text-[15px] font-semibold text-gray-900';
  const hint = 'mt-1 text-[14px] leading-snug text-gray-600';

  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-8 pb-8">
      {/* 1. Premios */}
      <section id="rifa-campo-prizes" aria-labelledby="ed-premios">
        <h2 id="ed-premios" className="text-[20px] font-semibold tracking-[-0.015em] text-gray-900">
          Premios
        </h2>
        <p className={hint}>Uno o varios. Cada persona elige cuál quiere al comprar su número, y se sortea un solo ganador.</p>

        {form.prizes.length > 0 && (
          <ul className="mt-4 space-y-2.5">
            {form.prizes.map((prize) => {
              const product = products?.find((p) => p.id === prize.productId);
              const options = Array.from(new Set([...(product ? stockSizes(product) : []), ...prize.sizes]));
              return (
                <li key={prize.id || prize.productId} className="flex gap-3 rounded-2xl border border-gray-200 p-3">
                  <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-gray-100">{prize.image && <Image src={prize.image} alt="" fill sizes="64px" className="object-contain mix-blend-multiply" />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-gray-900">{prize.title}</p>
                    {options.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Talles de ${prize.title}`}>
                        {options.map((s) => {
                          const on = prize.sizes.includes(s);
                          return (
                            <button key={s} type="button" aria-pressed={on} onClick={() => toggleSize(prize, s)} className={cn('hit-44 h-9 min-w-[44px] rounded-full px-3 text-[14px] transition-colors', on ? 'bg-gray-900 font-semibold text-white' : 'bg-gray-100 text-gray-600 line-through')}>
                              {sizeName(s)}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <button type="button" onClick={() => setPrizes(form.prizes.filter((x) => x !== prize))} aria-label={`Sacar ${prize.title}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-600 hover:bg-gray-100">
                    <X className="h-5 w-5" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {picking ? (
          <div className="mt-4 rounded-2xl bg-gray-100 p-3 md:p-4">
            <label htmlFor="ed-buscar" className="sr-only">
              Buscar producto
            </label>
            <input id="ed-buscar" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscá un producto con stock" className={inputClass} />
            {products === null ? (
              <p className="py-6 text-center text-[15px] text-gray-600">Cargando productos</p>
            ) : results.length === 0 ? (
              <p className="py-6 text-center text-[15px] text-gray-600">No hay productos con stock que coincidan.</p>
            ) : (
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {results.map((p) => {
                  const on = form.prizes.some((x) => x.productId === p.id);
                  return (
                    <li key={p.id}>
                      <button type="button" aria-pressed={on} onClick={() => toggleProduct(p)} className={cn('relative block w-full rounded-xl bg-white p-2 text-left transition-[transform,box-shadow] duration-150 active:scale-[0.97]', on && 'shadow-[inset_0_0_0_2px_#1d1d1f]')}>
                        <span className="relative block aspect-square overflow-hidden rounded-lg bg-gray-100">{p.images?.[0]?.url && <Image src={p.images[0].url} alt="" fill sizes="180px" className="object-contain mix-blend-multiply" />}</span>
                        <span className="mt-1.5 line-clamp-2 min-h-[2.5em] text-[13px] font-medium leading-tight text-gray-900">{p.title}</span>
                        <span className="mt-1 block text-[13px] text-gray-600">US$ {Number(p.sale_price || p.price).toFixed(0)}</span>
                        <span className={cn('absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full', on ? 'bg-gray-900 text-white' : 'bg-white text-gray-900 shadow-[inset_0_0_0_1px_#d2d2d7]')} aria-hidden>
                          {on ? <Check className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {form.prizes.length > 0 && (
              <button type="button" onClick={() => setPicking(false)} className={cn(primaryButton, 'mt-3 w-full')}>
                Listo, {form.prizes.length === 1 ? '1 premio' : `${form.prizes.length} premios`}
              </button>
            )}
          </div>
        ) : (
          <button type="button" onClick={() => setPicking(true)} className={cn(secondaryButton, 'mt-3')}>
            <Plus className="h-4 w-4" aria-hidden /> Agregar premios
          </button>
        )}
        <Err of="prizes" />
        <p className={cn(hint, 'mt-3')}>El premio sigue a la venta en la web. Si no querés venderlo antes del sorteo, bajale el stock.</p>
      </section>

      {/* 2. Números */}
      <section aria-labelledby="ed-numeros" className="space-y-5">
        <h2 id="ed-numeros" className="text-[20px] font-semibold tracking-[-0.015em] text-gray-900">
          Números
        </h2>
        {locked && <p className="rounded-xl bg-gray-100 p-3 text-[15px] leading-snug text-gray-700">Ya hay números vendidos o reservados: la cantidad y el precio quedan fijos, para no cambiarle las chances a quien compró.</p>}
        <div id="rifa-campo-total">
          <label htmlFor="ed-total" className={label}>
            Cuántos números
          </label>
          <div className="mt-2 grid grid-cols-5 gap-1.5 sm:max-w-md">
            {TOTALS.map((t) => (
              <button key={t} type="button" disabled={locked} aria-pressed={form.total === t} onClick={() => set({ total: t })} className={cn('h-11 rounded-full text-[15px] tabular-nums transition-colors disabled:opacity-50', form.total === t ? 'bg-gray-900 font-semibold text-white' : 'bg-gray-100 text-gray-900')}>
                {t}
              </button>
            ))}
          </div>
          <input id="ed-total" disabled={locked} value={form.total} onChange={(e) => set({ total: e.target.value.replace(/\D/g, '').slice(0, 4) })} inputMode="numeric" aria-invalid={Boolean(errors.total)} className={cn(inputClass, 'mt-2 sm:max-w-md')} />
          {shape && (
            <p className={hint}>
              Van del {padNumber(shape.firstNumber, digitsOf(shape))} al {lastNumber(shape)}
              {shape.firstNumber === 0 && ', como en la quiniela'}.
            </p>
          )}
          <Err of="total" />
        </div>
        <div id="rifa-campo-price">
          <label htmlFor="ed-precio" className={label}>
            Precio de cada número, en pesos
          </label>
          <input id="ed-precio" disabled={locked} value={form.price} onChange={(e) => set({ price: e.target.value })} inputMode="numeric" placeholder="5000" aria-invalid={Boolean(errors.price)} className={cn(inputClass, 'mt-2 sm:max-w-md')} />
          <Err of="price" />
        </div>
        {price > 0 && okNumbers && (
          <div className="rounded-2xl bg-gray-100 p-4" aria-live="polite">
            <p className="text-[15px] text-gray-600">Si vendés los {total}</p>
            <p className="text-[28px] font-semibold tracking-[-0.025em] tabular-nums text-gray-900">{formatARS(price * total)}</p>
            {cover !== null && (
              <p className={cn('mt-1.5 text-[15px] leading-snug', cover > total ? 'font-semibold text-red-600' : 'text-gray-700')}>
                {cover > total
                  ? `No alcanza para cubrir el premio más caro, que en la web sale ${formatARS(topArs)}.`
                  : `Con ${cover} vendidos cubrís el premio más caro, que en la web sale ${formatARS(topArs)}.`}
              </p>
            )}
          </div>
        )}
      </section>

      {/* 3. Presentación y sorteo */}
      <section aria-labelledby="ed-sorteo" className="space-y-5">
        <h2 id="ed-sorteo" className="text-[20px] font-semibold tracking-[-0.015em] text-gray-900">
          Nombre y sorteo
        </h2>
        <div id="rifa-campo-title">
          <label htmlFor="ed-titulo" className={label}>
            Nombre
          </label>
          <input id="ed-titulo" value={form.title} maxLength={90} onChange={(e) => { ownTitle.current = true; set({ title: e.target.value }); }} placeholder="Rifa: 4 pares, elegís el tuyo" aria-invalid={Boolean(errors.title)} className={cn(inputClass, 'mt-2')} />
          <Err of="title" />
        </div>
        <div>
          <label htmlFor="ed-texto" className={label}>
            Descripción <span className="font-normal text-gray-600">(opcional)</span>
          </label>
          <textarea id="ed-texto" value={form.description} maxLength={400} rows={2} onChange={(e) => set({ description: e.target.value })} className={cn(inputClass, 'mt-2 h-auto py-2.5')} />
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div id="rifa-campo-drawsAt">
            <label htmlFor="ed-fecha" className={label}>
              Fecha y hora del sorteo
            </label>
            <input id="ed-fecha" type="datetime-local" value={form.drawsAt} onChange={(e) => set({ drawsAt: e.target.value })} aria-invalid={Boolean(errors.drawsAt)} className={cn(inputClass, 'mt-2')} />
            <p className={hint}>A esa hora se deja de vender. Vacía: se sortea cuando se vendan todos.</p>
            <Err of="drawsAt" />
          </div>
          <div>
            <label htmlFor="ed-como" className={label}>
              Cómo se sortea <span className="font-normal text-gray-600">(opcional)</span>
            </label>
            <input id="ed-como" value={form.drawInfo} maxLength={200} onChange={(e) => set({ drawInfo: e.target.value })} placeholder="En vivo por Instagram" className={cn(inputClass, 'mt-2')} />
            <p className={hint}>Se ve en la página, al lado de la fecha.</p>
          </div>
        </div>
        <div>
          <label htmlFor="ed-permiso" className={label}>
            Número de autorización
          </label>
          <input id="ed-permiso" value={form.permit} maxLength={120} onChange={(e) => set({ permit: e.target.value })} placeholder="Caja de Acción Social, resolución N.º" className={cn(inputClass, 'mt-2')} />
          <p className={hint}>Si la tenés, se muestra en la página. Da confianza y es lo que exige la ley para vender números.</p>
        </div>
        <div>
          <label htmlFor="ed-bases" className={label}>
            Bases
          </label>
          <textarea id="ed-bases" value={form.rules} maxLength={3000} rows={9} onChange={(e) => set({ rules: e.target.value })} className={cn(inputClass, 'mt-2 h-auto py-2.5 leading-relaxed')} />
          <p className={hint}>Una por renglón. Revisalas: quien compra las acepta y te comprometen a vos.</p>
        </div>
      </section>

      {failure && (
        <p role="alert" className="text-[15px] font-medium text-red-600">
          {failure}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={saving} className={cn(primaryButton, 'h-12 px-7')}>
          {saving ? 'Guardando' : raffle ? 'Guardar cambios' : 'Guardar borrador'}
        </button>
        <button type="button" onClick={() => router.back()} disabled={saving} className={cn(secondaryButton, 'h-12')}>
          Volver
        </button>
      </div>
    </form>
  );
}

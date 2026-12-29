"use client";
import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { call, inputClass, primaryButton, secondaryButton } from '@/components/admin/raffles/api';
import { useDolarRate } from '@/components/DolarRateProvider';
import { loadAllCosts, type ProductCost } from '@/lib/admin/productCosts';
import { auctionFormErrors, emptyAuctionForm, formatWhen, parseAmount, type AuctionForm, type AuctionFormErrors } from '@/lib/auctions/shared';
import { createBrowserClient } from '@/lib/supabase/client';
import { cn, formatARS, sizeName } from '@/lib/utils';

interface ProductRow {
  id: string;
  title: string;
  price: number;
  sale_price: number | null;
  images: { url: string }[] | null;
  product_variants: { id: string; size: string; stock: number }[];
}

const DURATIONS: [string, string][] = [['24', '1 día'], ['48', '2 días'], ['72', '3 días'], ['168', '1 semana']];
const INCREMENTS = ['1000', '2000', '5000', '10000'];
/** Pocos a la vista: en el celular, con todos, el precio quedaba a diez pantallas */
const PAGE = 8;
const plain = (v: string) => v.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
const label = 'block text-[15px] font-semibold text-gray-900';
const hint = 'mt-1.5 text-[14px] leading-snug text-gray-600';
const title = 'text-[20px] font-semibold tracking-[-0.015em] text-gray-900';
const chip = (on: boolean) => cn('h-11 rounded-full px-1 text-[15px] tabular-nums transition-colors', on ? 'bg-gray-900 font-semibold text-white' : 'bg-gray-100 text-gray-900');

/** Armar una subasta: producto y talle, desde cuánto arranca y cuánto dura. Se publica al guardar. */
export function AuctionEditor() {
  const router = useRouter();
  const { rate, ready: rateReady } = useDolarRate();
  const [products, setProducts] = useState<ProductRow[] | null>(null);
  const [costs, setCosts] = useState<Record<string, ProductCost>>({});
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [product, setProduct] = useState<ProductRow | null>(null);
  const [form, setForm] = useState<AuctionForm>(emptyAuctionForm);
  const [errors, setErrors] = useState<AuctionFormErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const db = createBrowserClient();
    db.from('products')
      .select('id, title, price, sale_price, images, product_variants(id, size, stock)')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data }) => setProducts(((data ?? []) as unknown as ProductRow[]).filter((p) => p.product_variants.some((v) => v.stock > 0))));
    void loadAllCosts(db).then(setCosts);
  }, []);

  const set = (patch: Partial<AuctionForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))));
  };
  const results = useMemo(() => {
    const words = plain(q).split(/\s+/).filter(Boolean);
    return (products ?? []).filter((p) => words.every((w) => plain(p.title).includes(w)));
  }, [products, q]);

  const sizes = product?.product_variants.filter((v) => v.stock > 0) ?? [];
  const choose = (p: ProductRow) => {
    const free = p.product_variants.filter((v) => v.stock > 0);
    setProduct(p);
    // Con un solo talle no hay nada que elegir
    set({ variantId: free.length === 1 ? free[0].id : '' });
  };

  const price = parseAmount(form.price);
  const costUsd = product ? Number(costs[product.id]?.cost_usd) || 0 : 0;
  const webArs = product && rateReady ? Number(product.sale_price || product.price) * rate : 0;
  const costArs = rateReady ? costUsd * rate : 0;
  const hours = Number(form.hours);
  const okHours = !auctionFormErrors({ ...form, variantId: 'x', price: '1' }).hours;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const found = auctionFormErrors(form);
    setErrors(found);
    setFailure(null);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`sub-campo-${first}`)?.scrollIntoView({ block: first === 'variantId' ? 'start' : 'center', behavior: 'smooth' });
      return;
    }
    setSaving(true);
    const r = await call('/api/admin/auctions', 'POST', {
      variantId: form.variantId, startingPrice: price, durationHours: hours, minIncrement: parseAmount(form.increment),
      antiSnipeWindowSeconds: form.antiSnipe ? 120 : 0, antiSnipeExtendSeconds: form.antiSnipe ? 300 : 0,
    });
    if (!r.ok) {
      setSaving(false);
      setFailure(r.error);
      return;
    }
    router.push('/admin/subastas');
  };
  const problem = (of: keyof AuctionFormErrors) => (errors[of] ? <p role="alert" className="mt-1.5 text-[14px] text-red-600">{errors[of]}</p> : null);

  return (
    <form onSubmit={submit} noValidate className="max-w-3xl space-y-9 pb-8">
      <section id="sub-campo-variantId" aria-labelledby="sub-producto" className="scroll-mt-20">
        <h2 id="sub-producto" className={title}>
          Producto
        </h2>
        {problem('variantId')}
        {product ? (
          <div className="mt-3 flex gap-3 rounded-2xl border border-gray-200 p-3">
            <span className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-gray-100">{product.images?.[0]?.url && <Image src={product.images[0].url} alt="" fill sizes="80px" className="object-contain mix-blend-multiply" />}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-gray-900">{product.title}</p>
                <button type="button" onClick={() => { setProduct(null); set({ variantId: '' }); }} className="hit-44 shrink-0 text-[15px] font-medium text-primary">
                  Cambiar
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Talle">
                {sizes.map((v) => (
                  <button key={v.id} type="button" aria-pressed={form.variantId === v.id} onClick={() => set({ variantId: v.id })} className={cn(chip(form.variantId === v.id), 'min-w-[48px] px-3.5')}>
                    {sizeName(v.size)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-3 rounded-2xl bg-gray-100 p-3 md:p-4">
            <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} placeholder="Buscá un producto con stock" aria-label="Buscar producto" className={inputClass} />
            {products === null ? (
              <p className="py-6 text-center text-[15px] text-gray-600">Cargando productos</p>
            ) : results.length === 0 ? (
              <p className="py-6 text-center text-[15px] text-gray-600">No hay productos con stock que coincidan.</p>
            ) : (
              <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {results.slice(0, limit).map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => choose(p)} className="block w-full rounded-xl bg-white p-2 text-left transition-transform duration-150 active:scale-[0.97]">
                      <span className="relative block aspect-square overflow-hidden rounded-lg bg-gray-100">{p.images?.[0]?.url && <Image src={p.images[0].url} alt="" fill sizes="180px" className="object-contain mix-blend-multiply" />}</span>
                      <span className="mt-1.5 line-clamp-2 min-h-[2.5em] text-[13px] font-medium leading-tight text-gray-900">{p.title}</span>
                      <span className="mt-1 block text-[13px] text-gray-600">US$ {Number(p.sale_price || p.price).toFixed(0)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {results.length > limit && (
              <button type="button" onClick={() => setLimit(limit + PAGE * 2)} className="mx-auto mt-1 flex min-h-[44px] items-center text-[15px] font-medium text-primary">
                Ver más productos
              </button>
            )}
          </div>
        )}
        <p className={hint}>Se aparta una unidad de ese talle. Si borrás la subasta en marcha, vuelve al stock.</p>
      </section>

      <section aria-labelledby="sub-plata" className="space-y-5">
        <h2 id="sub-plata" className={title}>
          Precio
        </h2>
        <div id="sub-campo-price">
          <label htmlFor="sub-salida" className={label}>
            Precio de salida, en pesos
          </label>
          <input id="sub-salida" value={price ? formatARS(price) : ''} onChange={(e) => set({ price: String(parseAmount(e.target.value) || '') })} inputMode="numeric" placeholder="$ 80.000" aria-invalid={Boolean(errors.price)} className={cn(inputClass, 'mt-2 sm:max-w-md')} />
          {problem('price')}
          {webArs > 0 && (
            <p className={hint}>
              En la web sale {formatARS(webArs)}
              {costArs > 0 && ` y te costó ${formatARS(costArs)}`}, al dólar de hoy.
            </p>
          )}
          {price > 0 && costArs > price && <p className="mt-1.5 text-[14px] font-semibold leading-snug text-red-600">Arranca por debajo de lo que te costó: si entra una sola puja, perdés {formatARS(costArs - price)}.</p>}
        </div>
        <div id="sub-campo-increment">
          <label htmlFor="sub-suma" className={label}>
            Cuánto suma cada puja como mínimo
          </label>
          <div className="mt-2 grid grid-cols-4 gap-1.5 sm:max-w-md">
            {INCREMENTS.map((v) => (
              <button key={v} type="button" aria-pressed={form.increment === v} onClick={() => set({ increment: v })} className={chip(form.increment === v)}>
                {formatARS(Number(v))}
              </button>
            ))}
          </div>
          <input id="sub-suma" value={parseAmount(form.increment) ? formatARS(parseAmount(form.increment)) : ''} onChange={(e) => set({ increment: String(parseAmount(e.target.value) || '') })} inputMode="numeric" aria-invalid={Boolean(errors.increment)} className={cn(inputClass, 'mt-2 sm:max-w-md')} />
          {problem('increment')}
        </div>
      </section>

      <section aria-labelledby="sub-duracion" className="space-y-5">
        <h2 id="sub-duracion" className={title}>
          Duración
        </h2>
        <div id="sub-campo-hours">
          <div className="grid grid-cols-4 gap-1.5 sm:max-w-md" role="group" aria-label="Duración">
            {DURATIONS.map(([v, name]) => (
              <button key={v} type="button" aria-pressed={form.hours === v} onClick={() => set({ hours: v })} className={chip(form.hours === v)}>
                {name}
              </button>
            ))}
          </div>
          <label htmlFor="sub-horas" className={cn(label, 'mt-4')}>
            O en horas
          </label>
          <input id="sub-horas" value={form.hours} onChange={(e) => set({ hours: e.target.value.replace(/\D/g, '').slice(0, 3) })} inputMode="numeric" aria-invalid={Boolean(errors.hours)} className={cn(inputClass, 'mt-2 sm:max-w-md')} />
          {problem('hours')}
          {okHours && (
            <p className={hint} suppressHydrationWarning>
              Si la publicás ahora, termina {formatWhen(new Date(Date.now() + hours * 3_600_000).toISOString(), Date.now())}. Después podés cambiar el cierre.
            </p>
          )}
        </div>
        <label className="flex min-h-[44px] cursor-pointer items-start gap-3 text-[15px] leading-snug text-gray-900">
          <input type="checkbox" checked={form.antiSnipe} onChange={(e) => set({ antiSnipe: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-[#1d1d1f]" />
          <span>
            Extender si pujan sobre la hora
            <span className="mt-0.5 block text-[14px] text-gray-600">Una puja en los últimos 2 minutos deja el reloj en 5, para que nadie gane en el último segundo.</span>
          </span>
        </label>
      </section>

      {failure && (
        <p role="alert" className="text-[15px] font-medium text-red-600">
          {failure}
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={saving} className={cn(primaryButton, 'h-12 px-7')}>
          {saving ? 'Publicando' : 'Publicar la subasta'}
        </button>
        <button type="button" onClick={() => router.back()} disabled={saving} className={cn(secondaryButton, 'h-12')}>
          Volver
        </button>
      </div>
    </form>
  );
}

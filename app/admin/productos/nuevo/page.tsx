"use client";
import { useEffect, useMemo, useState } from 'react';
import { createBrowserClient } from '@/lib/supabase/client';
import { ImageUploader, UploadedImage } from '@/components/admin/ImageUploader';
import { VariantEditor } from '@/components/admin/VariantEditor';
import {
  SizeGuideEditor,
  INVALID_MEASURE,
  firstInvalidMeasure,
  guideAsDescriptionText,
  guideForSizes,
  isMissingSizeGuideColumn,
} from '@/components/admin/SizeGuideEditor';
import { extractFromDescription, garmentKind, sizeGuideValue, waistStyle, type SizeFit, type SizeGuide } from '@/lib/sizeGuide';
import { FitAdviceEditor } from '@/components/admin/FitAdviceEditor';
import { slugify } from '@/lib/utils';
import { Brand, HOODIE_TYPES, STREETWEAR_SUBCATEGORIES, StreetWearSubcategory, groupOf } from '@/types/db';
import { revalidateHome } from '@/lib/admin/revalidateHome';
import { ProfitPanel } from '@/components/admin/ProfitPanel';
import { CompetitorPrices } from '@/components/admin/CompetitorPrices';
import { effectivePrice } from '@/lib/pricing';
import { CostForm, EMPTY_COST_FORM, costError, costsTableReady, saveProductCost } from '@/lib/admin/productCosts';

export default function NewProductPage() {
  const supabase = createBrowserClient();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<'sneakers' | 'streetwear'>('sneakers');
  const [subcategory, setSubcategory] = useState<StreetWearSubcategory | ''>('');
  const [brand, setBrand] = useState('');
  const [brandOptions, setBrandOptions] = useState<Brand[]>([]);
  const [price, setPrice] = useState<number>(0);
  const [salePrice, setSalePrice] = useState<string>('');
  const [description, setDescription] = useState('Todos nuestros productos son 100% originales.');
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [featuredSneakers, setFeaturedSneakers] = useState(false);
  const [featuredStreetwear, setFeaturedStreetwear] = useState(false);
  const [isNew, setIsNew] = useState(true);
  const [active, setActive] = useState(true);
  const [variants, setVariants] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sizeGuide, setSizeGuide] = useState<SizeGuide | null>(null);
  // Recomendación de calce: va en el mismo campo que las medidas (size_guide.fit)
  const [fit, setFit] = useState<SizeFit | null>(null);
  // Se asume que la columna products.size_guide existe; si la base dice que no
  // (falta la migración), el producto se guarda igual, sin la guía
  const [hasGuideColumn, setHasGuideColumn] = useState(true);
  // Costo y precio de mercado (obligatorio el costo, si la tabla ya existe)
  const [costForm, setCostForm] = useState<CostForm>(EMPTY_COST_FORM);
  const [costErr, setCostErr] = useState<string | null>(null);
  const [costsReady, setCostsReady] = useState(true);

  const sizes = useMemo(
    () => variants.map((v: any) => String(v?.size ?? '').trim()).filter(Boolean),
    [variants]
  );
  const kind = garmentKind(category, category === 'streetwear' ? subcategory || null : null, title);

  useEffect(() => {
    supabase.from('brands').select('*').eq('active', true).order('name')
      .then(({ data }) => setBrandOptions((data || []) as Brand[]));
    // Solo lectura: si la columna no existe, Supabase responde con error
    supabase.from('products').select('size_guide').limit(1)
      .then(({ error }) => { if (isMissingSizeGuideColumn(error)) setHasGuideColumn(false); });
    costsTableReady(supabase).then(setCostsReady);
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title) return setError('Título requerido');
    if (price < 0) return setError('Precio inválido');
    if (!(price > 0)) return setError('Poné el precio de venta');
    // El costo es obligatorio: sin él no se sabe si el producto deja plata
    const badCost = costsReady ? costError(costForm) : null;
    setCostErr(badCost);
    if (badCost) {
      document.getElementById('product-cost')?.focus();
      return setError(badCost);
    }
    if (images.length === 0) return setError('Al menos una imagen');
    const badMeasure = firstInvalidMeasure();
    if (badMeasure) {
      badMeasure.focus();
      return setError(INVALID_MEASURE);
    }
    const baseSlug = slugify(title);
    let finalSlug = baseSlug;
    let attempt = 1;
    while (true) {
      const { data } = await supabase.from('products').select('id').eq('slug', finalSlug).maybeSingle();
      if (!data) break;
      attempt += 1;
      finalSlug = `${baseSlug}-${attempt}`;
    }

    const guide = guideForSizes(sizeGuide, sizes);
    const fields = {
      title,
      slug: finalSlug,
      category,
      subcategory: category === 'streetwear' && subcategory ? subcategory : null,
      price,
      description,
      images,
      sale_price: salePrice !== '' ? Number(salePrice) : null,
      brand: brand || null,
      featured_sneakers: featuredSneakers,
      featured_streetwear: featuredStreetwear,
      is_new: isNew,
      active
    };
    const insert = (values: Record<string, unknown>) =>
      supabase.from('products').insert(values).select('*').single();

    let guideSaved = hasGuideColumn;
    let { data: product, error: pErr } = hasGuideColumn
      ? await insert({ ...fields, size_guide: sizeGuideValue(guide, fit) })
      : await insert(fields);

    // Falta la columna (no se corrió la migración): se guarda el resto igual, y
    // si las medidas se habían sacado de la descripción vuelven ahí para no perderlas
    if (pErr && hasGuideColumn && isMissingSizeGuideColumn(pErr)) {
      setHasGuideColumn(false);
      guideSaved = false;
      const text = guideAsDescriptionText(guide, sizes);
      const restore = !!text && !extractFromDescription(description, sizes).guide;
      ({ data: product, error: pErr } = await insert({
        ...fields,
        description: restore ? `${description.trimEnd()}\n${text}` : description,
      }));
    }
    if (pErr) return setError(pErr.message);
    if (variants.length) {
      const toInsert = variants.map((v: any) => ({ product_id: product!.id, size: v.size, stock: Number(v.stock || 0) }));
      const { error: vErr } = await supabase.from('product_variants').insert(toInsert);
      if (vErr) return setError(vErr.message);
    }
    let costSaved = true;
    if (costsReady) costSaved = !(await saveProductCost(supabase, product!.id, costForm, null)).error;
    await revalidateHome();
    // La ficha de edición avisa lo que no se pudo guardar (la guía o el costo)
    const warn = new URLSearchParams();
    if (!guideSaved && guide) warn.set('guia', 'sin-guardar');
    if (!costSaved) warn.set('costo', 'sin-guardar');
    window.location.href = `/admin/productos/${product!.id}${warn.toString() ? `?${warn}` : ''}`;
  };

  return (
    <form onSubmit={save} className="space-y-4 text-black">
      <h1 className="text-2xl font-bold">Nuevo producto</h1>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium">Título</label>
            <input className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium">Categoría</label>
              <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" value={category} onChange={(e) => { setCategory(e.target.value as any); if (e.target.value !== 'streetwear') setSubcategory(''); }}>
                <option value="sneakers">Sneakers</option>
                <option value="streetwear">Streetwear</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium">Precio (USD)</label>
              <input className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" type="number" min={0} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
            </div>
            <div>
              <label className="block text-sm font-medium">Precio especial / Rebaja (USD) <span className="text-gray-400 font-normal">— opcional</span></label>
              <input className="mt-1 w-full rounded-md border border-red-300 px-3 py-2 text-sm focus:border-red-500 focus:outline-none" type="number" min={0} placeholder="Dejar vacío si no hay rebaja" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} />
              {salePrice !== '' && Number(salePrice) > 0 && Number(salePrice) < price && (
                <p className="text-xs text-red-600 font-bold mt-1">El precio original (${price}) se mostrará tachado → Rebaja: ${salePrice} USD</p>
              )}
            </div>
          </div>
          <ProfitPanel
            title={title}
            price={price}
            salePrice={salePrice}
            form={costForm}
            onChange={(f) => { setCostForm(f); if (costErr) setCostErr(costError(f)); }}
            error={costErr}
            ready={costsReady}
            onUsePrice={setPrice}
          />
          <CompetitorPrices
            title={title}
            myPriceUsd={effectivePrice(price, salePrice)}
            brand={brandOptions.find((b) => b.slug === brand)?.name ?? null}
            category={category}
            onUseAsMarket={(usd, note) => setCostForm((f) => ({ ...f, market: String(usd), marketNote: note }))}
          />
          {category === 'streetwear' && (
            <div>
              <label className="block text-sm font-medium">Subcategoría</label>
              <select
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                value={groupOf(subcategory) ?? ''}
                onChange={(e) => setSubcategory(e.target.value as StreetWearSubcategory | '')}
              >
                <option value="">— Sin subcategoría —</option>
                {STREETWEAR_SUBCATEGORIES.map((sub) => (
                  <option key={sub.value} value={sub.value}>
                    {sub.icon} {sub.label}
                  </option>
                ))}
              </select>
              {/* Tipo dentro de Hoodies / Abrigos: ordena el catálogo y elige el dibujo de la guía de talles */}
              {groupOf(subcategory) === 'hoodies' && (
                <>
                  <label htmlFor="tipo-hoodie" className="mt-3 block text-sm font-medium">Tipo</label>
                  <select
                    id="tipo-hoodie"
                    className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value as StreetWearSubcategory)}
                  >
                    {HOODIE_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium">Marca</label>
            <select className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" value={brand} onChange={e => setBrand(e.target.value)}>
              <option value="">— Sin marca —</option>
              {brandOptions.map(b => <option key={b.id} value={b.slug}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium">Descripción</label>
            <textarea className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" rows={6} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={featuredSneakers}
                onChange={(e) => setFeaturedSneakers(e.target.checked)}
              />{' '}
              Destacado Sneakers
            </label>
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={featuredStreetwear}
                onChange={(e) => setFeaturedStreetwear(e.target.checked)}
              />{' '}
              Destacado Streetwear
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={isNew}
                onChange={(e) => setIsNew(e.target.checked)}
              />{' '}
              Nuevos ingresos
            </label>
            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />{' '}
              Activo
            </label>
          </div>
        </div>
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium">Imágenes</label>
            <ImageUploader value={images} onChange={setImages} />
          </div>
          <div>
            <label className="block text-sm font-medium">Variantes (talles)</label>
            <VariantEditor value={variants as any} onChange={setVariants as any} sneakers={category === 'sneakers'} title={title} />
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4 md:p-6">
            <FitAdviceEditor value={fit} onChange={setFit} sneakers={category === 'sneakers'} disabled={!hasGuideColumn} />
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4 md:p-6">
            <SizeGuideEditor
              sizes={sizes}
              value={sizeGuide}
              onChange={setSizeGuide}
              kind={kind}
              waist={waistStyle(title)}
              description={description}
              onDescriptionChange={setDescription}
              columnMissing={!hasGuideColumn}
              unavailableMessage={
                category === 'sneakers'
                  ? 'Las zapatillas usan la tabla de talles de Nike: el talle argentino y los cm salen solos en la ficha.'
                  : 'Los accesorios no llevan guía de medidas.'
              }
            />
          </div>
        </div>
      </div>
      <div>
        <button className="rounded bg-black px-4 py-2 text-sm font-medium text-white">Guardar</button>
      </div>
    </form>
  );
}



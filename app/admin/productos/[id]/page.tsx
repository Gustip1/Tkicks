"use client";
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';
import { ImageUploader, UploadedImage } from '@/components/admin/ImageUploader';
import { VariantEditor } from '@/components/admin/VariantEditor';
import { ProductSales } from '@/components/admin/ProductSales';
import {
  SizeGuideEditor,
  INVALID_MEASURE,
  firstInvalidMeasure,
  SIZE_GUIDE_NOT_SAVED,
  guideAsDescriptionText,
  guideForSizes,
  isMissingSizeGuideColumn,
} from '@/components/admin/SizeGuideEditor';
import { extractFromDescription, garmentKind, parseSizeFit, parseSizeGuide, sizeGuideValue, waistStyle, type SizeFit, type SizeGuide } from '@/lib/sizeGuide';
import { FitAdviceEditor } from '@/components/admin/FitAdviceEditor';
import { Save, Trash2, ArrowLeft, Eye, Package } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Brand, HOODIE_TYPES, STREETWEAR_SUBCATEGORIES, StreetWearSubcategory, groupOf } from '@/types/db';
import { revalidateHome } from '@/lib/admin/revalidateHome';
import { ProfitPanel } from '@/components/admin/ProfitPanel';
import { CompetitorPrices } from '@/components/admin/CompetitorPrices';
import { effectivePrice } from '@/lib/pricing';
import { CostForm, EMPTY_COST_FORM, ProductCost, costError, costFormFrom, costsTableReady, loadProductCost, saveProductCost } from '@/lib/admin/productCosts';

export default function EditProductPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const supabase = createBrowserClient();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<'sneakers' | 'streetwear'>('sneakers');
  const [subcategory, setSubcategory] = useState<StreetWearSubcategory | ''>('');
  const [brand, setBrand] = useState('');
  const [brandOptions, setBrandOptions] = useState<Brand[]>([]);
  const [price, setPrice] = useState<number>(0);
  const [salePrice, setSalePrice] = useState<string>('');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<UploadedImage[]>([]);
  const [featuredSneakers, setFeaturedSneakers] = useState(false);
  const [featuredStreetwear, setFeaturedStreetwear] = useState(false);
  const [onSale, setOnSale] = useState(false);
  const [isNew, setIsNew] = useState<boolean>(false);
  const [active, setActive] = useState(true);
  const [variants, setVariants] = useState<any[]>([]);
  // Talles y stock como están guardados: las ventas se marcan sobre esto, no sobre lo que se está editando
  const [savedVariants, setSavedVariants] = useState<{ size: string; stock: number }[]>([]);
  // Cambia cuando una venta descuenta stock: el editor de talles se vuelve a armar con el número nuevo
  const [variantsVersion, setVariantsVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [sizeGuide, setSizeGuide] = useState<SizeGuide | null>(null);
  // Recomendación de calce: va en el mismo campo que las medidas (size_guide.fit)
  const [fit, setFit] = useState<SizeFit | null>(null);
  // Si la base todavía no tiene products.size_guide (falta la migración), el
  // producto se guarda igual, sin la guía
  const [hasGuideColumn, setHasGuideColumn] = useState(true);
  const [guideWarning, setGuideWarning] = useState<string | null>(null);
  // Costo y precio de mercado: el costo es obligatorio para guardar
  const [costForm, setCostForm] = useState<CostForm>(EMPTY_COST_FORM);
  const [costPrev, setCostPrev] = useState<ProductCost | null>(null);
  const [costErr, setCostErr] = useState<string | null>(null);
  const [costsReady, setCostsReady] = useState(true);

  // ¿Se tocaron talles o stock y todavía no se guardó?
  const variantsDirty = useMemo(() => {
    const norm = (list: any[]) => list.map((v) => `${String(v?.size ?? '').trim()}=${Number(v?.stock || 0)}`).sort().join('|');
    return norm(variants) !== norm(savedVariants);
  }, [variants, savedVariants]);

  const sizes = useMemo(
    () => variants.map((v: any) => String(v?.size ?? '').trim()).filter(Boolean),
    [variants]
  );
  const kind = garmentKind(category, category === 'streetwear' ? subcategory || null : null, title);

  // Viene de "Nuevo producto" y la guía no se pudo guardar (falta la migración)
  useEffect(() => {
    const url = new URL(window.location.href);
    const guideLost = url.searchParams.get('guia') === 'sin-guardar';
    const costLost = url.searchParams.get('costo') === 'sin-guardar';
    if (!guideLost && !costLost) return;
    if (guideLost) setGuideWarning(SIZE_GUIDE_NOT_SAVED);
    if (costLost) setError('El producto se creó, pero el costo no se pudo guardar. Cargalo de nuevo y guardá.');
    url.searchParams.delete('guia');
    url.searchParams.delete('costo');
    window.history.replaceState(null, '', url.pathname + url.search);
  }, []);

  useEffect(() => {
    supabase.from('brands').select('*').eq('active', true).order('name')
      .then(({ data }) => setBrandOptions((data || []) as Brand[]));
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data: p } = await supabase.from('products').select('*').eq('id', id).single();
      const { data: v } = await supabase.from('product_variants').select('*').eq('product_id', id);
      const ready = await costsTableReady(supabase);
      setCostsReady(ready);
      if (ready) {
        const c = await loadProductCost(supabase, id);
        setCostPrev(c);
        setCostForm(costFormFrom(c));
      }
      if (p) {
        setTitle(p.title);
        setSlug(p.slug);
        setCategory(p.category);
        setSubcategory(p.subcategory || '');
        setBrand(p.brand || '');
        setPrice(Number(p.price));
        setSalePrice(p.sale_price != null ? String(p.sale_price) : '');
        setDescription(p.description || '');
        setImages((p.images || []) as UploadedImage[]);
        setFeaturedSneakers(p.featured_sneakers);
        setFeaturedStreetwear(p.featured_streetwear);
        setOnSale(p.on_sale || false);
        setIsNew(!!p.is_new);
        setActive(p.active);
        setSizeGuide(parseSizeGuide(p.size_guide));
        setFit(parseSizeFit(p.size_guide));
        setHasGuideColumn('size_guide' in p);
      }
      setVariants((v || []) as any);
      setSavedVariants(((v || []) as any[]).map((x) => ({ size: String(x.size ?? ''), stock: Number(x.stock || 0) })));
      setLoading(false);
    })();
  }, [id, supabase]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setGuideWarning(null);
    // El costo es obligatorio: sin él no se sabe si el producto deja plata
    const badCost = costsReady ? costError(costForm) : null;
    setCostErr(badCost);
    if (badCost) {
      document.getElementById('product-cost')?.focus();
      return setError(badCost);
    }
    const badMeasure = firstInvalidMeasure();
    if (badMeasure) {
      badMeasure.focus();
      return setError(INVALID_MEASURE);
    }
    setSaving(true);
    
    try {
      const guide = guideForSizes(sizeGuide, sizes);
      const fields = {
        title,
        slug,
        category,
        subcategory: category === 'streetwear' && subcategory ? subcategory : null,
        brand: brand || null,
        price,
        sale_price: salePrice !== '' ? Number(salePrice) : null,
        description,
        images,
        featured_sneakers: featuredSneakers,
        featured_streetwear: featuredStreetwear,
        on_sale: onSale,
        is_new: isNew,
        active,
      };
      const update = (values: Record<string, unknown>) =>
        supabase.from('products').update(values).eq('id', id);

      let guideSaved = hasGuideColumn;
      let { error: pErr } = hasGuideColumn
        ? await update({ ...fields, size_guide: sizeGuideValue(guide, fit) })
        : await update(fields);

      // Falta la columna (no se corrió la migración): se guarda el resto igual.
      // Para que las medidas no se pierdan, si se habían sacado de la
      // descripción vuelven a quedar escritas ahí (la ficha también las lee de ahí).
      if (pErr && hasGuideColumn && isMissingSizeGuideColumn(pErr)) {
        setHasGuideColumn(false);
        guideSaved = false;
        const text = guideAsDescriptionText(guide, sizes);
        const restore = !!text && !extractFromDescription(description, sizes).guide;
        const nextDescription = restore ? `${description.trimEnd()}\n${text}` : description;
        ({ error: pErr } = await update({ ...fields, description: nextDescription }));
        if (!pErr && restore) setDescription(nextDescription);
        if (!pErr && guide) {
          setGuideWarning(
            restore ? `${SIZE_GUIDE_NOT_SAVED} Mientras tanto, las medidas quedaron escritas en la descripción.` : SIZE_GUIDE_NOT_SAVED
          );
        }
      }

      if (pErr) {
        setError(pErr.message);
        return;
      }

      if (costsReady) {
        const { error: cErr, saved } = await saveProductCost(supabase, id, costForm, costPrev);
        if (cErr) {
          setError(`El producto se guardó, pero el costo no: ${cErr}`);
          return;
        }
        setCostPrev(saved);
      }
      
      // Replace variants
      await supabase.from('product_variants').delete().eq('product_id', id);
      if (variants.length) {
        await supabase.from('product_variants').insert(
          variants.map((v: any) => ({ product_id: id, size: v.size, stock: Number(v.stock || 0) }))
        );
      }
      setSavedVariants(variants.map((v: any) => ({ size: String(v.size ?? ''), stock: Number(v.stock || 0) })));
      
      if (guideSaved || !guide) {
        setSuccess(true);
        setTimeout(() => setSuccess(false), 3000);
      }
      await revalidateHome();
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirm('¿Estás seguro de eliminar este producto? Esta acción no se puede deshacer.')) return;
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) return alert(error.message);
    await revalidateHome();
    router.push('/admin/productos');
  };

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <div className="flex flex-col items-center gap-4">
        <div className="w-10 h-10 border-3 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-gray-500 font-medium">Cargando producto...</p>
      </div>
    </div>
  );

  return (
    <form onSubmit={save} className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <Link 
            href="/admin/productos" 
            className="p-2 rounded-xl hover:bg-gray-100 transition-colors"
            aria-label="Volver"
          >
            <ArrowLeft className="w-5 h-5 text-gray-500" />
          </Link>
          <div>
            <h1 className="text-xl md:text-2xl font-semibold text-gray-900">Editar producto</h1>
            <p className="text-sm text-gray-500 hidden sm:block">Modifica los detalles del producto</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {slug && (
            <Link
              href={`/producto/${slug}`}
              target="_blank"
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors"
            >
              <Eye className="w-4 h-4" />
              <span className="sm:hidden md:inline">Ver producto</span>
            </Link>
          )}
          <button 
            type="button" 
            onClick={remove} 
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 text-red-600 text-sm font-medium hover:bg-red-100 transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span className="hidden sm:inline">Eliminar</span>
          </button>
        </div>
      </div>
      
      {/* Messages */}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
            <span className="text-red-600">!</span>
          </div>
          <p className="text-sm text-red-700">{error}</p>
        </div>
      )}
      
      {guideWarning && (
        <div role="alert" className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
            <span className="text-amber-700">!</span>
          </div>
          <p className="text-sm text-amber-900">{guideWarning}</p>
        </div>
      )}

      {success && (
        <div className="rounded-xl bg-green-50 border border-green-200 p-4 flex items-center gap-3 animate-fadeIn">
          <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center flex-shrink-0">
            <span className="text-green-600">✓</span>
          </div>
          <p className="text-sm text-green-700">Producto guardado correctamente</p>
        </div>
      )}
      
      {/* Main content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Left column - Details */}
        <div className="lg:col-span-3 space-y-6">
          {/* Basic info card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-6 space-y-4">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <Package className="w-5 h-5 text-gray-400" />
              Información básica
            </h2>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Título del producto</label>
              <input 
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent focus:bg-white transition-all" 
                value={title} 
                onChange={(e) => setTitle(e.target.value)} 
                placeholder="Ej: Nike Air Max 90"
                required
              />
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Slug (URL)</label>
                <input
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent focus:bg-white transition-all"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="nike-air-max-90"
                  required
                />
                <p className="mt-1 text-xs text-amber-600 font-medium">
                  ⚠️ Si cambiás esto, cualquier link que ya compartiste (WhatsApp, Instagram) deja de funcionar.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Precio (USD)</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">$</span>
                  <input
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-8 pr-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent focus:bg-white transition-all"
                    type="number"
                    min={0}
                    step="0.01"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Precio especial / Rebaja */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Precio especial / Rebaja (USD)
                <span className="ml-2 text-gray-400 font-normal text-xs">— dejar vacío si no hay rebaja</span>
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-red-400">$</span>
                <input
                  className="w-full rounded-xl border border-red-200 bg-red-50/40 pl-8 pr-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-red-400 focus:border-transparent focus:bg-white transition-all placeholder-gray-400"
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Ej: 89.99"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                />
              </div>
              {salePrice !== '' && Number(salePrice) > 0 && Number(salePrice) < price && (
                <p className="text-xs text-red-600 font-bold mt-1.5">
                  Se mostrará tachado ${price} → nuevo precio ${salePrice} USD · Ahorro: ${(price - Number(salePrice)).toFixed(2)}
                </p>
              )}
              {salePrice !== '' && Number(salePrice) >= price && (
                <p className="text-xs text-orange-500 font-bold mt-1.5">⚠ El precio especial debe ser menor al precio original</p>
              )}
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Categoría</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => { setCategory('sneakers'); setSubcategory(''); }}
                  className={cn(
                    "flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 text-sm font-medium transition-all",
                    category === 'sneakers' 
                      ? "border-primary bg-primary-light text-primary" 
                      : "border-gray-200 text-gray-600 hover:border-gray-300"
                  )}
                >
                  👟 Sneakers
                </button>
                <button
                  type="button"
                  onClick={() => setCategory('streetwear')}
                  className={cn(
                    "flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 text-sm font-medium transition-all",
                    category === 'streetwear' 
                      ? "border-primary bg-primary-light text-primary" 
                      : "border-gray-200 text-gray-600 hover:border-gray-300"
                  )}
                >
                  👕 Streetwear
                </button>
              </div>
            </div>

            {/* Subcategoría (solo para streetwear) */}
            {category === 'streetwear' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Subcategoría</label>
                <div className="grid grid-cols-3 gap-2">
                  {STREETWEAR_SUBCATEGORIES.map((sub) => (
                    <button
                      key={sub.value}
                      type="button"
                      onClick={() => setSubcategory(groupOf(subcategory) === sub.value ? '' : sub.value)}
                      className={cn(
                        "flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border-2 text-sm font-medium transition-all",
                        groupOf(subcategory) === sub.value
                          ? "border-primary bg-primary-light text-primary"
                          : "border-gray-200 text-gray-600 hover:border-gray-300"
                      )}
                    >
                      {sub.icon} {sub.label}
                    </button>
                  ))}
                </div>
                {/* Tipo dentro de Hoodies / Abrigos: ordena el catálogo y elige el dibujo de la guía de talles */}
                {groupOf(subcategory) === 'hoodies' && (
                  <div className="mt-3">
                    <p id="tipo-hoodie" className="mb-1.5 text-sm font-medium text-gray-700">Tipo</p>
                    <div role="radiogroup" aria-labelledby="tipo-hoodie" className="grid grid-cols-3 gap-2">
                      {HOODIE_TYPES.map((t) => (
                        <button
                          key={t.value}
                          type="button"
                          role="radio"
                          aria-checked={subcategory === t.value}
                          onClick={() => setSubcategory(t.value)}
                          className={cn(
                            "min-h-[44px] px-3 rounded-xl border-2 text-sm font-medium transition-all",
                            subcategory === t.value
                              ? "border-primary bg-primary-light text-primary"
                              : "border-gray-200 text-gray-600 hover:border-gray-300"
                          )}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {!subcategory && (
                  <p className="mt-1.5 text-xs text-amber-600">
                    Seleccioná una subcategoría para mejor organización
                  </p>
                )}
              </div>
            )}
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Marca</label>
              <select
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent focus:bg-white transition-all"
                value={brand}
                onChange={e => setBrand(e.target.value)}
              >
                <option value="">— Sin marca —</option>
                {brandOptions.map(b => <option key={b.id} value={b.slug}>{b.name}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Descripción</label>
              <textarea
                className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent focus:bg-white transition-all resize-none"
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe las características del producto..."
              />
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
            marketUpdatedAt={costPrev?.market_updated_at}
            onUsePrice={setPrice}
          />
          <CompetitorPrices
            title={title}
            myPriceUsd={effectivePrice(price, salePrice)}
            brand={brandOptions.find((b) => b.slug === brand)?.name ?? null}
            category={category}
            onUseAsMarket={(usd, note) => setCostForm((f) => ({ ...f, market: String(usd), marketNote: note }))}
          />
          
          {/* Variants card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Variantes (talles y stock)</h2>
            <VariantEditor key={variantsVersion} value={variants as any} onChange={setVariants as any} sneakers={category === 'sneakers'} title={title} />
          </div>

          {/* Marcar como vendido, talle por talle */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-6">
            <ProductSales
              product={{ id, title, price: Number(price), sale_price: salePrice !== '' ? Number(salePrice) : null }}
              variants={savedVariants}
              unsaved={variantsDirty}
              cost={costPrev ? Number(costPrev.cost_usd) : null}
              onSold={(sale) => {
                if (!sale.stock_discounted || !sale.size) return;
                // El stock ya bajó en la base: el formulario tiene que mostrar lo mismo,
                // para que un "Guardar" posterior no lo pise con el número viejo
                const less = (list: any[]) => list.map((v) => (String(v.size) === sale.size ? { ...v, stock: Math.max(0, Number(v.stock || 0) - 1) } : v));
                setVariants((list) => less(list));
                setSavedVariants((list) => less(list));
                setVariantsVersion((n) => n + 1);
              }}
            />
          </div>

          {/* Recomendación de talle */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-6">
            <FitAdviceEditor value={fit} onChange={setFit} sneakers={category === 'sneakers'} disabled={!hasGuideColumn} />
          </div>

          {/* Size guide card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-6">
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
        
        {/* Right column - Images & Settings */}
        <div className="lg:col-span-2 space-y-6">
          {/* Images card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Imágenes del producto</h2>
            <ImageUploader value={images} onChange={setImages} />
          </div>
          
          {/* Settings card */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-6 space-y-4">
            <h2 className="font-semibold text-gray-900">Visibilidad y destacados</h2>
            
            <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50 transition-colors">
              <input 
                type="checkbox" 
                checked={active} 
                onChange={(e) => setActive(e.target.checked)}
                className="w-5 h-5 rounded border-gray-300 text-primary focus:ring-primary"
              /> 
              <div>
                <p className="text-sm font-medium text-gray-900">Producto activo</p>
                <p className="text-xs text-gray-500">Visible en la tienda</p>
              </div>
            </label>
            
            <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50 transition-colors">
              <input 
                type="checkbox" 
                checked={onSale} 
                onChange={(e) => setOnSale(e.target.checked)}
                className="w-5 h-5 rounded border-gray-300 text-red-600 focus:ring-red-500"
              /> 
              <div>
                <p className="text-sm font-medium text-gray-900">🔥 En oferta</p>
                <p className="text-xs text-gray-500">Aparece en la sección de ofertas</p>
              </div>
            </label>
            
            <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50 transition-colors">
              <input 
                type="checkbox" 
                checked={featuredSneakers} 
                onChange={(e) => setFeaturedSneakers(e.target.checked)}
                className="w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              /> 
              <div>
                <p className="text-sm font-medium text-gray-900">👟 Destacado Sneakers</p>
                <p className="text-xs text-gray-500">Aparece en el carousel de sneakers</p>
              </div>
            </label>
            
            <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50 transition-colors">
              <input 
                type="checkbox" 
                checked={featuredStreetwear} 
                onChange={(e) => setFeaturedStreetwear(e.target.checked)}
                className="w-5 h-5 rounded border-gray-300 text-purple-600 focus:ring-purple-500"
              /> 
              <div>
                <p className="text-sm font-medium text-gray-900">👕 Destacado Streetwear</p>
                <p className="text-xs text-gray-500">Aparece en el carousel de streetwear</p>
              </div>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50 transition-colors">
              <input 
                type="checkbox" 
                checked={isNew} 
                onChange={(e) => setIsNew(e.target.checked)}
                className="w-5 h-5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
              /> 
              <div>
                <p className="text-sm font-medium text-gray-900">🆕 Nuevos ingresos</p>
                <p className="text-xs text-gray-500">
                  Controla si aparece o no en la sección de &quot;Nuevos ingresos&quot;.
                </p>
              </div>
            </label>
          </div>
        </div>
      </div>
      
      {/* Sticky save button (mobile) */}
      <div className="fixed bottom-0 left-0 right-0 p-4 bg-white border-t border-gray-200 md:hidden z-30">
        <button 
          type="submit"
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3.5 text-sm font-semibold text-white hover:bg-primary-hover transition-colors disabled:opacity-60"
        >
          {saving ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Guardando...
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              Guardar cambios
            </>
          )}
        </button>
      </div>
      
      {/* Desktop save button */}
      <div className="hidden md:flex justify-end pt-4 border-t border-gray-200">
        <button 
          type="submit"
          disabled={saving}
          className="flex items-center gap-2 rounded-xl bg-primary px-8 py-3 text-sm font-semibold text-white hover:bg-primary-hover transition-colors disabled:opacity-60"
        >
          {saving ? (
            <>
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Guardando...
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              Guardar cambios
            </>
          )}
        </button>
      </div>
      
      {/* Spacer for mobile sticky button */}
      <div className="h-20 md:hidden" />
    </form>
  );
}

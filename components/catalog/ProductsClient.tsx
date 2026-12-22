"use client";
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { createBrowserClient } from '@/lib/supabase/client';
import { Brand, HOODIE_TYPES, Product, STREETWEAR_SUBCATEGORIES, StreetWearSubcategory, subcategoriesOf } from '@/types/db';
import { ProductCard } from './ProductCard';
import { PillNav, type PillItem } from './PillNav';
import { CampaignBand } from '@/components/promo/Campaign';
import { CARD_COLUMNS, CATALOG_PAGE_SIZE } from '@/lib/catalog';
import { SlidersHorizontal, Grid3X3, LayoutGrid } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Skeleton con la misma silueta que ProductCard para evitar saltos de layout */
export function ProductGridSkeleton({ count = 8, large = false }: { count?: number; large?: boolean }) {
  return (
    <div className={cn('product-grid', large && 'product-grid--large')} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i}>
          <div className="store-media skeleton aspect-square w-full" />
          <div className="skeleton mt-3 h-3 w-1/4 rounded" />
          <div className="skeleton mt-2 h-4 w-4/5 rounded" />
          <div className="skeleton mt-2 h-3.5 w-1/2 rounded" />
          <div className="skeleton mt-2.5 h-4 w-2/5 rounded" />
          <div className="skeleton mt-1.5 h-3.5 w-3/5 rounded" />
        </div>
      ))}
    </div>
  );
}

function useDebouncedValue<T>(value: T, delayMs: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

const CATEGORY_TITLES = { sneakers: 'Sneakers', streetwear: 'Streetwear' } as const;

/** Las mismas en todo el catálogo: pasar de una a otra es siempre un toque */
const SECTIONS: PillItem[] = [
  { key: 'todo', label: 'Todo', href: '/productos' },
  { key: 'sneakers', label: 'Sneakers', href: '/productos?sneakers' },
  { key: 'streetwear', label: 'Streetwear', href: '/productos?streetwear' },
  ...STREETWEAR_SUBCATEGORIES.map((sub) => ({ key: sub.value, label: sub.label, href: `/productos?streetwear&sub=${sub.value}` })),
];

const subcategoryLabels: Record<string, string> = {
  remeras: 'Remeras',
  hoodies: 'Hoodies / Abrigos',
  sweaters: 'Sweaters',
  'zip-hoodies': 'Zip hoodies',
  pantalones: 'Pantalones',
  accesorios: 'Accesorios',
};

export function ProductsClient({
  category,
  subcategory,
  tipo,
  brand,
  initialProducts,
  initialHasMore,
  initialTotal,
}: {
  category?: 'sneakers' | 'streetwear';
  subcategory?: StreetWearSubcategory;
  /** Tipo dentro de Hoodies / Abrigos (hoodies, sweaters, zip-hoodies) */
  tipo?: StreetWearSubcategory;
  brand?: string;
  /** Primera tanda, armada en el servidor. Sin esto (búsquedas), la pide el navegador */
  initialProducts?: Product[];
  initialHasMore?: boolean;
  initialTotal?: number;
}) {
  const supabase = useRef(createBrowserClient());
  const searchParams = useSearchParams();
  const urlQuery = (searchParams.get('q') || '').trim();
  const [q, setQ] = useState(urlQuery);
  const dq = useDebouncedValue(q, 350);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(!initialProducts);
  const [products, setProducts] = useState<Product[]>(initialProducts ?? []);
  const [hasMore, setHasMore] = useState(initialHasMore ?? false);
  const [total, setTotal] = useState<number | null>(initialTotal ?? null);
  const skipFirstLoad = useRef(Boolean(initialProducts));
  const [availableSizes, setAvailableSizes] = useState<{ size: string; count: number }[]>([]);
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [availableBrands, setAvailableBrands] = useState<Brand[]>([]);
  const [selectedBrand, setSelectedBrand] = useState(brand || '');
  const [showFilters, setShowFilters] = useState(false);
  const [gridSize, setGridSize] = useState<'normal' | 'large'>('normal');
  // Los talles y marcas del filtro se piden al abrirlo: casi nadie lo abre y eran 3 consultas por visita
  const [filterOptions, setFilterOptions] = useState<'idle' | 'loading' | 'ready'>('idle');

  const pageSize = dq ? 24 : CATALOG_PAGE_SIZE;

  const title = useMemo(
    () => {
      if (brand) return brand.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      const sub = tipo ?? subcategory;
      if (sub && subcategoryLabels[sub]) return subcategoryLabels[sub];
      return category ? CATEGORY_TITLES[category] : 'Productos';
    },
    [category, subcategory, tipo, brand]
  );

  // Un grupo del menú puede juntar varias subcategorías (Hoodies / Abrigos)
  const subs = tipo ? [tipo] : subcategory ? subcategoriesOf(subcategory) : null;
  const filtersOn = selectedSizes.length + (selectedBrand && selectedBrand !== brand ? 1 : 0);
  const clearFilters = () => {
    setSelectedSizes([]);
    setSelectedBrand(brand || '');
  };

  const load = async (reset = true) => {
    setLoading(true);
    const from = reset ? 0 : (page + 1) * pageSize;
    const to = from + pageSize - 1;
    
    let variantIdsForQ: string[] = [];
    if (dq) {
      // Permite buscar por talle: "42", "talle 42", "M", "talle M"…
      const sizeToken = dq.replace(/^(talles?|sizes?|t)\s+/i, '').trim();
      const { data: vrows } = await supabase.current
        .from('product_variants')
        .select('product_id')
        // coincidencia exacta de talle (case-insensitive)
        .ilike('size', sizeToken);
      variantIdsForQ = Array.from(new Set((vrows || []).map((r: any) => r.product_id)));
    }

    let query = supabase.current
      .from('products')
      .select(CARD_COLUMNS, { count: 'exact' })
      .eq('active', true)
      .order('created_at', { ascending: false });
    
    if (category) query = query.eq('category', category);
    if (subs) query = query.in('subcategory', subs);
    if (selectedBrand) query = query.eq('brand', selectedBrand);

    if (dq) {
      const like = `%${dq}%`;
      const orParts = [`title.ilike.${like}`, `slug.ilike.${like}`, `brand.ilike.${like}`];
      if (variantIdsForQ.length > 0) {
        orParts.push(`id.in.(${variantIdsForQ.join(',')})`);
      }
      query = query.or(orParts.join(','));
    }
    
    if (selectedSizes.length > 0) {
      const { data: pidRows } = await supabase.current
        .from('product_variants')
        .select('product_id')
        .in('size', selectedSizes);
      const ids = Array.from(new Set((pidRows || []).map((r: any) => r.product_id)));
      if (ids.length === 0) {
        setProducts([]);
        setHasMore(false);
        setTotal(0);
        setLoading(false);
        return;
      }
      query = query.in('id', ids);
    }
    
    query = query.range(from, to);
    const { data, count } = await query;
    const list = (data || []) as unknown as Product[];
    setProducts((prev) => (reset ? list : [...prev, ...list]));
    setHasMore(((count || 0) > to + 1));
    setTotal(count ?? list.length);
    setLoading(false);
    if (!reset) setPage((p) => p + 1);
    else setPage(0);
  };

  useEffect(() => {
    setQ(urlQuery);
  }, [urlQuery]);

  const loadFilterOptions = async () => {
    setFilterOptions('loading');
    {
      let productIds: string[] = [];
      if (category) {
        let prodQuery = supabase.current
          .from('products')
          .select('id')
          .eq('category', category)
          .eq('active', true);
        if (subs) prodQuery = prodQuery.in('subcategory', subs);
        const { data: prod } = await prodQuery.limit(1000);
        productIds = (prod || []).map((p: any) => p.id);
      }

      let variantsQuery = supabase.current
        .from('product_variants')
        .select('size, product_id');
      if (productIds.length > 0) variantsQuery = variantsQuery.in('product_id', productIds);

      const { data: vars } = await variantsQuery;
      const counts = new Map<string, number>();
      (vars || []).forEach((v: any) => {
        const key = (v.size || '').toString();
        if (!key) return;
        counts.set(key, (counts.get(key) || 0) + 1);
      });

      let sizes = Array.from(counts.entries()).map(([size, count]) => ({ size, count }));

      if (category === 'sneakers') {
        const numeric = sizes.filter((s) => /^\d+(?:[.,]\d+)?$/.test(String(s.size)));
        sizes = numeric.sort(
          (a, b) =>
            parseFloat(String(a.size).replace(',', '.')) -
            parseFloat(String(b.size).replace(',', '.'))
        );
        setAvailableSizes(sizes);
      } else if (category === 'streetwear') {
        const order = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
        const textual = sizes
          .map((s) => ({ size: String(s.size).toUpperCase(), count: s.count }))
          .filter((s) => order.includes(s.size));
        textual.sort((a, b) => order.indexOf(a.size) - order.indexOf(b.size));
        setAvailableSizes(textual);
      } else {
        setAvailableSizes([]);
      }

      // Load brands for streetwear filter
      if (category === 'streetwear') {
        const { data: brandsData } = await supabase.current
          .from('brands')
          .select('*')
          .eq('active', true)
          .order('name');
        setAvailableBrands((brandsData || []) as Brand[]);
      } else {
        setAvailableBrands([]);
      }
    }
    setFilterOptions('ready');
  };

  useEffect(() => {
    if (skipFirstLoad.current) {
      skipFirstLoad.current = false;
      return;
    }
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, subcategory, tipo, dq, selectedSizes, selectedBrand]);

  return (
    <div className="bg-white pb-6">
      <h1 className={cn('text-gray-900 [overflow-wrap:anywhere]', dq ? 't-section' : 't-display')}>
        {dq ? `Resultados para “${dq}”` : title}
      </h1>

      {!brand && !dq && (
        <div className="mt-4 md:mt-5">
          <PillNav label="Categoría" items={SECTIONS} current={subcategory ?? category ?? 'todo'} />
        </div>
      )}

      {/* Tipos dentro de Hoodies / Abrigos: un nivel más abajo, solo texto */}
      {category === 'streetwear' && subcategory === 'hoodies' && (
        <nav aria-label="Tipo" className="-mx-4 mt-1.5 flex overflow-x-auto px-1.5 [scrollbar-width:none] md:-mx-2.5 md:px-0">
          {[{ value: undefined, label: 'Todos' }, ...HOODIE_TYPES].map((t) => {
            const on = tipo === t.value;
            return (
              <Link
                key={t.label}
                prefetch={false}
                href={t.value ? `/productos?streetwear&sub=hoodies&tipo=${t.value}` : '/productos?streetwear&sub=hoodies'}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-[44px] shrink-0 items-center px-2.5 text-[17px] tracking-[-0.022em] transition-colors duration-150',
                  on ? 'font-semibold text-[#1d1d1f]' : 'text-[#6e6e73] hover:text-[#1d1d1f]'
                )}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
      )}

      {/* Cuántos hay y filtrar por talle */}
      <div className={cn('flex items-center justify-between gap-4 md:mb-5 md:mt-4 md:min-h-[44px]', category ? 'mb-2.5 mt-2 min-h-[44px]' : 'mb-3 mt-3.5')}>
        <p className="t-caption text-gray-600 tabular-nums" aria-live="polite">
          {total !== null && total > 0 && `${total} ${total === 1 ? 'producto' : 'productos'}`}
        </p>
        <div className="flex items-center gap-3">
          {filtersOn > 0 && (
            <button type="button" onClick={clearFilters} className="inline-flex min-h-[44px] items-center px-1 text-[14px] tracking-[-0.016em] text-primary hover:underline">
              Limpiar
            </button>
          )}
          {category && (
            <button
              type="button"
              onClick={() => {
                setShowFilters(!showFilters);
                if (filterOptions === 'idle') void loadFilterOptions();
              }}
              aria-expanded={showFilters}
              aria-controls="catalog-filters"
              className="-mr-1 inline-flex min-h-[44px] items-center gap-1.5 px-1 text-[14px] font-semibold tracking-[-0.016em] text-[#1d1d1f] active:opacity-60 md:mr-0"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              Filtrar por talle{filtersOn > 0 && ` (${filtersOn})`}
            </button>
          )}
          {/* Con cuatro columnas se puede pasar a tres, más grandes. En el celular no
              cambiaba casi nada y ocupaba un renglón arriba de los productos */}
          <div className="hidden items-center gap-1 rounded-full bg-gray-100 p-1 xl:flex">
            {([['normal', 'Cuatro por fila', Grid3X3], ['large', 'Tres por fila', LayoutGrid]] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setGridSize(value)}
                aria-pressed={gridSize === value}
                aria-label={label}
                className={cn(
                  'rounded-full p-2 transition-colors duration-150',
                  gridSize === value ? 'bg-white text-gray-900' : 'text-gray-600 hover:text-gray-700'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filtros */}
      {showFilters && (
        <div id="catalog-filters" className="mb-5 space-y-5 rounded-[20px] bg-parchment p-4 animate-fadeIn md:p-6">
          {filterOptions !== 'ready' && <p className="t-caption text-gray-600" role="status">Cargando talles…</p>}
          {filterOptions === 'ready' && availableSizes.length === 0 && availableBrands.length === 0 && (
            <p className="t-caption text-gray-600">No hay talles para filtrar en esta sección.</p>
          )}
          {availableSizes.length > 0 && (
            <div>
              <p className="t-strong mb-2.5 text-[15px] text-gray-900">Talle</p>
              <div className="flex flex-wrap gap-2">
                {availableSizes.map(({ size }) => (
                  <button
                    key={size}
                    type="button"
                    aria-pressed={selectedSizes.includes(size)}
                    className="pill-apple min-w-[52px] !px-3.5 tabular-nums"
                    onClick={() => setSelectedSizes((prev) => (prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]))}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}
          {availableBrands.length > 0 && (
            <div>
              <p className="t-strong mb-2.5 text-[15px] text-gray-900">Marca</p>
              <div className="flex flex-wrap gap-2">
                {availableBrands.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={selectedBrand === b.slug}
                    className="pill-apple"
                    onClick={() => setSelectedBrand((prev) => (prev === b.slug ? '' : b.slug))}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cargando: la silueta real de la grilla */}
      {loading && products.length === 0 && <ProductGridSkeleton count={8} large={gridSize === 'large'} />}

      {/* Sin resultados: siempre con una salida */}
      {!loading && products.length === 0 && (
        <div className="py-14 text-center md:py-20">
          <h2 className="t-tagline text-gray-900">{dq ? 'No encontramos nada con esa búsqueda' : 'No hay productos con estos filtros'}</h2>
          <p className="t-body mx-auto mt-2 max-w-[34ch] text-gray-600">
            {dq ? 'Probá con la marca, el modelo o el talle. Si no está, lo podés encargar.' : 'Probá con otro talle o mirá todo el catálogo.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            {filtersOn > 0 ? (
              <button type="button" onClick={clearFilters} className="btn-apple">
                Limpiar filtros
              </button>
            ) : (
              <Link prefetch={false} href="/productos" className="btn-apple">
                Ver todo el catálogo
              </Link>
            )}
            {dq && (
              <Link prefetch={false} href="/encargos" className="btn-apple-ghost">
                Hacer un encargo
              </Link>
            )}
          </div>
        </div>
      )}

      <div className={cn('product-grid', gridSize === 'large' && 'product-grid--large')}>
        {products.map((p, idx) => (
          <Fragment key={p.id}>
            <div data-reveal="card">
              <ProductCard product={p} size={gridSize} priority={idx < 2} />
            </div>
            {idx === 5 && <CampaignBand products={products.length} />}
          </Fragment>
        ))}
      </div>

      {hasMore && (
        <div className="flex justify-center pt-10">
          <button type="button" className="btn-apple min-w-[220px] disabled:opacity-60" disabled={loading} onClick={() => load(false)}>
            {loading ? 'Cargando…' : 'Ver más productos'}
          </button>
        </div>
      )}
    </div>
  );
}

import { Fragment } from 'react';
import Link from 'next/link';
import { Product, groupOf } from '@/types/db';
import { PillNav } from '@/components/catalog/PillNav';
import { ProductCard } from '@/components/catalog/ProductCard';
import { CampaignBand } from '@/components/promo/Campaign';
import { CARD_COLUMNS, publicDb } from '@/lib/catalog';

// El stock tiene que ser el real: sin esto Next guarda las respuestas de la base (ver la ficha)
export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export const metadata = {
  title: 'Nuevos ingresos | Tkicks',
  description: 'Lo último que llegó a Tkicks: sneakers y streetwear 100% originales, con envío gratis a todo el país.',
};

const FILTERS = [
  { key: 'remeras', label: 'Remeras' },
  { key: 'hoodies', label: 'Hoodies' },
  { key: 'pantalones', label: 'Pantalones' },
  { key: 'sneakers', label: 'Sneakers' },
] as const;

type FilterKey = (typeof FILTERS)[number]['key'];

const inFilter = (p: Product, key: FilterKey) => (key === 'sneakers' ? p.category === 'sneakers' : groupOf(p.subcategory) === key);

/**
 * Nuevos ingresos. Es la página a la que llega el anuncio pago (nov 2026: casi la
 * mitad de las visitas), y el 95% se iba a los 4 segundos sin abrir nada. Arriba
 * van solo el título y las categorías, para que los productos aparezcan
 * enseguida. Por qué comprar acá (envío gratis, cuotas, originales) lo dice la
 * franja negra de arriba y se repite en el banner que corta la grilla.
 */
export default async function NuevosIngresosPage({ searchParams }: { searchParams: { [k: string]: string | string[] | undefined } }) {
  const { data } = await publicDb()
    .from('products')
    .select(CARD_COLUMNS)
    .eq('active', true)
    .eq('is_new', true)
    .order('created_at', { ascending: false });

  const all = (data ?? []) as unknown as Product[];
  // Solo las categorías que tienen algo nuevo: un filtro que da vacío es una salida
  const filters = FILTERS.filter((f) => all.some((p) => inFilter(p, f.key)));
  const cat = filters.find((f) => f.key === searchParams?.cat)?.key;
  const products = cat ? all.filter((p) => inFilter(p, cat)) : all;

  return (
    <div className="pb-8">
      <h1 className="t-display text-gray-900">Nuevos ingresos</h1>

      {filters.length > 1 && (
        <div className="mt-4 md:mt-5">
          <PillNav
            label="Categoría"
            current={cat ?? 'todo'}
            items={[
              { key: 'todo', label: 'Todo', href: '/nuevos-ingresos' },
              ...filters.map((f) => ({ key: f.key, label: f.label, href: `/nuevos-ingresos?cat=${f.key}` })),
            ]}
          />
        </div>
      )}

      {products.length === 0 ? (
        <div className="py-16 text-center">
          <p className="t-tagline text-gray-900">Todavía no hay productos nuevos</p>
          <p className="t-body mt-2 text-gray-600">Mientras tanto, mirá todo lo que hay a la venta.</p>
          <Link href="/productos" className="btn-apple mt-6">
            Ver catálogo
          </Link>
        </div>
      ) : (
        <div className="product-grid mt-5 md:mt-8">
          {products.map((product, idx) => (
            <Fragment key={product.id}>
              <ProductCard product={product} priority={idx < 2} />
              {idx === 5 && <CampaignBand products={products.length} />}
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

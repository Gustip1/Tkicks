"use client";
import { Product } from '@/types/db';
import { Fragment } from 'react';
import { ProductCard } from './ProductCard';
import { CampaignBand } from '@/components/promo/Campaign';

export function OfertasClient({ products }: { products: Product[] }) {
  return (
    <div className="-mt-3 md:-mt-8">
      {/* Presentación en blanco, como el hero de apple.com: titular directo y una línea gris */}
      <section className="bleed tile-light text-center">
        <div className="tile-inner pt-7 pb-0 md:pt-16 md:pb-6">
          <h1 className="t-hero">Ofertas</h1>
          {products.length > 0 && (
            <p className="t-caption md:text-[21px] md:leading-[1.19] mt-3 text-[#6e6e73]">
              {products.length} {products.length === 1 ? 'producto rebajado' : 'productos rebajados'} ahora
            </p>
          )}
        </div>
      </section>

      <div className="pt-6 md:pt-10">
      {/* Contenido */}
      {products.length === 0 ? (
        <div className="py-16 text-center">
          <p className="t-tagline text-gray-900">No hay ofertas en este momento.</p>
          <p className="t-body mt-2 text-gray-600">Las rebajas entran y salen rápido. Mientras tanto, mirá lo último que llegó.</p>
          <a href="/nuevos-ingresos" className="btn-apple mt-6">Ver nuevos ingresos</a>
        </div>
      ) : (
        <div>
          {/* Grid de productos — misma grilla que el catálogo para que las
              imágenes ocupen el mismo espacio en toda la web */}
          <div className="product-grid">
            {products.map((p, idx) => (
              <Fragment key={p.id}>
                <ProductCard product={p} priority={idx < 2} />
                {idx === 5 && <CampaignBand products={products.length} />}
              </Fragment>
            ))}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}


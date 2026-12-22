"use client";
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createBrowserClient } from '@/lib/supabase/client';
import { Product } from '@/types/db';
import { ProductCard } from '@/components/catalog/ProductCard';

/**
 * "También te puede gustar" al pie de la ficha.
 *
 * Por qué: la ficha era un callejón sin salida — terminaba en los sellos de
 * confianza. Quien no se convencía con ESE producto no tenía a dónde seguir y
 * se iba. Según las analíticas, llegar a una ficha duplica la permanencia
 * (48s vs 20s), así que encadenar fichas es lo que más suma para retener.
 *
 * Prioriza productos de la misma marca y completa con la misma categoría.
 */
export function RelatedProducts({
  productId,
  category,
  brand,
}: {
  productId: string;
  category: string;
  brand?: string | null;
}) {
  const [items, setItems] = useState<Product[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createBrowserClient();
      const base = () => supabase
        .from('products')
        .select('*, product_variants(stock,size)')
        .eq('active', true)
        .neq('id', productId)
        .order('created_at', { ascending: false });

      const [sameBrand, sameCategory] = await Promise.all([
        brand ? base().eq('brand', brand).limit(8) : Promise.resolve({ data: [] as unknown[] }),
        base().eq('category', category).limit(12),
      ]);

      // Misma marca primero; se completa con la categoría, sin repetir
      const seen = new Set<string>();
      const merged: Product[] = [];
      [...(sameBrand.data ?? []), ...(sameCategory.data ?? [])].forEach((p: any) => {
        if (seen.has(p.id)) return;
        seen.add(p.id);
        merged.push(p as Product);
      });

      if (!cancelled) setItems(merged.slice(0, 8));
    })();
    return () => { cancelled = true; };
  }, [productId, category, brand]);

  if (items.length === 0) return null;

  return (
    <section className="mt-10 border-t border-[#d6d6d6] pt-8 md:mt-16 md:pt-12" aria-labelledby="related-title">
      <div className="mb-5 flex items-baseline justify-between gap-4 md:mb-8">
        <h2 id="related-title" className="t-section text-gray-900">
          También te puede gustar
        </h2>
        <Link prefetch={false} href={`/productos?${category}`} className="link-apple shrink-0">
          Ver todo
        </Link>
      </div>

      <div className="product-grid">
        {items.map((p) => (
          <div key={p.id} data-reveal="card">
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </section>
  );
}

import type { MetadataRoute } from 'next';
import { createServerSupabase } from '@/lib/supabase/server';
import { SITE_URL } from '@/lib/site';
import { getRaffleTeaser } from '@/lib/raffles/server';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.from('products').select('slug').eq('active', true).limit(500);
  const base = SITE_URL;
  const raffle = await getRaffleTeaser();
  const items = (data || []).map((p) => ({ url: `${base}/producto/${p.slug}` }));
  return [
    { url: `${base}/` },
    { url: `${base}/productos?sneakers` },
    { url: `${base}/productos?streetwear` },
    { url: `${base}/encargos` },
    { url: `${base}/nosotros` },
    { url: `${base}/sorteo` },
    ...(raffle ? [{ url: `${base}/rifas` }, { url: `${base}/rifas/${raffle.slug}` }] : []),
    { url: `${base}/terminos` },
    { url: `${base}/privacidad` },
    ...items
  ];
}



import type { Metadata } from 'next';
import { AuctionList } from '@/components/subastas/AuctionList';
import { AuctionPolicyTrigger } from '@/components/subastas/AuctionPolicy';
import { RuleList } from '@/components/subastas/RuleList';
import { listOpenAuctions } from '@/lib/auctions/server';
import { GENERAL_RULES } from '@/lib/auctions/shared';

export const dynamic = 'force-dynamic';
export const fetchCache = 'force-no-store';

export const metadata: Metadata = {
  title: 'Subastas | Tkicks',
  description: 'Subastas de sneakers y streetwear originales. Ofrecés en pesos y gana la puja más alta cuando el reloj llega a cero.',
  alternates: { canonical: '/subastas' },
};

export default async function SubastasPage() {
  const auctions = await listOpenAuctions().catch((e: Error) => {
    console.error('[SUBASTAS] No se pudieron listar:', e.message);
    return null;
  });

  return (
    <div className="pb-12 pt-3 md:pt-0">
      <h1 className="t-display text-gray-900">Subastas</h1>
      <p className="mt-2 max-w-[46ch] text-[17px] leading-[1.4] tracking-[-0.022em] text-gray-600">Vos decís cuánto pagás. Cuando el reloj llega a cero, se lo lleva la puja más alta.</p>

      <div className="mt-6 md:mt-9">
        <AuctionList initial={auctions} serverNow={Date.now()} />
      </div>

      <section className="pt-12 md:pt-20" aria-labelledby="como-funciona">
        <h2 id="como-funciona" className="t-section text-gray-900">
          Cómo funciona
        </h2>
        <div className="mt-4 md:mt-6">
          <RuleList rules={GENERAL_RULES} />
        </div>
        <p className="mt-5 text-[15px] leading-[1.43] text-gray-600 md:text-[17px]">
          Pujar es un compromiso de compra. <AuctionPolicyTrigger className="hit-44 text-primary underline underline-offset-2" label="Leer las bases" />
        </p>
      </section>
    </div>
  );
}

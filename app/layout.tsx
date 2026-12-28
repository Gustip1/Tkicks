import './globals.css';
import type { Metadata, Viewport } from 'next';
import { ReactNode, Suspense } from 'react';
import { cn } from '@/lib/utils';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { Footer } from '@/components/layout/Footer';
import { CartDrawer } from '@/components/cart/CartDrawer';
import { RouteTransitions } from '@/components/RouteTransitions';
import { DolarRateProvider } from '@/components/DolarRateProvider';
import { InstallmentsPromoProvider } from '@/components/InstallmentsPromoProvider';
import { getInstallmentsPromo } from '@/lib/installmentsPromo';
import { getPageDollarRate } from '@/lib/pageDollarRate';
import { getRaffleTeaser } from '@/lib/raffles/server';
import { ComingSoonProvider } from '@/components/ComingSoonProvider';
import { ProductViewsProvider } from '@/components/ProductViewsProvider';
import { AnalyticsProvider } from '@/components/AnalyticsProvider';
import { GiveawayClue } from '@/components/giveaway/GiveawayClue';
import { PromoModal } from '@/components/promo/PromoModal';
import { CouponPopup } from '@/components/promo/CouponPopup';
import { AccountNoticeProvider } from '@/components/announcement/AccountNoticeProvider';
import { AccountNoticeModal } from '@/components/announcement/AccountNoticeModal';
import { WhatsAppFab } from '@/components/layout/WhatsAppFab';
import { HideOnAdmin } from '@/components/layout/HideOnAdmin';
import { RevealObserver } from '@/components/RevealObserver';
import { NavProgress } from '@/components/NavProgress';
import { ProductPreview } from '@/components/ProductPreview';
import { WebVitalsReporter } from '@/components/WebVitalsReporter';
import { MetaPixel } from '@/components/MetaPixel';
import { ContactRescue } from '@/components/contact/ContactRescue';
import { TouchFeedback } from '@/components/TouchFeedback';
import { StaleDeployReload } from '@/components/StaleDeployReload';
import { SITE_URL } from '@/lib/site';
import { SiteMain } from '@/components/layout/SiteMain';

// Auto-hospedadas por Next (sin @import ni round-trip a fonts.googleapis.com,
// que antes bloqueaba el render ~500-600ms en cada carga).
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  // Blanco, como la barra de navegación: en iPhone la barra de estado se funde
  // con el menú (era negro de cuando el menú era oscuro y quedaba una franja)
  themeColor: '#ffffff',
  interactiveWidget: 'resizes-content'
};

export const metadata: Metadata = {
  // Con la base, la imagen para compartir (app/opengraph-image.png) y el ícono
  // (app/icon.png) salen con la dirección completa. Antes el link de la web
  // pegado en WhatsApp o Instagram no mostraba imagen, y la pestaña no tenía ícono.
  metadataBase: new URL(SITE_URL),
  title: 'Tkicks - Sneakers & Streetwear',
  description: 'Tu destino exclusivo para Sneakers y Streetwear 100% originales en San Juan, Argentina.',
  keywords: ['sneakers', 'streetwear', 'zapatillas', 'ropa urbana', 'original', 'san juan'],
  openGraph: {
    title: 'Tkicks - Sneakers & Streetwear',
    description: 'Tu destino exclusivo para Sneakers y Streetwear 100% originales',
    type: 'website',
    siteName: 'Tkicks',
    locale: 'es_AR'
  },
  twitter: { card: 'summary_large_image' }
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // La promo y el dólar ya vienen en el HTML: los precios en pesos y las cuotas no esperan al JavaScript
  const [installmentsPromo, dollarRate, raffle] = await Promise.all([getInstallmentsPromo(), getPageDollarRate(), getRaffleTeaser()]);
  const showRaffles = raffle !== null;

  return (
    <html lang="es" suppressHydrationWarning>
      <body className={cn('min-h-screen bg-white text-gray-900 antialiased font-sans font-normal')}>
        {/* Píxel de Meta: visita, ficha vista, carrito, checkout y compra (lib/analytics/metaPixel.ts) */}
        <MetaPixel />
        {/* Sin la imagen de respaldo para quien no tiene JavaScript: el navegador la pedía
            igual y cada visita le llegaba a Meta dos veces (también las de robots) */}
        
        <DolarRateProvider initial={dollarRate}>
          <AccountNoticeProvider>
          <InstallmentsPromoProvider initial={installmentsPromo}>
            <ComingSoonProvider>
            <ProductViewsProvider>
            <AnalyticsProvider>
              {/* Para quien navega con teclado: saltea el menú y va directo al contenido */}
              <a
                href="#contenido"
                className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-white focus:px-5 focus:py-3 focus:text-[15px] focus:text-gray-900 focus:shadow-lg"
              >
                Saltar al contenido
              </a>
              <Header showRaffles={showRaffles} />
              <Sidebar showRaffles={showRaffles} />
              <SiteMain>
                <RouteTransitions>{children}</RouteTransitions>
                <GiveawayClue />
              </SiteMain>
              {/* La ficha que se está abriendo, mientras el servidor la arma */}
              <ProductPreview />
              <HideOnAdmin>
                <Footer showRaffles={showRaffles} />
                <CartDrawer />
                <AccountNoticeModal />
                <PromoModal />
                <CouponPopup />
                <ContactRescue />
              </HideOnAdmin>
              <WhatsAppFab />
              <RevealObserver />
              {/* useSearchParams necesita su propio límite de Suspense */}
              <Suspense fallback={null}>
                <NavProgress />
              </Suspense>
              <TouchFeedback />
              <StaleDeployReload />
              <WebVitalsReporter />
            </AnalyticsProvider>
            </ProductViewsProvider>
            </ComingSoonProvider>
          </InstallmentsPromoProvider>
          </AccountNoticeProvider>
        </DolarRateProvider>
      </body>
    </html>
  );
}

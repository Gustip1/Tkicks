import calco from '@/public/marca/logo-calco-filo.svg';
import { cn } from '@/lib/utils';

/** Lo que los popups bajan antes de abrir (useCampaignArt) */
export const CAMPAIGN_ART_SRC = calco.src;

/**
 * La imagen de los popups: el logo de Tkicks como un calco, en grande. Con
 * `figure`, el número de la promo va gigante y el calco pegado encima. Sin fotos
 * de productos (pedido del dueño, dic 2026): el popup muestra la marca.
 */
export function CampaignArt({ figure, className, children }: { figure?: string; className?: string; /** Lo que va escrito sobre la imagen */ children?: React.ReactNode }) {
  return (
    <div className={cn('promo-art', className)}>
      {figure && (
        <span className="promo-art-figure" aria-hidden>
          {figure}
        </span>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={calco.src} alt="Tkicks" width={calco.width} height={calco.height} className="promo-art-logo" />
      {children}
    </div>
  );
}

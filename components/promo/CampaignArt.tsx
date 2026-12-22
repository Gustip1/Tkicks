import agua from '@/public/campana/zapatilla-agua.webp';
import recorte from '@/public/campana/zapatilla-agua-recorte.webp';
import { cn } from '@/lib/utils';

/** Las capas de la foto: los popups las bajan antes de abrir (useCampaignArt) */
export const CAMPAIGN_ART_FILES = [agua.src, recorte.src];

/**
 * La imagen de los popups: la portada de zapatillas de la tienda. Con `figure`,
 * el número de la promo va gigante metido en la foto, por detrás de la zapatilla.
 *
 * Son tres capas: la foto entera, el número y la misma foto con solo la
 * zapatilla recortada. Las dos fotos miden igual y llevan el mismo encuadre
 * (`promo-art-layer`), por eso calzan a cualquier tamaño: si se cambia una, hay
 * que cambiar la otra. Va con un número de una cifra: con dos, la zapatilla
 * tapa la segunda y no se lee.
 */
export function CampaignArt({ figure, className, children }: { figure?: string; className?: string; /** Lo que va escrito sobre la foto */ children?: React.ReactNode }) {
  return (
    <div className={cn('promo-art', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={agua.src} alt="" className="promo-art-layer" />
      {figure && (
        <>
          <span className="promo-art-figure" aria-hidden>
            {figure}
          </span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={recorte.src} alt="" className="promo-art-layer" />
        </>
      )}
      {children}
    </div>
  );
}

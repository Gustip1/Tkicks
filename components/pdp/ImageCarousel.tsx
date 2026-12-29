"use client";
import { useEffect, useRef, useState, useCallback, type ReactNode } from 'react';
import type PhotoSwipeType from 'photoswipe';
import 'photoswipe/style.css';
import useEmblaCarousel from 'embla-carousel-react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, ZoomIn } from 'lucide-react';
import { ProductImage } from '@/types/db';
import { cn } from '@/lib/utils';

/** Lado de las fotos de producto tal como se guardan (lib/images/normalize.ts, que corre en el servidor) */
const IMAGE_SIZE = 1400;

export function ImageCarousel({
  images,
  badge,
  action,
  placeholder,
  frameClassName = 'aspect-[4/5]',
}: {
  images: ProductImage[];
  /** Sello sobre la foto, arriba a la izquierda */
  badge?: ReactNode;
  /** Botón sobre la foto, arriba a la derecha */
  action?: ReactNode;
  /** Miniatura que el navegador ya tiene (viene de la tarjeta): se ve mientras baja la foto grande */
  placeholder?: string | null;
  /** Forma del marco. En la ficha es 4:5; en las subastas, cuadrado, para que el marcador quede más arriba */
  frameClassName?: string;
}) {
  const [ref, api] = useEmblaCarousel({ loop: true, align: 'start' });
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [firstLoaded, setFirstLoaded] = useState(false);
  const holding = Boolean(placeholder) && !firstLoaded;

  const onSelect = useCallback(() => {
    if (!api) return;
    setSelectedIndex(api.selectedScrollSnap());
  }, [api]);

  useEffect(() => {
    if (!api) return;
    onSelect();
    api.on('select', onSelect);
    api.on('reInit', onSelect);
    
    return () => {
      api.off('select', onSelect);
      api.off('reInit', onSelect);
    };
  }, [api, onSelect]);

  // ── Ampliar: la foto a pantalla completa, con zoom de dos dedos (PhotoSwipe) ──
  // La librería se baja recién al primer toque: no pesa en la carga de la ficha.
  const listRef = useRef<HTMLUListElement>(null);
  const zoomRef = useRef<PhotoSwipeType | null>(null);
  const opening = useRef(false);

  /** La foto grande de cada slide, tal como está en la página */
  const slideImage = useCallback(
    (index: number) => listRef.current?.querySelector<HTMLImageElement>(`[data-slide="${index}"] img[data-main]`) ?? null,
    []
  );

  const openZoom = useCallback(
    async (index: number) => {
      if (opening.current || zoomRef.current) return;
      opening.current = true;
      try {
        const { default: PhotoSwipe } = await import('photoswipe');
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const pswp = new PhotoSwipe({
          dataSource: images.map((img, i) => {
            // Las fotos se guardan cuadradas de 1400px; si esta ya cargó y es otra, se usa su medida real
            const el = slideImage(i);
            const loaded = el && el.complete && el.naturalWidth > 0;
            const ratio = loaded ? el.naturalHeight / el.naturalWidth : 1;
            return { src: img.url, width: IMAGE_SIZE, height: Math.round(IMAGE_SIZE * ratio), alt: img.alt || `Imagen ${i + 1}` };
          }),
          index,
          loop: images.length > 1,
          bgOpacity: 1,
          showHideAnimationType: reduced ? 'fade' : 'zoom',
          showAnimationDuration: reduced ? 150 : 280,
          hideAnimationDuration: reduced ? 150 : 240,
          easing: 'cubic-bezier(0.23, 1, 0.32, 1)',
          // Los niveles son relativos a lo que entra en pantalla (no a los píxeles de la foto):
          // el doble toque acerca 2,5 veces y con dos dedos se llega a 5
          initialZoomLevel: 'fit',
          secondaryZoomLevel: (zoom) => zoom.fit * 2.5,
          maxZoomLevel: (zoom) => zoom.fit * 5,
          padding: { top: 56, bottom: 24, left: 0, right: 0 },
          closeTitle: 'Cerrar',
          zoomTitle: 'Acercar',
          arrowPrevTitle: 'Foto anterior',
          arrowNextTitle: 'Foto siguiente',
          errorMsg: 'No pudimos cargar esta foto.',
          indexIndicatorSep: ' / ',
          mainClass: 'pswp--tkicks',
        });

        // Sale desde la foto de la página y vuelve a ella. La foto no llena su marco
        // (4:5 con la foto cuadrada adentro): se calcula dónde está de verdad.
        pswp.addFilter('thumbEl', (thumb, _data, i) => slideImage(i) ?? (thumb as HTMLElement));
        pswp.addFilter('placeholderSrc', (src, content) => {
          const el = slideImage(content.index);
          return el && el.complete && el.naturalWidth > 0 ? el.currentSrc || src : src;
        });
        pswp.addFilter('thumbBounds', (bounds, data, i) => {
          const el = slideImage(i);
          if (!el) return bounds as NonNullable<typeof bounds>;
          const r = el.getBoundingClientRect();
          const ratio = (Number(data.width) || 1) / (Number(data.height) || 1);
          let w = r.width;
          let h = w / ratio;
          if (h > r.height) {
            h = r.height;
            w = h * ratio;
          }
          return { x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2, w };
        });

        // Una foto vieja que no es cuadrada: al cargar se corrige su proporción
        pswp.on('loadComplete', ({ content, slide }) => {
          const el = content.element;
          if (!(el instanceof HTMLImageElement) || !el.naturalWidth) return;
          const height = Math.round((IMAGE_SIZE * el.naturalHeight) / el.naturalWidth);
          if (Math.abs(height - content.height) < 2) return;
          content.height = height;
          content.data.height = height;
          slide.height = height;
          slide.resize();
        });

        // El carrusel de abajo acompaña: al cerrar, la foto vuelve a su lugar
        pswp.on('change', () => api?.scrollTo(pswp.currIndex, true));
        pswp.on('destroy', () => {
          zoomRef.current = null;
        });

        zoomRef.current = pswp;
        pswp.init();
      } catch {
        // Sin la librería (sin conexión justo al tocar) la ficha sigue igual
      } finally {
        opening.current = false;
      }
    },
    [api, images, slideImage]
  );

  // Si se cambia de página con la foto abierta, no queda encima de la otra
  useEffect(() => () => zoomRef.current?.destroy(), []);

  const scrollPrev = () => api?.scrollPrev();
  const scrollNext = () => api?.scrollNext();

  if (!images || images.length === 0) return null;

  return (
    <div className="space-y-2 md:space-y-4">
      {/* Main image carousel */}
      <div className="pdp-hero-frame relative group rounded-2xl overflow-hidden bg-gray-100">
        {badge && <div className="pointer-events-none absolute left-3 top-3 z-10">{badge}</div>}
        {action && <div className="absolute right-3 top-3 z-10">{action}</div>}
        <div className="overflow-hidden" ref={ref} aria-roledescription="carousel">
          <ul className="flex" ref={listRef}>
            {images.map((img, idx) => (
              <li
                key={img.url}
                data-slide={idx}
                className="min-w-0 shrink-0 grow-0 basis-full cursor-zoom-in"
                // Un toque amplía. Si fue un arrastre, el carrusel cancela el click y esto no corre
                onClick={() => openZoom(idx)}
              >
                {/* El gris va en el slide: el carrusel mueve la lista con transform (capa propia),
                    y el mix-blend de la foto sólo se funde con el fondo de esa capa. También es el
                    lugar mientras carga: la foto no se oculta hasta que corre el JS. */}
                <div className={cn('relative w-full overflow-hidden bg-parchment', frameClassName)}>
                  {idx === 0 && holding && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={placeholder!}
                      alt=""
                      aria-hidden
                      className="absolute inset-0 h-full w-full object-contain mix-blend-multiply"
                    />
                  )}
                  <Image 
                    src={img.url} 
                    alt={img.alt || `Imagen ${idx + 1}`} 
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    quality={85}
                    priority={idx === 0}
                    data-main
                    onLoad={idx === 0 ? () => setFirstLoaded(true) : undefined}
                    onError={idx === 0 ? () => setFirstLoaded(true) : undefined}
                    // Solo al llegar desde una tarjeta: la miniatura ocupa el lugar hasta que
                    // carga la grande. En la carga directa la foto nunca arranca oculta.
                    className={cn('object-contain mix-blend-multiply', idx === 0 && holding && 'opacity-0')}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
        
        {/* Navigation arrows - always visible on mobile, hover on desktop */}
        {images.length > 1 && (
          <>
            <button
              onClick={scrollPrev}
              className="hit-44 absolute left-2 md:left-4 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center w-8 h-8 md:w-12 md:h-12 rounded-full bg-[rgba(210,210,215,0.64)] text-black/60 backdrop-blur-xl transition-[transform,background-color] duration-200 hover:bg-[rgba(223,223,227,0.8)] active:scale-95"
              aria-label="Imagen anterior"
            >
              <ChevronLeft className="h-4 w-4 md:h-6 md:w-6 text-gray-900" strokeWidth={2.5} />
            </button>
            <button
              onClick={scrollNext}
              className="hit-44 absolute right-2 md:right-4 top-1/2 -translate-y-1/2 z-10 flex items-center justify-center w-8 h-8 md:w-12 md:h-12 rounded-full bg-[rgba(210,210,215,0.64)] text-black/60 backdrop-blur-xl transition-[transform,background-color] duration-200 hover:bg-[rgba(223,223,227,0.8)] active:scale-95"
              aria-label="Siguiente imagen"
            >
              <ChevronRight className="h-4 w-4 md:h-6 md:w-6 text-gray-900" strokeWidth={2.5} />
            </button>
          </>
        )}

        {/* Ampliar: el toque sobre la foto hace lo mismo; el botón lo deja a la vista */}
        <button
          type="button"
          onClick={() => openZoom(selectedIndex)}
          className="absolute bottom-1 left-1 md:bottom-3 md:left-3 z-10 flex h-11 w-11 items-center justify-center"
          aria-label="Ampliar la foto"
        >
          <span className="flex h-8 w-8 md:h-10 md:w-10 items-center justify-center rounded-full bg-[rgba(210,210,215,0.64)] text-gray-900 backdrop-blur-xl transition-transform duration-150 ease-[var(--ease-out)] active:scale-95">
            <ZoomIn className="h-4 w-4 md:h-5 md:w-5" strokeWidth={2.25} aria-hidden />
          </span>
        </button>

        {/* Image counter badge */}
        {images.length > 1 && (
          <div className="absolute bottom-2 right-2 md:bottom-4 md:right-4 z-10 px-2 py-1 md:px-3 md:py-1.5 rounded-full bg-black/75 text-white text-xs md:text-sm font-medium backdrop-blur-sm">
            {selectedIndex + 1} / {images.length}
          </div>
        )}
      </div>
      
      {/* Dots de navegación — sólo móvil (las miniaturas quedan para tablet+) */}
      {images.length > 1 && (
        <div className="flex md:hidden items-center justify-center gap-1.5">
          {images.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Ir a la imagen ${idx + 1}`}
              onClick={() => api?.scrollTo(idx)}
              className={cn(
                // La zona de toque crece hacia arriba y abajo: a los costados están los otros puntos
                "relative h-1.5 rounded-full transition-[width,background-color] duration-300 ease-[var(--ease-out)] before:absolute before:-inset-x-[3px] before:-inset-y-[19px] before:content-['']",
                selectedIndex === idx ? 'w-5 bg-gray-900' : 'w-1.5 bg-gray-300 hover:bg-gray-400'
              )}
            />
          ))}
        </div>
      )}

      {/* Thumbnail navigation - oculto en móvil, visible en tablet+ */}
      {images.length > 1 && (
        <div className="hidden md:flex gap-2 md:gap-3 overflow-x-auto pb-2 scrollbar-hide">
          {images.map((img, idx) => (
            <button
              key={idx}
              className={cn(
                "relative shrink-0 w-16 h-16 md:w-20 md:h-20 rounded-md overflow-hidden border transition-[opacity,box-shadow] duration-200",
                selectedIndex === idx 
                  ? 'ring-2 ring-primary-hover ring-offset-2 border-transparent' 
                  : 'border-gray-200 opacity-60 hover:opacity-100 hover:border-gray-400'
              )}
              aria-label={`Ver imagen ${idx + 1}`}
              onClick={() => api?.scrollTo(idx)}
            >
              <img
                src={img.url}
                alt={img.alt || `Miniatura ${idx + 1}`}
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

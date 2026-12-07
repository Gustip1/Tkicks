"use client";
import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { useProductNav, samePath, type ProductPreviewData } from '@/store/productNav';

/**
 * Apertura instantánea de la ficha.
 *
 * La ficha se genera en el servidor en cada visita (por el stock), así que con
 * datos móviles entre el toque y la página pasaban uno o dos segundos con la
 * grilla quieta. Al tocar una tarjeta se muestra en el momento una vista previa
 * con lo que la tarjeta ya tiene (foto, nombre, precio) y el resto en gris;
 * cuando llega la ficha real ocupa su lugar (components/ProductPreview.tsx).
 *
 * Donde el navegador lo permite (View Transitions: Chrome, Safari 18+), la foto
 * viaja desde la tarjeta hasta su lugar en la ficha. En el resto, un fundido.
 */

type VTDocument = Document & {
  startViewTransition?: (cb: () => void) => { finished: Promise<void> };
};

export function canViewTransition(): boolean {
  if (typeof document === 'undefined') return false;
  if (typeof (document as VTDocument).startViewTransition !== 'function') return false;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

let turn = 0;

/** Corre `update` dentro de una transición del navegador y limpia las marcas al terminar */
export function runViewTransition(phase: 'open' | 'handoff', update: () => void) {
  const html = document.documentElement;
  const mine = ++turn;
  html.dataset.vt = phase;
  const done = () => {
    // Si arrancó otra transición, las marcas ya son de ella
    if (mine !== turn) return;
    delete html.dataset.vt;
    delete html.dataset.previewHandoff;
  };
  try {
    const t = (document as VTDocument).startViewTransition!(update);
    t.finished.then(done, done);
  } catch {
    update();
    done();
  }
}

/**
 * Va en el `onClick` del link de la tarjeta. No cancela el evento: la
 * navegación de Next sigue su curso; esto solo dibuja mientras tanto.
 */
export function openProductPreview(
  e: MouseEvent<HTMLElement>,
  data: ProductPreviewData,
  /** El marco de la foto en la tarjeta: desde ahí sale la foto */
  media: HTMLElement | null,
) {
  // Abrir en otra pestaña, o un toque que otro ya canceló: no hay nada que anticipar
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (samePath(window.location.pathname, data.href)) return;

  // La foto que ya se ve en la tarjeta, tal cual la bajó el navegador; si justo
  // se está volviendo a pedir, la miniatura (que ya está en la memoria del navegador)
  const img = media?.querySelector('img');
  const image = (img && img.complete && img.naturalWidth > 0 ? img.currentSrc : '') || data.image;
  const preview = { ...data, image };

  const html = document.documentElement;
  const show = () => {
    html.dataset.previewOpen = '';
    useProductNav.getState().open(preview);
  };

  if (!media || !image || !canViewTransition()) {
    show();
    return;
  }

  media.style.setProperty('view-transition-name', 'product-photo');
  runViewTransition('open', () => {
    media.style.removeProperty('view-transition-name');
    // La ficha ya estaba en memoria y llegó antes que la vista previa:
    // la foto viaja directo a la ficha real
    if (samePath(window.location.pathname, data.href)) {
      html.dataset.previewHandoff = '';
      return;
    }
    flushSync(show);
  });
}

/** Cierra la vista previa sin transición (se canceló la navegación o tardó demasiado) */
export function dismissProductPreview() {
  delete document.documentElement.dataset.previewOpen;
  useProductNav.getState().clear();
}

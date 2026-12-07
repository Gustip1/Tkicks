import { create } from 'zustand';

/** Lo que la tarjeta ya sabe del producto: alcanza para abrir la ficha sin esperar al servidor */
export interface ProductPreviewData {
  /** Ruta de la ficha, `/producto/<slug>` */
  href: string;
  slug: string;
  title: string;
  category: string;
  /** Foto que la tarjeta ya tiene cargada (la miniatura) */
  image: string | null;
  /** Cuántas fotos tiene: con más de una, la ficha lleva los puntos debajo */
  photos: number;
  eyebrow: string;
  eyebrowTone: 'muted' | 'new' | 'sale';
  price: number;
  /** Precio de lista cuando está en oferta */
  listPrice: number | null;
}

interface ProductNavState {
  /** Ficha que se está abriendo: se muestra su vista previa hasta que llega la página */
  pending: ProductPreviewData | null;
  open: (p: ProductPreviewData) => void;
  clear: () => void;
}

export const useProductNav = create<ProductNavState>()((set) => ({
  pending: null,
  open: (pending) => set({ pending }),
  clear: () => set({ pending: null }),
}));

/** Misma ruta aunque una venga codificada (acentos, espacios) y la otra no */
export function samePath(a: string, b: string): boolean {
  const norm = (p: string) => {
    try {
      return decodeURIComponent(p).replace(/\/+$/, '').toLowerCase();
    } catch {
      return p.replace(/\/+$/, '').toLowerCase();
    }
  };
  return norm(a) === norm(b);
}

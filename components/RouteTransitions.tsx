"use client";
import { usePathname } from 'next/navigation';
import { ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { useProductNav, samePath } from '@/store/productNav';

/**
 * Entrada suave al cambiar de página.
 *
 * Antes usaba framer-motion con `initial={{ opacity: 0 }}`: el servidor
 * mandaba TODA la página invisible y recién aparecía cuando el JavaScript
 * terminaba de cargar. Con datos móviles eran ~7 segundos de pantalla en
 * blanco, y si el JS fallaba quedaba en blanco hasta recargar.
 *
 * Ahora es una animación de CSS (`page-enter`) que solo se aplica al navegar
 * dentro de la web, nunca en la primera carga: el contenido se ve apenas llega
 * el HTML, con o sin JavaScript.
 */
export function RouteTransitions({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const firstPath = useRef(pathname);
  const navigated = useRef(false);
  if (pathname !== firstPath.current) navigated.current = true;

  // En el panel no hay entrada ni `key` por página: con el `key` se desmontaba
  // el panel entero en cada cambio de sección (el menú volvía arriba, las
  // campanas volvían a consultar) y, mientras duraba la animación, lo que va
  // fijo a la pantalla se movía con el contenido.
  const inAdmin = pathname.startsWith('/admin');

  // La ficha que se abre desde una tarjeta ya está en pantalla como vista previa
  // (components/ProductPreview.tsx): no vuelve a entrar. Se decide una vez por
  // página, para que la clase no cambie después y dispare la animación tarde.
  const decided = useRef<{ path: string; enter: boolean } | null>(null);
  if (decided.current?.path !== pathname) {
    const pending = useProductNav.getState().pending;
    decided.current = {
      path: pathname,
      enter: navigated.current && !(pending && samePath(pending.href, pathname)),
    };
  }

  // Next vuelve arriba solo si el comienzo de la página nueva no está a la vista.
  // Con la anterior apenas bajada (menos que la barra y la franja) la nueva
  // aparecía corrida esos píxeles, con la franja tapada. Al volver atrás no se toca.
  const poppedAt = useRef(0);
  useEffect(() => {
    const onPop = () => {
      poppedAt.current = Date.now();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useLayoutEffect(() => {
    if (!navigated.current || inAdmin || window.location.hash || Date.now() - poppedAt.current < 3000) return;
    if (window.scrollY > 0 && window.scrollY < 200) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, inAdmin]);

  return (
    <div key={inAdmin ? 'admin' : pathname} className={!inAdmin && decided.current.enter ? 'page-enter' : undefined}>
      {children}
    </div>
  );
}

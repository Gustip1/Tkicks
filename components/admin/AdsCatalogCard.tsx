"use client";
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { SITE_URL } from '@/lib/site';
import { META_PIXEL_ID } from '@/lib/analytics/metaPixel';

/**
 * Lo que hace falta para anunciar productos (no solo reels) en Instagram y
 * Facebook: el píxel, que ya está en la web, y el catálogo, que Meta lee de
 * /catalogo.xml. La dirección se carga una sola vez en Meta; acá está para
 * copiarla, con los pasos.
 */
const FEED_URL = `${SITE_URL}/catalogo.xml`;

export function AdsCatalogCard() {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(FEED_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* la dirección está a la vista: se puede copiar a mano */
    }
  };

  return (
    <div className="bg-white shadow-sm rounded-lg p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-4">Catálogo para anuncios</h2>
      <p className="text-sm text-gray-500 mb-4 max-w-lg">
        Con esta dirección Meta arma el catálogo de la tienda y podés anunciar los productos en Instagram y Facebook, con su foto, nombre y precio. Se actualiza sola: si cambiás
        un precio o se agota un talle, el anuncio cambia también.
      </p>

      <div className="flex max-w-lg flex-col gap-2 sm:flex-row">
        <a href={FEED_URL} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate rounded-md border border-gray-300 bg-gray-50 px-3 py-2.5 font-mono text-sm text-gray-900">
          {FEED_URL}
        </a>
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-md bg-gray-900 px-4 text-sm font-medium text-white transition-opacity active:opacity-70"
        >
          {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
          <span aria-live="polite">{copied ? 'Copiada' : 'Copiar'}</span>
        </button>
      </div>

      <ol className="mt-5 max-w-lg list-decimal space-y-1.5 pl-5 text-sm text-gray-600">
        <li>Entrá a Meta → Administrador de comercio (business.facebook.com/commerce) y creá un catálogo de tipo «Comercio electrónico».</li>
        <li>En el catálogo: Orígenes de datos → Lista de datos → Lista programada, y pegá la dirección de arriba. Moneda: dólar estadounidense (USD). Actualización: cada hora.</li>
        <li>
          En Configuración del catálogo → Orígenes de eventos, conectá el píxel <span className="font-mono text-gray-900">{META_PIXEL_ID}</span>, que ya está en la web.
        </li>
        <li>Al crear un anuncio elegí el objetivo «Ventas» y activá «Catálogo»: Meta muestra a cada persona los productos que miró o parecidos.</li>
      </ol>
      <p className="mt-4 max-w-lg text-xs text-gray-500">
        El catálogo lleva los productos activos. Los agotados figuran como «sin stock» y Meta deja de mostrarlos sola. Los precios van en dólares, como en la tienda.
      </p>
    </div>
  );
}

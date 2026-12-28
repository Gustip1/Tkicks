import Link from 'next/link';
import { INSTAGRAM_URL } from '@/lib/accountNotice';
import { PromoText } from '@/components/promo/PromoText';

const TIKTOK_URL = 'https://www.tiktok.com/@tkicks.sj';
const WHATSAPP_URL = 'https://api.whatsapp.com/send?phone=5492644802994';

/** En el celular cada link es un renglón de 44px (el dedo le erraba a los de 16); en escritorio, la letra chica de apple.com */
const LINK = 'flex min-h-[44px] items-center text-[14px] hover:underline hover:text-gray-900 md:inline md:min-h-0 md:text-[12px]';
const TITLE = 'mb-1 text-[14px] font-semibold text-gray-900 md:mb-2.5 md:text-[12px]';

export function Footer({ showRaffles = false }: { showRaffles?: boolean }) {
  const year = new Date().getFullYear();

  const columns: { title: string; links: { label: string; href: string; external?: boolean }[] }[] = [
    {
      title: 'Tienda',
      links: [
        { label: 'Nuevos ingresos', href: '/nuevos-ingresos' },
        { label: 'Sneakers', href: '/productos?sneakers' },
        { label: 'Streetwear', href: '/productos?streetwear' },
        { label: 'Ofertas', href: '/ofertas' },
        { label: 'Subastas', href: '/subastas' },
        ...(showRaffles ? [{ label: 'Rifas', href: '/rifas' }] : []),
      ],
    },
    {
      title: 'Servicios',
      links: [
        { label: 'Encargos', href: '/encargos' },
        { label: 'Cómo comprar', href: '/#como-comprar' },
        { label: 'Preguntas frecuentes', href: '/#preguntas' },
        { label: 'Seguí tu pedido', href: '/track' },
        { label: 'WhatsApp', href: WHATSAPP_URL, external: true },
      ],
    },
    {
      title: 'Tkicks',
      links: [
        { label: 'Nosotros', href: '/nosotros' },
        { label: 'Instagram', href: INSTAGRAM_URL, external: true },
        { label: 'TikTok', href: TIKTOK_URL, external: true },
      ],
    },
  ];

  // Footer de apple.com: franja parchment, letra de 12px, notas legales arriba,
  // columnas de links en el medio y el copyright abajo. Sin tarjetas ni íconos.
  return (
    <footer className="bg-parchment text-gray-600 t-fine">
      <div className="max-w-[1024px] mx-auto px-4 md:px-[22px] pt-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="space-y-2.5 pb-4 border-b border-gray-300/70 text-gray-600 leading-[1.4]">
          <p>
            Todos los productos son 100% originales y se venden con su comprobante de compra. Las ventas son
            finales (Final Sale): los productos exclusivos no tienen cambio ni devolución, y los encargos no se
            pueden cancelar ni reembolsar. Más detalle en los{' '}
            <Link href="/terminos" className="underline hover:text-gray-900">
              Términos y condiciones
            </Link>
            .
          </p>
          <p>
            Envío gratis a todo el país. Los precios se publican en dólares y se convierten a pesos al tipo de cambio
            oficial del día.{' '}
            <PromoText
              on="Con tarjeta de crédito, 1 pago y 3 cuotas no tienen recargo; 6 cuotas tienen 20%."
              off="Con tarjeta de crédito, 1 pago no tiene recargo; 3 cuotas tienen 10% y 6 cuotas, 20%."
            />
          </p>
        </div>

        <nav aria-label="Pie de página" className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-5 pt-6 pb-5 md:gap-y-7 md:py-7">
          {columns.map((col) => (
            <div key={col.title}>
              <h3 className={TITLE}>{col.title}</h3>
              <ul className="md:space-y-2">
                {col.links.map((l) => (
                  <li key={l.label}>
                    {l.external ? (
                      <a href={l.href} target="_blank" rel="noreferrer" className={LINK}>
                        {l.label}
                      </a>
                    ) : (
                      <Link href={l.href} className={LINK}>
                        {l.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h3 className={TITLE}>Showroom</h3>
            <p className="text-[14px] leading-[1.6] max-md:pt-2 md:text-[12px]">
              San Juan, Argentina
              <br />
              Visitas con cita previa
            </p>
          </div>
        </nav>

        {/* En el celular deja libre la esquina del botón de WhatsApp, que tapaba los links legales */}
        <div className="pt-4 pr-[72px] md:pr-0 border-t border-gray-300/70 flex flex-col md:flex-row md:items-center md:justify-between gap-2 text-gray-600">
          <p>Copyright © {year} Tkicks. Todos los derechos reservados.</p>
          {/* Links legales en la última línea, como en apple.com */}
          <ul className="flex flex-wrap items-center gap-x-4 md:gap-y-2">
            <li>
              <Link href="/terminos" className="inline-flex min-h-[44px] items-center hover:underline hover:text-gray-900 md:min-h-0">
                Términos y condiciones
              </Link>
            </li>
            <li>
              <Link href="/privacidad" className="inline-flex min-h-[44px] items-center hover:underline hover:text-gray-900 md:min-h-0">
                Política de privacidad
              </Link>
            </li>
            <li className="hidden md:list-item">Argentina</li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

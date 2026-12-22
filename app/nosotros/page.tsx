import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Instagram } from 'lucide-react';
import { GiveawayInlinePriceClue } from '@/components/giveaway/GiveawayClue';
import { getInstagramPosts } from '@/lib/instagram';
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from '@/lib/accountNotice';

export const metadata: Metadata = {
  title: 'Nosotros | Tkicks',
  description:
    'Conocé Tkicks: el reseller de sneakers y streetwear originales en San Juan. Nuestra historia, cómo trabajamos y dónde encontrarnos.',
};

// El feed de Instagram se renueva cada hora (y al guardar el token en el admin)
export const revalidate = 3600;

const TIKTOK_URL = 'https://www.tiktok.com/@tkicks.sj';
const WHATSAPP_URL = 'https://api.whatsapp.com/send?phone=5492644802994';

const FACTS = [
  { k: '2025', v: 'Arrancamos en San Juan' },
  { k: '100%', v: 'Original, sin excepciones' },
  { k: 'Gratis', v: 'El envío a todo el país' },
  { k: 'Showroom', v: 'Con cita previa' },
];

const VALUES = [
  { title: 'Autenticidad', desc: 'Cada par, 100% original.' },
  { title: 'Curaduría', desc: 'Solo lo que vale la pena.' },
  { title: 'Local', desc: 'Showroom en San Juan.' },
  { title: 'Comunidad', desc: 'Tkicks Fam, real.' },
];

const OFFER = [
  { title: 'Autenticidad garantizada', desc: 'Cada par y cada prenda pasa por control antes de salir. Si tenés dudas, te mostramos todo antes.' },
  { title: 'Envío gratis a todo el país', desc: 'Con seguimiento hasta tu casa. Si estás en San Juan, te invitamos al showroom.' },
  { title: 'Drops curados', desc: 'Traemos solo lo que vale la pena, sin rellenar el catálogo con cualquier cosa.' },
  { title: 'Comunidad real', desc: 'Somos una crew, no un carrito. Outfits, rifas y contenido con la gente que ya compra acá.' },
  { title: 'Asesoramiento 1 a 1', desc: 'Te ayudamos con talles, combinaciones y ocasión. Sin presión de venta.' },
  { title: 'Detrás de escena', desc: 'Cada lanzamiento con video, unboxing y stories. Todo se ve en nuestras redes.' },
];

export default async function NosotrosPage() {
  const feed = await getInstagramPosts(9);

  return (
    // Las franjas se apilan pegadas hasta el pie, como en la portada
    <div className="-my-3 md:-my-8">
      {/* Quiénes somos */}
      <section className="bleed tile-light">
        <div className="tile-inner pb-12 pt-9 md:pb-[90px] md:pt-[80px]">
          <div className="mx-auto max-w-[1100px]">
            <GiveawayInlinePriceClue clueId="/nosotros" label="Nosotros" position={4} digit="0" />
            <h1 className="t-hero max-w-[15ch]">Cultura urbana, hecha en San&nbsp;Juan</h1>
            <p className="mt-5 max-w-[40em] text-[17px] leading-[1.47] tracking-[-0.022em] text-gray-600 md:mt-7 md:text-[21px] md:leading-[1.43]">
              Somos <span className="font-semibold text-gray-900">Tkicks</span>, el único reseller de la provincia enfocado
              100% en sneakers y streetwear <span className="font-semibold text-gray-900">originales</span>. Traemos el hype
              real a San Juan, con curaduría, honestidad y una comunidad que vive esta cultura todos los días.
            </p>
            <div className="mt-7 flex flex-wrap gap-3 md:mt-9">
              <Link href="/productos" className="btn-apple">
                Ver catálogo
              </Link>
              <a href={INSTAGRAM_URL} target="_blank" rel="noreferrer" className="btn-apple-ghost">
                <Instagram className="h-4 w-4" aria-hidden />
                {INSTAGRAM_HANDLE}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Lo esencial, en cuatro datos */}
      <section className="bleed tile-parchment py-9 md:py-14" aria-label="Tkicks en cuatro datos">
        <div className="tile-inner">
          <dl className="mx-auto grid max-w-[1100px] grid-cols-2 gap-x-5 gap-y-7 md:grid-cols-4">
            {FACTS.map((f) => (
              <div key={f.k} className="flex flex-col-reverse justify-end">
                <dt className="mt-1.5 text-[15px] leading-[1.35] tracking-[-0.016em] text-gray-600">{f.v}</dt>
                <dd className="text-[30px] font-semibold leading-none tracking-[-0.03em] text-gray-900 md:text-[44px]">{f.k}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* La historia */}
      <section className="bleed tile tile-light" aria-labelledby="historia-title">
        <div className="tile-inner">
          <div className="mx-auto grid max-w-[1100px] gap-9 md:grid-cols-[1.1fr_1fr] md:items-center md:gap-16">
            <div>
              <h2 id="historia-title" className="t-section max-w-[20ch]">
                Empezó con una idea simple: que el hype también viva acá
              </h2>
              <div className="mt-5 space-y-4 t-body text-gray-600">
                <p>
                  Arranqué Tkicks porque en San Juan no había un lugar serio para conseguir producto auténtico sin depender
                  de viajes o encargos eternos. Quería un espacio donde comprar un par no fuera una lotería: que cada pieza
                  que salga de acá tenga historia, procedencia y respaldo.
                </p>
                <p>
                  Hoy seguimos con la misma idea:{' '}
                  <span className="font-semibold text-gray-900">drops curados, producto auténtico</span> y una comunidad que
                  comparte esta cultura.
                </p>
                <p className="font-semibold text-gray-900">Gustavo, fundador de Tkicks</p>
              </div>
            </div>

            <dl className="divide-y divide-[#d6d6d6] border-y border-[#d6d6d6]">
              {VALUES.map(({ title, desc }) => (
                <div key={title} className="flex items-baseline justify-between gap-6 py-4">
                  <dt className="t-strong text-gray-900">{title}</dt>
                  <dd className="text-right text-[15px] leading-[1.35] tracking-[-0.016em] text-gray-600">{desc}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Cómo trabajamos */}
      <section className="bleed tile tile-parchment" aria-labelledby="trabajo-title">
        <div className="tile-inner">
          <div className="mx-auto max-w-[1100px]">
            <h2 id="trabajo-title" className="t-section max-w-[18ch]">
              No somos otro reseller, somos el tuyo
            </h2>
            <ul className="mt-7 grid gap-x-10 border-b border-[#d6d6d6] sm:grid-cols-2 md:mt-11 md:gap-y-8 md:border-0 lg:grid-cols-3">
              {OFFER.map(({ title, desc }) => (
                <li key={title} className="border-t border-[#d6d6d6] py-4 md:pb-0 md:pt-5">
                  <h3 className="t-tagline text-gray-900">{title}</h3>
                  <p className="mt-1.5 max-w-[42ch] text-[15px] leading-[1.43] tracking-[-0.016em] text-gray-600">{desc}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Redes */}
      <section className="bleed tile tile-light" aria-labelledby="redes-title">
        <div className="tile-inner">
          <div className="mx-auto max-w-[1100px]">
            <h2 id="redes-title" className="t-section">
              Seguinos
            </h2>
            <div className="mt-6 grid gap-2.5 md:mt-9 md:grid-cols-2 md:gap-5">
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-[172px] flex-col justify-between rounded-[22px] bg-parchment p-6 text-gray-900 transition-transform duration-150 active:scale-[0.985] md:min-h-[240px] md:rounded-[28px] md:p-8"
              >
                <span>
                  <span className="block text-[28px] font-semibold leading-tight tracking-[-0.025em] md:text-[40px]">{INSTAGRAM_HANDLE}</span>
                  <span className="mt-2 block max-w-[36ch] text-[15px] leading-[1.43] tracking-[-0.016em] text-gray-600 md:text-[17px]">
                    Nuestra cuenta oficial: los drops, el stock del día y los unboxings.
                  </span>
                </span>
                <span className="link-apple mt-5 t-body">Seguir en Instagram</span>
              </a>
              <a
                href={TIKTOK_URL}
                target="_blank"
                rel="noreferrer"
                className="tile-dark flex min-h-[172px] flex-col justify-between rounded-[22px] !bg-black p-6 transition-transform duration-150 active:scale-[0.985] md:min-h-[240px] md:rounded-[28px] md:p-8"
              >
                <span>
                  <span className="block text-[28px] font-semibold leading-tight tracking-[-0.025em] md:text-[40px]">@tkicks.sj</span>
                  <span className="mt-2 block max-w-[36ch] text-[15px] leading-[1.43] tracking-[-0.016em] text-[#a1a1a6] md:text-[17px]">
                    Videos cortos, unboxings y el detrás de escena del showroom.
                  </span>
                </span>
                <span className="link-apple mt-5 t-body">Seguir en TikTok</span>
              </a>
            </div>

            {/* Los últimos posteos, solo si la cuenta está conectada desde el admin */}
            {feed.length > 0 && (
              <ul className="mt-2.5 grid grid-cols-3 gap-2.5 md:mt-5 md:gap-5">
                {feed.map((item) => (
                  <li key={item.id}>
                    <a
                      href={item.permalink}
                      target="_blank"
                      rel="noreferrer"
                      className="relative block aspect-square overflow-hidden rounded-[14px] bg-parchment md:rounded-[28px]"
                    >
                      <Image
                        src={item.imageUrl}
                        alt={item.caption?.slice(0, 80) || `Posteo de ${INSTAGRAM_HANDLE}`}
                        fill
                        sizes="(max-width: 767px) 33vw, 360px"
                        className="object-cover"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Cierre */}
      <section className="bleed tile tile-parchment" aria-labelledby="veni-title">
        <div className="tile-inner text-center">
          <h2 id="veni-title" className="t-section mx-auto max-w-[20ch]">
            Vení, probate un par y llevate lo que buscabas
          </h2>
          <p className="mx-auto mt-4 max-w-[34em] t-body text-gray-600">
            Te esperamos en el showroom o coordinamos por WhatsApp. Siempre hay alguien del otro lado para ayudarte.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/productos" className="btn-apple">
              Ver catálogo
            </Link>
            <a href={WHATSAPP_URL} target="_blank" rel="noreferrer" className="btn-apple-ghost">
              Escribinos por WhatsApp
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

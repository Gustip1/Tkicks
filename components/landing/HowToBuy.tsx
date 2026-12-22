"use client";
import Link from 'next/link';
import { HowToBuyContent, DEFAULT_HOW_TO_BUY_CONTENT, installmentsText } from '@/lib/homeContent';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';

export function HowToBuy({ content = DEFAULT_HOW_TO_BUY_CONTENT }: { content?: HowToBuyContent }) {
  const { active: promoOn } = useInstallmentsPromo();
  const steps = content.steps.length > 0 ? content.steps : DEFAULT_HOW_TO_BUY_CONTENT.steps;
  const whatsappHref = `https://api.whatsapp.com/send?phone=${content.whatsappNumber}&text=${encodeURIComponent(content.whatsappMessage)}`;

  return (
    <section id="como-comprar" className="bleed tile tile-light scroll-mt-16" aria-labelledby="how-to-buy-title">
      <div className="tile-inner">
        <h2 id="how-to-buy-title" className="mb-6 t-section text-center md:mb-12">
          Cómo comprar
        </h2>

        <ol className="mx-auto grid max-w-[1100px] grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-5">
          {steps.map((step, i) => (
            <li key={i} data-reveal="" className="flex flex-col gap-2 rounded-[22px] bg-parchment p-6 md:gap-3 md:rounded-[28px] md:p-8">
              <h3 className="t-tagline">
                {i + 1}. {step.title}
              </h3>
              <p className="t-body text-gray-600">{installmentsText(step.desc, promoOn)}</p>
            </li>
          ))}
        </ol>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3 md:mt-10">
          <Link href="/productos" className="btn-apple">
            Ver catálogo
          </Link>
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="btn-apple-ghost">
            Consultar por WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}

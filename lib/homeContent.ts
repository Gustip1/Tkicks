/**
 * Tipos y valores por defecto del contenido editable del home (hero, cómo comprar,
 * social proof, banner promocional). Vive fuera de los componentes "use client"
 * para poder importarse tanto desde el server component (app/page.tsx) como
 * desde las páginas de admin sin cruzar el boundary cliente/servidor de RSC.
 */

export interface HeroContent {
  badge: string;
  headlinePre: string;
  headlineHighlight: string;
  headlinePost: string;
  subtitlePre: string;
  subtitleBold: string;
  subtitlePost: string;
  ctaPrimaryLabel: string;
  ctaPrimaryHref: string;
  ctaSecondaryLabel: string;
  ctaSecondaryHref: string;
  trustPill1: string;
  trustPill2: string;
}

export const DEFAULT_HERO_CONTENT: HeroContent = {
  badge: 'Stock exclusivo · San Juan',
  headlinePre: 'Sneakers ',
  headlineHighlight: '& Streetwear',
  headlinePost: ' originales.',
  subtitlePre: 'Selección curada de lo que está de moda. ',
  subtitleBold: '100% originales',
  subtitlePost: ', envíos a todo el país.',
  ctaPrimaryLabel: 'Ver catálogo',
  ctaPrimaryHref: '/productos',
  ctaSecondaryLabel: 'Ofertas',
  ctaSecondaryHref: '/ofertas',
  trustPill1: 'Originales garantizados',
  trustPill2: 'Envíos a todo el país',
};

export interface HowToBuyStep {
  title: string;
  desc: string;
  icon: string;
}

export interface HowToBuyContent {
  steps: HowToBuyStep[];
  whatsappNumber: string;
  whatsappMessage: string;
}

export const DEFAULT_HOW_TO_BUY_CONTENT: HowToBuyContent = {
  steps: [
    {
      title: 'Elegís tu producto',
      desc: 'Navegá el catálogo, seleccioná el modelo y el talle que querés.',
      icon: '👟',
    },
    {
      title: 'Pagás con el método que prefieras',
      desc: 'Transferencia, efectivo o 3 cuotas sin interés con tarjeta.',
      icon: '💳',
    },
    {
      title: 'Lo recibís en tu puerta',
      desc: 'Enviamos a todo el país. También podés pasar a retirar en San Juan.',
      icon: '📦',
    },
  ],
  whatsappNumber: '5492644802994',
  whatsappMessage: 'Hola, tengo una consulta sobre un producto',
};

/**
 * Los textos que se editan en Admin → Portada no saben si la promo está
 * prendida: «3 cuotas con tarjeta» pasa a «3 cuotas sin interés con tarjeta»
 * mientras dura, y al revés cuando termina.
 */
export function installmentsText(text: string, promoOn: boolean): string {
  return text.replace(/3 cuotas( sin inter[ée]s)?( con tarjeta)/i, promoOn ? '3 cuotas sin interés$2' : '3 cuotas$2');
}

export interface PromoBannerContent {
  enabled: boolean;
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
}

export const DEFAULT_PROMO_BANNER_CONTENT: PromoBannerContent = {
  enabled: false,
  eyebrow: 'Próximo evento',
  title: '',
  subtitle: '',
  ctaLabel: '',
  ctaHref: '',
};

export interface InstallmentsPromoContent {
  /** Si está activo, las 3 cuotas no tienen recargo. */
  active: boolean;
  /**
   * Si con la promo activa se muestra el popup al entrar. Se prende y se apaga
   * aparte en /admin/ajustes (dic 2026): la promo puede seguir sin el popup.
   */
  popup: boolean;
}

export const DEFAULT_INSTALLMENTS_PROMO_CONTENT: InstallmentsPromoContent = {
  active: false,
  popup: true,
};

/**
 * Lo guardado en settings.installments_promo. Los valores viejos solo traen
 * `active`: sin dato, el popup va prendido, como funcionaba hasta ahora.
 */
export function parseInstallmentsPromo(value: unknown): InstallmentsPromoContent {
  const v = (value ?? {}) as { active?: unknown; popup?: unknown };
  return { active: v.active === true, popup: v.popup !== false };
}

/**
 * Cuántas marcas de la home se ven antes del botón "Ver X marcas más".
 * Se guarda en settings como { count: n } y se edita en /admin/portada.
 */
export const DEFAULT_BRANDS_VISIBLE = 3;

export function parseBrandsVisible(value: unknown): number {
  const n = Math.round(Number((value as { count?: unknown } | null)?.count));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 20) : DEFAULT_BRANDS_VISIBLE;
}

/**
 * Datos destacados de la franja de opiniones ("+400 ventas", "3 años en San
 * Juan"). Los carga el dueño en /admin/opiniones: son datos del negocio que la
 * web no puede saber sola (la mayoría de las ventas se cierran por WhatsApp).
 * Se guardan en settings como homepage_stats.
 */
export interface TrustStat {
  value: string;
  label: string;
}

export const MAX_TRUST_STATS = 4;

export function parseTrustStats(value: unknown): TrustStat[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((s) => ({ value: String(s?.value ?? '').trim(), label: String(s?.label ?? '').trim() }))
    .filter((s) => s.value && s.label)
    .slice(0, MAX_TRUST_STATS);
}

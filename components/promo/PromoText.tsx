"use client";
import type { ReactNode } from 'react';
import { useInstallmentsPromo } from '@/components/InstallmentsPromoProvider';

/**
 * Un texto que depende de la promo de 3 cuotas sin interés, para usar dentro de
 * componentes del servidor (pie, preguntas, garantías). Con la promo activa no
 * puede quedar en ningún lado un «3 cuotas con 10%».
 */
export function PromoText({ on, off }: { on: ReactNode; off: ReactNode }) {
  const { active } = useInstallmentsPromo();
  return <>{active ? on : off}</>;
}

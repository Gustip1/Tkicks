import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(
    value
  );
}

/** Formato ARS sin centavos. Usado en la sección de subastas (regla estricta: sólo pesos). */
export function formatARS(value: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

/** Cómo se lee un talle en pantalla: «UNICO», como lo carga el dueño, es «Único». Solo para mostrar: la compra viaja con el original. */
export function sizeName(size: string): string {
  return /^([uú]nico|one ?size|os)$/i.test(size.trim()) ? 'Único' : size;
}

/** «Talle M», «Talle único» */
export function sizeLabel(size: string): string {
  const name = sizeName(size);
  return `Talle ${name === 'Único' ? 'único' : name}`;
}

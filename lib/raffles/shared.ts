/**
 * Rifas: varios premios, cada persona elige cuál quiere y compra números.
 *
 * Este archivo no toca la red: reglas, cuentas y textos. Lo usan la página, el
 * panel, las rutas y los tests. Lo que mueve plata o números (reservar,
 * confirmar, sortear) lo decide la base (supabase/migration-rifas.sql).
 */

import { calmCase } from '@/lib/couponPopup';

export type RaffleStatus = 'draft' | 'active' | 'closed' | 'drawn' | 'cancelled';
export type PurchaseStatus = 'pending' | 'review' | 'paid' | 'expired' | 'cancelled';

export interface RafflePrize {
  id: string;
  title: string;
  productSlug: string | null;
  image: string | null;
  sizes: string[];
}

/** Lo que ve cualquiera. Nunca lleva datos de compradores. */
export interface PublicRaffle {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  status: RaffleStatus;
  priceArs: number;
  totalNumbers: number;
  firstNumber: number;
  drawsAt: string | null;
  drawInfo: string | null;
  permit: string | null;
  rules: string | null;
  winnerNumber: number | null;
  /** El premio que había elegido el número que salió */
  winnerPrize: string | null;
  drawnAt: string | null;
  prizes: RafflePrize[];
  taken: number[];
}

/** Lo que ve quien compró, con el link privado de su compra */
export interface PublicPurchase {
  id: string;
  status: PurchaseStatus;
  numbers: number[];
  numbersLost: boolean;
  prizeTitle: string;
  prizeImage: string | null;
  size: string | null;
  firstName: string;
  amountArs: number;
  expiresAt: string | null;
  hasProof: boolean;
}

/**
 * El interruptor general, en /admin/rifas (tabla settings). Apagado, la sección
 * no existe para el público: ni menú, ni portada, ni página, ni compra. Vale
 * apagado mientras no se haya guardado nada: nunca se prende sola.
 */
export const RAFFLES_SETTING = 'raffles_section';

export const parseRafflesVisible = (value: unknown): boolean =>
  Boolean(value && typeof value === 'object' && (value as { visible?: unknown }).visible === true);

/** El número queda guardado este rato mientras la persona transfiere */
export const HOLD_MINUTES = 120;
export const MAX_NUMBERS_PER_PURCHASE = 10;
export const MIN_NUMBERS = 2;
export const MAX_NUMBERS = 1000;
export const MAX_PRICE_ARS = 10_000_000;
export const MAX_PRIZES = 12;

export const STATUS_LABELS: Record<RaffleStatus, string> = {
  draft: 'Borrador',
  active: 'A la venta',
  closed: 'Venta cerrada',
  drawn: 'Sorteada',
  cancelled: 'Cancelada',
};

export const PURCHASE_LABELS: Record<PurchaseStatus, string> = {
  pending: 'Falta que pague',
  review: 'Mandó el comprobante',
  paid: 'Pagado',
  expired: 'Reserva vencida',
  cancelled: 'Cancelado',
};

/** Con 10, 100 o 1000 números van del 00 al 99, como en la quiniela; si no, del 1 al 50 */
export const firstNumberFor = (total: number): 0 | 1 => (total === 10 || total === 100 || total === 1000 ? 0 : 1);

export const lastNumber = (r: Pick<PublicRaffle, 'totalNumbers' | 'firstNumber'>) => r.firstNumber + r.totalNumbers - 1;

/** Cuántas cifras lleva cada número: 07 en una de 100, 007 en una de 1000 */
export const digitsOf = (r: Pick<PublicRaffle, 'totalNumbers' | 'firstNumber'>) => String(lastNumber(r)).length;

export const padNumber = (n: number, digits: number) => String(n).padStart(digits, '0');

export const formatNumbers = (numbers: number[], digits: number) => numbers.map((n) => padNumber(n, digits)).join(', ');

/** Para una frase: «07 y 21» o, con artículo, «el 07 y el 21» */
export function joinNumbers(numbers: number[], digits: number, article = false): string {
  const list = numbers.map((n) => (article ? 'el ' : '') + padNumber(n, digits));
  return list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;
}

export function allNumbers(r: Pick<PublicRaffle, 'totalNumbers' | 'firstNumber'>): number[] {
  return Array.from({ length: r.totalNumbers }, (_, i) => r.firstNumber + i);
}

/** Con más de 100 números la grilla se ve de a 100 */
export const PAGE_SIZE = 100;

export function numberPages(r: Pick<PublicRaffle, 'totalNumbers' | 'firstNumber'>): { from: number; to: number }[] {
  const last = lastNumber(r);
  const pages: { from: number; to: number }[] = [];
  for (let from = r.firstNumber; from <= last; from += PAGE_SIZE) pages.push({ from, to: Math.min(from + PAGE_SIZE - 1, last) });
  // Un resto de pocos números no merece una pestaña propia
  const tail = pages[pages.length - 1];
  if (pages.length > 1 && tail.to - tail.from < 9) {
    pages.pop();
    pages[pages.length - 1].to = tail.to;
  }
  return pages;
}

export const pageOf = (r: Pick<PublicRaffle, 'totalNumbers' | 'firstNumber'>, n: number) =>
  Math.max(0, numberPages(r).findIndex((p) => n >= p.from && n <= p.to));

/** ¿Se pueden comprar números ahora? */
export function isOnSale(r: Pick<PublicRaffle, 'status' | 'drawsAt' | 'totalNumbers' | 'taken'>, now = Date.now()): boolean {
  return r.status === 'active' && (!r.drawsAt || new Date(r.drawsAt).getTime() > now) && r.taken.length < r.totalNumbers;
}

/** La reserva venció aunque la base todavía no la haya limpiado */
export const isExpired = (p: Pick<PublicPurchase, 'status' | 'expiresAt'>, now = Date.now()) =>
  p.status === 'expired' || (p.status === 'pending' && Boolean(p.expiresAt) && new Date(p.expiresAt!).getTime() <= now);

const TZ = 'America/Argentina/Buenos_Aires';

/** «viernes 15 de enero a las 21:00» */
export function formatDraw(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(d).replace(',', '');
  const time = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  return `${day} a las ${time}`;
}

/** Para el campo de fecha y hora del panel, en hora argentina (sin cambio de hora: siempre UTC-3) */
export function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  return new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

export const fromLocalInput = (v: string): string | null => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? new Date(`${v}:00-03:00`).toISOString() : null);

/** «1 h 42 min», «8 min 05 s» */
export function formatLeft(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min ${String(s % 60).padStart(2, '0')} s`;
}

export const DEFAULT_RULES = [
  'Al comprar elegís el premio y, si tiene, el talle. Si tu número sale sorteado, te llevás ese premio.',
  'Cada número se vende una sola vez.',
  `El número queda reservado ${HOLD_MINUTES / 60} horas. Si en ese plazo no recibimos el comprobante, vuelve a estar disponible.`,
  'Participan solo los números pagados.',
  'Si el sorteo no se hace, devolvemos el total de cada número pagado.',
  'El envío del premio es gratis a todo el país.',
  'Para mayores de 18 años.',
].join('\n');

/** Las bases se escriben una por renglón */
export const rulesList = (rules: string | null) =>
  (rules || DEFAULT_RULES).split('\n').map((l) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean);

/** Un número al azar entre los libres; null si no queda ninguno */
export function pickRandom(free: number[], random: () => number = Math.random): number | null {
  return free.length ? free[Math.min(free.length - 1, Math.floor(random() * free.length))] : null;
}

/** Lo que responde la base, en palabras para quien compra o para el panel */
export const RAFFLE_ERRORS: Record<string, string> = {
  NO_EXISTE: 'No encontramos esa rifa.',
  NO_DISPONIBLE: 'Esta rifa ya no está a la venta.',
  PREMIO_NO_EXISTE: 'Ese premio ya no está. Elegí otro.',
  TALLE_INVALIDO: 'Elegí un talle de los que figuran.',
  SIN_NUMEROS: 'Elegí al menos un número.',
  MUCHOS_NUMEROS: `Podés comprar hasta ${MAX_NUMBERS_PER_PURCHASE} números por vez.`,
  NUMERO_INVALIDO: 'Ese número no es de esta rifa.',
  NUMEROS_OCUPADOS: 'Uno de los números que elegiste se acaba de ocupar. Elegí otro.',
  MUCHAS_RESERVAS: 'Ya tenés varias reservas sin pagar en esta rifa. Pagá una o esperá a que venzan.',
  RIFA_TERMINADA: 'Esta rifa ya terminó.',
  CON_VENTAS: 'Ya hay números vendidos o reservados: el precio y la cantidad no se pueden cambiar.',
  PREMIO_ELEGIDO: 'Alguien ya eligió uno de los premios que sacaste. Volvé a agregarlo.',
  SIN_PREMIOS: 'Agregá al menos un premio.',
  FECHA_PASADA: 'La fecha del sorteo ya pasó. Cambiala antes de ponerla a la venta.',
  ESTADO_INVALIDO: 'Ese cambio no se puede hacer.',
  CANTIDAD_DISTINTA: 'Tienen que ser la misma cantidad de números que compró.',
  HAY_PENDIENTES: 'Quedan pagos sin revisar o reservas sin pagar. Confirmalos o cancelalos antes de sortear.',
  NO_VENDIDO: 'Ese número no se vendió.',
};

export function raffleError(message: string | undefined): { code: string; text: string } | null {
  const code = Object.keys(RAFFLE_ERRORS).find((c) => message?.includes(c));
  return code ? { code, text: RAFFLE_ERRORS[code] } : null;
}

/**
 * Un texto escrito TODO EN MAYÚSCULAS se lee como una oración (`calmCase`), con
 * los nombres propios como figuran en los premios: «Bad Bunny» y no «bad bunny».
 */
export function calmText(text: string, prizes: Pick<RafflePrize, 'title'>[]): string {
  const calm = calmCase(text);
  if (calm === text) return text;
  const names = new Map<string, string>();
  for (const p of prizes) for (const w of p.title.match(/\p{L}+/gu) ?? []) if (w.length > 2 && /^\p{Lu}\p{Ll}+$/u.test(w)) names.set(w.toLocaleLowerCase('es-AR'), w);
  return calm.replace(/\p{L}+/gu, (w) => names.get(w) ?? w);
}

// ── Panel ──────────────────────────────────────────────────────────────────

export interface PrizeForm {
  /** Vacío hasta que se guarda */
  id: string;
  productId: string | null;
  title: string;
  productSlug: string | null;
  image: string | null;
  sizes: string[];
}

export interface RaffleForm {
  title: string;
  description: string;
  price: string;
  total: string;
  /** Fecha y hora argentina, como la da el campo */
  drawsAt: string;
  drawInfo: string;
  permit: string;
  rules: string;
  prizes: PrizeForm[];
}

export const emptyRaffleForm = (): RaffleForm => ({
  title: '', description: '', price: '', total: '100', drawsAt: '', drawInfo: '', permit: '', rules: DEFAULT_RULES, prizes: [],
});

/** «5.000», «$ 5000» → 5000 */
export const parsePesos = (v: string) => Number(v.replace(/[^\d,]/g, '').split(',')[0] || NaN);

export type RaffleFormErrors = Partial<Record<'title' | 'price' | 'total' | 'drawsAt' | 'prizes', string>>;

export function raffleFormErrors(f: RaffleForm, now = Date.now()): RaffleFormErrors {
  const e: RaffleFormErrors = {};
  if (f.prizes.length === 0) e.prizes = 'Agregá al menos un premio.';
  else if (f.prizes.length > MAX_PRIZES) e.prizes = `Hasta ${MAX_PRIZES} premios por rifa.`;
  if (f.title.trim().length < 4) e.title = 'Poné un nombre para la rifa.';
  const price = parsePesos(f.price);
  if (!Number.isFinite(price) || price < 1) e.price = 'Poné cuánto sale cada número, en pesos.';
  else if (price > MAX_PRICE_ARS) e.price = 'Ese precio es demasiado alto. Revisalo.';
  const total = Number(f.total);
  if (!Number.isInteger(total) || total < MIN_NUMBERS || total > MAX_NUMBERS) e.total = `Entre ${MIN_NUMBERS} y ${MAX_NUMBERS} números.`;
  if (f.drawsAt) {
    const iso = fromLocalInput(f.drawsAt);
    if (!iso) e.drawsAt = 'Revisá la fecha y la hora.';
    else if (new Date(iso).getTime() <= now) e.drawsAt = 'Esa fecha ya pasó.';
  }
  return e;
}

/** Un nombre propuesto a partir de los premios: «Rifa: 4 premios a elección» */
export function suggestTitle(prizes: Pick<PrizeForm, 'title'>[]): string {
  if (prizes.length === 0) return '';
  if (prizes.length === 1) return `Rifa ${prizes[0].title}`;
  return `Rifa: ${prizes.length} premios, elegís el tuyo`;
}

/** Cuántos números hay que vender para cubrir un premio */
export const numbersToCover = (prizeArs: number, price: number) => (price > 0 && prizeArs > 0 ? Math.ceil(prizeArs / price) : null);

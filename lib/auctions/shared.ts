import type { AuctionStatus } from '@/types/db';

/**
 * Subastas: textos y cuentas sin red, para la tienda, el panel y los tests.
 * Lo que decide de verdad (mínimo, quién va primero, cuándo termina) está en las
 * funciones de la base (`place_bid`); acá solo se repite para mostrarlo.
 */

export interface PublicBid {
  id: string;
  /** Número de participante en esta subasta. El nombre no sale del servidor. */
  who: number;
  amount: number;
  at: string;
}

export interface AuctionSummary {
  id: string;
  status: AuctionStatus;
  title: string;
  image: string | null;
  /** Su foto trae fondo de sobra: puede llenar un marco apaisado sin cortar el producto */
  sneaker: boolean;
  size: string;
  /** «ARG 41,5 · 27 cm», solo zapatillas con talle US */
  sizeInfo: string | null;
  startingPrice: number;
  /** La puja más alta, o el precio de salida si no hay ninguna */
  price: number;
  minIncrement: number;
  endAt: string;
  bidCount: number;
}

export interface PublicAuction extends AuctionSummary {
  description: string | null;
  images: { url: string; alt: string }[];
  /** Una puja en estos últimos segundos… */
  snipeWindow: number;
  /** …deja el reloj en esta cantidad. 0: no se extiende */
  snipeExtend: number;
  bidders: number;
  /** De la más alta a la más baja */
  bids: PublicBid[];
}

/* ── Estado ─────────────────────────────────────────────────────────────── */

export type Phase = 'live' | 'over' | 'cancelled';

/**
 * Cómo está ahora. El reloj manda: una subasta vencida sigue «active» en la base
 * hasta que se cierra desde el panel, pero para la gente ya terminó.
 */
export function phaseOf(a: Pick<AuctionSummary, 'status' | 'endAt'>, now: number): Phase {
  if (a.status === 'cancelled') return 'cancelled';
  return a.status === 'active' && new Date(a.endAt).getTime() > now ? 'live' : 'over';
}

export type Standing = 'none' | 'winning' | 'outbid';

/** Cómo viene quien mira, según las pujas hechas desde este navegador */
export function standingOf(bids: Pick<PublicBid, 'id'>[], mine: string[]): Standing {
  const i = bids.findIndex((b) => mine.includes(b.id));
  return i === -1 ? 'none' : i === 0 ? 'winning' : 'outbid';
}

/** Un número por persona, en el orden en que pujaron por primera vez */
export function numberBidders(bids: { key: string; at: string }[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const b of [...bids].sort((x, y) => new Date(x.at).getTime() - new Date(y.at).getTime())) if (!map.has(b.key)) map.set(b.key, map.size + 1);
  return map;
}

/* ── Montos ─────────────────────────────────────────────────────────────── */

/** Lo mínimo que se puede ofrecer ahora: la primera puja iguala la salida, las demás suman */
export function minBid(a: Pick<AuctionSummary, 'bidCount' | 'price' | 'startingPrice' | 'minIncrement'>): number {
  return Math.max(1, Math.ceil(a.bidCount === 0 ? a.startingPrice : a.price + a.minIncrement));
}

/** Tres montos para ofrecer más de un toque. Con sumas chicas valen los de siempre: 3, 5 y 10 mil */
export function quickBids(a: Pick<AuctionSummary, 'bidCount' | 'price' | 'startingPrice' | 'minIncrement'>): number[] {
  const inc = Math.max(1, a.minIncrement);
  const min = minBid(a);
  const list = (inc <= 1000 ? [3000, 5000, 10000] : [inc * 3, inc * 5, inc * 10]).map((d) => Math.ceil(a.price) + d);
  return list.filter((v) => v > min);
}

/** Un cero de más es el error típico: se avisa cuando ofrece más del doble de lo mínimo */
export const looksTooHigh = (amount: number, min: number) => amount > min * 2 && amount - min > 20_000;

/** Techo para que un error de tipeo no llegue a la base (numeric(12,2)) */
export const MAX_BID = 1_000_000_000;

/** «$ 151.000» → 151000. Solo números enteros de pesos */
export const parseAmount = (v: string) => Number(v.replace(/\D/g, '').slice(0, 10) || 0);

/* ── Reloj ──────────────────────────────────────────────────────────────── */

export interface TimeParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function timeParts(ms: number): TimeParts {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}

/** «2 d 4 h», «3 h 12 min», «8 min 05 s», «42 s» */
export function timeLabel(ms: number): string {
  const t = timeParts(ms);
  if (t.days) return `${t.days} d ${t.hours} h`;
  if (t.hours) return `${t.hours} h ${t.minutes} min`;
  if (t.minutes) return `${t.minutes} min ${String(t.seconds).padStart(2, '0')} s`;
  return `${t.seconds} s`;
}

const TZ = 'America/Argentina/Buenos_Aires';
const dayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);

/** «hoy a las 21:00», «mañana a las 21:00», «el jueves 31 de diciembre a las 21:00» */
export function formatWhen(iso: string, now: number): string {
  const d = new Date(iso);
  const time = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  const day = dayKey(d);
  if (day === dayKey(new Date(now))) return `hoy a las ${time}`;
  if (day === dayKey(new Date(now + 86_400_000))) return `mañana a las ${time}`;
  if (day === dayKey(new Date(now - 86_400_000))) return `ayer a las ${time}`;
  const date = new Intl.DateTimeFormat('es-AR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' }).format(d).replace(',', '');
  return `el ${date} a las ${time}`;
}

/** Minutos enteros como «2 minutos», «1 minuto», o segundos si no llega */
export function spanText(seconds: number): string {
  if (seconds < 60) return `${seconds} segundos`;
  const m = Math.round(seconds / 60);
  return m === 1 ? '1 minuto' : `${m} minutos`;
}

/* ── Cómo funciona ──────────────────────────────────────────────────────── */

const WIN_RULE = 'Cuando el reloj llega a cero gana la puja más alta. Te escribimos por WhatsApp para coordinar el pago por transferencia y el envío, que es gratis.';

export const GENERAL_RULES = [
  'Ofrecés en pesos y dejás tu nombre y tu WhatsApp. No hace falta tener cuenta.',
  'Si alguien te supera lo ves en el momento, y podés volver a pujar.',
  WIN_RULE,
];

/** Las de una subasta en particular, con sus números de verdad */
export function auctionRules(a: Pick<PublicAuction, 'minIncrement' | 'snipeWindow' | 'snipeExtend'>, money: (n: number) => string): string[] {
  return [
    GENERAL_RULES[0],
    `Cada puja suma por lo menos ${money(a.minIncrement)} a la anterior. Si te superan lo ves en el momento.`,
    ...(a.snipeWindow > 0 && a.snipeExtend > 0 ? [`Si entra una puja en los últimos ${spanText(a.snipeWindow)}, el reloj vuelve a ${spanText(a.snipeExtend)}. Así nadie gana por pujar en el último segundo.`] : []),
    WIN_RULE,
  ];
}

/* ── Errores de la base ─────────────────────────────────────────────────── */

/** Lo que responde `place_bid`, en palabras. null: no es un caso conocido */
export function bidError(message: string | undefined): { code: 'gone' | 'over' | 'top' | 'low' | 'data'; text: string } | null {
  const m = message ?? '';
  if (m.includes('auction not found')) return { code: 'gone', text: 'No encontramos esta subasta.' };
  if (m.includes('auction not active') || m.includes('auction ended')) return { code: 'over', text: 'La subasta ya terminó.' };
  if (m.includes('already top bidder')) return { code: 'top', text: 'Tu puja ya es la más alta.' };
  if (m.includes('bid below minimum')) return { code: 'low', text: 'Alguien pujó antes que vos y el mínimo subió.' };
  if (/contact info required|contact too long|invalid amount/.test(m)) return { code: 'data', text: 'Revisá los datos y probá de nuevo.' };
  return null;
}

/* ── Panel ──────────────────────────────────────────────────────────────── */

export const MAX_HOURS = 24 * 30;

export interface AuctionForm {
  variantId: string;
  price: string;
  hours: string;
  increment: string;
  antiSnipe: boolean;
}

export const emptyAuctionForm = (): AuctionForm => ({ variantId: '', price: '', hours: '48', increment: '1000', antiSnipe: true });

export type AuctionFormErrors = Partial<Record<'variantId' | 'price' | 'hours' | 'increment', string>>;

export function auctionFormErrors(f: AuctionForm): AuctionFormErrors {
  const e: AuctionFormErrors = {};
  if (!f.variantId) e.variantId = 'Elegí un producto y su talle.';
  if (parseAmount(f.price) < 1) e.price = 'Poné desde cuánto arranca, en pesos.';
  else if (parseAmount(f.price) > MAX_BID) e.price = 'Ese precio es demasiado alto. Revisalo.';
  const hours = Number(f.hours);
  // La base recibe horas enteras
  if (!Number.isInteger(hours) || hours < 1 || hours > MAX_HOURS) e.hours = 'Entre 1 hora y 30 días, en horas enteras.';
  if (parseAmount(f.increment) < 1) e.increment = 'Poné cuánto suma como mínimo cada puja.';
  return e;
}

/** El teléfono como se guarda (5492644802994) escrito para leerlo: «+54 9 2644802994» */
export const phoneText = (v: string | null | undefined) => (v ?? '').replace(/^549(?=\d{10}$)/, '+54 9 ');

/** Los errores que devuelve `create_auction`, en palabras */
export function createError(message: string | undefined): string {
  const m = message ?? '';
  if (m.includes('no stock')) return 'Ese talle se quedó sin stock.';
  if (m.includes('already has an active auction')) return 'Ese talle ya tiene una subasta en marcha.';
  if (m.includes('variant not found')) return 'Ese talle ya no existe. Elegí otro.';
  if (m.includes('login required') || m.includes('unauthorized')) return 'Tu sesión venció. Volvé a ingresar.';
  return 'No se pudo crear la subasta. Probá de nuevo.';
}

export type AdminPhase = 'live' | 'close' | 'nobids' | 'won' | 'paid';

/** En qué anda para el dueño: en marcha, por cerrar, sin pujas, ganada o pagada */
export function adminPhase(a: { status: AuctionStatus; end_at: string; bid_count: number }, now: number): AdminPhase {
  if (a.status === 'paid') return 'paid';
  if (a.status === 'ended') return 'won';
  if (new Date(a.end_at).getTime() > now) return 'live';
  return a.bid_count > 0 ? 'close' : 'nobids';
}

export const ADMIN_PHASE_LABELS: Record<AdminPhase, string> = { live: 'En marcha', close: 'Terminó, falta cerrarla', nobids: 'Terminó sin pujas', won: 'Ganada', paid: 'Pagada' };

"use client";
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Upload } from 'lucide-react';
import { CopyRow } from '@/components/checkout/TransferInstructions';
import { RaffleTicket } from '@/components/raffles/RaffleTicket';
import { SlotNumber, spinTime } from '@/components/raffles/SlotNumber';
import { launchPaper } from '@/components/raffles/paper';
import { formatARS } from '@/lib/utils';
import { waLink } from '@/lib/contact';
import { haptic } from '@/lib/haptics';
import { trackEvent } from '@/lib/analytics/track';
import { aliasLabel, type PaymentAccount } from '@/lib/paymentAccount';
import { PROOF_ACCEPT, uploadRaffleProof } from '@/lib/images/prepareProof';
import { digitsOf, formatDraw, formatLeft, isExpired, joinNumbers, padNumber, type PublicPurchase, type PublicRaffle } from '@/lib/raffles/shared';

type Screen = 'pay' | 'review' | 'lost' | 'paid' | 'expired' | 'cancelled' | 'off' | 'won' | 'notwon';

function screenOf(p: PublicPurchase, r: PublicRaffle, won: boolean, now: number): Screen {
  if (p.status === 'cancelled') return 'cancelled';
  if (r.status === 'cancelled') return 'off';
  if (r.status === 'drawn') return won ? 'won' : p.status === 'paid' ? 'notwon' : 'expired';
  if (p.status === 'paid') return 'paid';
  if (p.status === 'review') return p.numbersLost ? 'lost' : 'review';
  return isExpired(p, now) ? 'expired' : 'pay';
}

/**
 * Lo que ve quien compró: su ticket y qué falta. Se llega con un link privado,
 * que queda guardado en el celular. La pantalla se pone al día sola cuando el
 * dueño confirma el pago o sortea.
 */
export function PurchaseView({ purchase, raffle, won, account, serverNow }: { purchase: PublicPurchase; raffle: PublicRaffle; won: boolean; account: PaymentAccount | null; /** Para que el servidor y el navegador dibujen lo mismo */ serverNow: number }) {
  const router = useRouter();
  const digits = digitsOf(raffle);
  const [now, setNow] = useState(serverNow);
  const [sent, setSent] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Sorteada: primero gira el número y recién después dice si ganó
  const [spun, setSpun] = useState(false);
  const screen = screenOf(purchase, raffle, won, now);
  const one = purchase.numbers.length === 1;
  const numbers = joinNumbers(purchase.numbers, digits);
  const mine = joinNumbers(purchase.numbers, digits, true);
  const winner = raffle.winnerNumber === null ? null : padNumber(raffle.winnerNumber, digits);
  const drawn = screen === 'won' || screen === 'notwon';

  useEffect(() => {
    setNow(Date.now());
    if (screen !== 'pay') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [screen]);

  // Se entera sola de que confirmaron el pago o de que se sorteó
  useEffect(() => {
    if (['won', 'notwon', 'cancelled', 'off'].includes(screen)) return;
    const refresh = () => {
      if (!document.hidden) router.refresh();
    };
    const t = setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router, screen]);

  // El festejo: una vez por ticket al confirmarse, y cada vez que se ve que ganó
  const celebrated = useRef(false);
  useEffect(() => {
    if (celebrated.current || (screen !== 'paid' && screen !== 'won')) return;
    celebrated.current = true;
    if (screen === 'paid') {
      const key = `tk-rifa-festejo-${purchase.id}`;
      try {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, '1');
      } catch {
        /* sin almacenamiento: festeja igual */
      }
    }
    const t = setTimeout(() => {
      launchPaper();
      haptic(30);
    }, screen === 'won' ? spinTime(digits) : 900);
    return () => clearTimeout(t);
  }, [screen, purchase.id, digits]);

  const upload = async (file: File) => {
    setError(null);
    setUploading(true);
    const result = await uploadRaffleProof(purchase.id, file);
    setUploading(false);
    if (!result.ok) return setError(result.error);
    haptic(20);
    setSent(true);
    trackEvent('raffle_proof_uploaded', 'raffle', { slug: raffle.slug });
    router.refresh();
  };

  const draw = raffle.drawsAt ? `Se sortea el ${formatDraw(raffle.drawsAt)}.` : 'Se sortea cuando se vendan todos los números.';
  const copy: Record<Screen, { title: string; text: string }> = {
    pay: { title: one ? `El ${numbers} está reservado` : 'Tus números están reservados', text: 'Transferí y mandanos el comprobante para participar.' },
    review: { title: 'Recibimos tu comprobante', text: `Apenas confirmemos el pago, ya participás con ${mine}. Esta página se actualiza sola.` },
    lost: { title: 'Recibimos tu comprobante', text: 'La reserva había vencido y otra persona tomó uno de tus números. Te escribimos por WhatsApp para darte otro o devolverte la plata.' },
    paid: { title: 'Ya estás participando', text: `${draw}${raffle.drawInfo ? ` ${raffle.drawInfo}` : ''}` },
    expired: { title: 'La reserva venció', text: 'Si ya transferiste, mandanos el comprobante: si tus números siguen libres, son tuyos.' },
    cancelled: { title: 'Esta compra se canceló', text: 'Si tenés dudas, escribinos por WhatsApp.' },
    off: { title: 'La rifa se canceló', text: 'Si ya pagaste, te devolvemos el total. Escribinos por WhatsApp para coordinarlo.' },
    won: { title: `${purchase.firstName}, ganaste`, text: `Salió el ${winner}. Te llevás ${purchase.prizeTitle}. Te escribimos por WhatsApp para coordinar la entrega.` },
    notwon: { title: `Salió el ${winner}`, text: `Jugabas con ${mine}. Gracias por participar.` },
  };

  const shown = drawn && !spun ? { title: 'Ya se sorteó', text: `Jugás con ${mine}.` } : copy[screen];

  const canUpload = screen === 'pay' || (screen === 'expired' && raffle.status !== 'drawn');
  const waText = `Hola! Compré ${mine} de la rifa "${raffle.title}". Te mando el comprobante.`;

  return (
    <div className="mx-auto max-w-[940px] pb-14 pt-3 md:pt-2">
      <div className="md:grid md:grid-cols-[minmax(0,372px)_minmax(0,1fr)] md:gap-14">
        <div className="md:order-1">
          <div className="raffle-print md:sticky md:top-20">
            <RaffleTicket
              alive
              compact={screen === 'pay'}
              numbers={purchase.numbers.map((n) => padNumber(n, digits))}
              digits={digits}
              figure={drawn && winner ? <SlotNumber value={winner} spin={1} onStop={() => setSpun(true)} /> : undefined}
              prize={drawn ? raffle.winnerPrize : purchase.prizeTitle}
              size={drawn ? null : purchase.size}
              image={drawn && !won ? raffle.prizes.find((p) => p.title === raffle.winnerPrize)?.image : purchase.prizeImage}
              label={drawn ? 'Salió el' : screen === 'pay' ? 'Reservado' : screen === 'review' || screen === 'lost' ? 'En revisión' : screen === 'expired' ? 'Vencido' : undefined}
              stamp={screen === 'paid' ? 'Participa' : screen === 'won' && spun ? 'Ganador' : null}
            />
          </div>
        </div>

        <div className="pt-7 md:order-2 md:pt-3">
          <div key={shown.title} aria-live="polite" className={drawn && spun ? 'step-enter' : undefined}>
            <h1 className="t-display text-gray-900">{shown.title}</h1>
            <p className="mt-2 max-w-[46ch] text-[17px] leading-[1.4] text-gray-600">{shown.text}</p>
          </div>

          {screen === 'pay' && (
            <>
              <p className="mt-4 text-[17px] font-semibold tabular-nums text-gray-900" suppressHydrationWarning>
                Te quedan {formatLeft(new Date(purchase.expiresAt!).getTime() - now)}
              </p>
              <div className="mt-6 divide-y divide-[#d6d6d6] border-y border-[#d6d6d6]">
                {account ? (
                  <CopyRow label={aliasLabel(account.aliasArs)} value={account.aliasArs} />
                ) : (
                  <div className="py-3.5">
                    <p className="text-[15px] text-gray-900">No pudimos cargar el alias. Tu reserva está hecha.</p>
                    <a href={waLink(`Hola! Necesito el alias para pagar ${mine} de la rifa "${raffle.title}".`)} target="_blank" rel="noopener noreferrer" className="link-apple mt-1 min-h-[44px] items-center text-[15px]">
                      Pedinos el alias por WhatsApp
                    </a>
                  </div>
                )}
                <CopyRow label="Monto en pesos" value={formatARS(purchase.amountArs)} copyValue={String(purchase.amountArs)} />
                {account && (
                  <div className="py-3.5">
                    <p className="text-[13px] text-gray-600">Titular de la cuenta</p>
                    <p className="text-[17px] font-semibold text-gray-900">{account.holder}</p>
                  </div>
                )}
              </div>
            </>
          )}

          {canUpload && (
            <div className="mt-6 space-y-2.5">
              <label className={`btn-apple w-full cursor-pointer ${uploading || sent ? 'pointer-events-none opacity-60' : ''}`}>
                {sent ? <Check className="h-4 w-4" aria-hidden /> : <Upload className="h-4 w-4" aria-hidden />}
                {uploading ? 'Subiendo' : sent ? 'Comprobante enviado' : 'Subir comprobante'}
                <input
                  type="file"
                  accept={PROOF_ACCEPT}
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <a href={waLink(waText)} target="_blank" rel="noopener noreferrer" className="btn-apple-ghost w-full">
                Enviarlo por WhatsApp
              </a>
              {error && (
                <p role="alert" className="text-[14px] text-[#d70015]">
                  {error} También podés mandarlo por WhatsApp.
                </p>
              )}
              {screen === 'pay' && <p className="pt-1 text-[14px] leading-snug text-gray-600">Sirve una captura, una foto o el PDF del banco. Guardá esta página: es tu ticket.</p>}
            </div>
          )}

          {['lost', 'cancelled', 'off', 'won'].includes(screen) && (
            <a href={waLink(`Hola! Te escribo por la rifa "${raffle.title}" (${mine}).`)} target="_blank" rel="noopener noreferrer" className="btn-apple mt-6">
              Escribirnos por WhatsApp
            </a>
          )}
          {screen !== 'pay' && (
            <p className="mt-6">
              <Link href={drawn || screen === 'off' ? '/productos' : `/rifas/${raffle.slug}`} className="link-apple">
                {drawn || screen === 'off' ? 'Ver el catálogo' : screen === 'expired' ? 'Elegir otro número' : 'Volver a la rifa'}
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";
import { useEffect } from 'react';
import Link from 'next/link';
import { RaffleTicket } from '@/components/raffles/RaffleTicket';
import { SlotNumber, spinTime } from '@/components/raffles/SlotNumber';
import { launchPaper } from '@/components/raffles/paper';
import { digitsOf, formatDraw, padNumber, type PublicRaffle } from '@/lib/raffles/shared';

/** La rifa ya sorteada: el número que salió y el premio que se llevó. Nunca quién. */
export function RaffleResult({ raffle }: { raffle: PublicRaffle }) {
  const digits = digitsOf(raffle);
  const winner = padNumber(raffle.winnerNumber ?? 0, digits);
  useEffect(() => {
    const t = setTimeout(() => launchPaper(), spinTime(digits));
    return () => clearTimeout(t);
  }, [digits]);

  return (
    <div className="mx-auto max-w-[420px] pb-14 pt-3 text-center md:pt-2">
      <h1 className="t-display text-gray-900">Ya salió el número</h1>
      <p className="mt-2 text-[17px] leading-[1.4] text-gray-600">
        {raffle.title}
        {raffle.drawnAt && `. Se sorteó el ${formatDraw(raffle.drawnAt)}.`}
      </p>
      <div className="raffle-print mt-7 text-left">
        <RaffleTicket
          alive
          numbers={[winner]}
          digits={digits}
          figure={<SlotNumber value={winner} spin={1} />}
          prize={raffle.winnerPrize}
          image={raffle.prizes.find((p) => p.title === raffle.winnerPrize)?.image}
          label="Número ganador"
        />
      </div>
      <p className="mt-6 text-[15px] text-gray-600">Si es tuyo, te escribimos por WhatsApp para coordinar la entrega.</p>
      <Link href="/rifas" className="btn-apple mt-6">
        Ver otras rifas
      </Link>
    </div>
  );
}

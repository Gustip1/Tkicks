import { rulesList } from '@/lib/raffles/shared';

/** Las bases, una por renglón, como las escribió el dueño en el panel */
export function RaffleRules({ rules, className }: { rules: string | null; className?: string }) {
  return (
    <ul className={className ?? 'space-y-2.5 text-[15px] leading-[1.43] tracking-[-0.016em] text-gray-600'}>
      {rulesList(rules).map((r) => (
        <li key={r} className="flex gap-2.5">
          <span aria-hidden className="mt-[0.62em] h-1 w-1 shrink-0 rounded-full bg-gray-500" />
          <span>{r}</span>
        </li>
      ))}
    </ul>
  );
}

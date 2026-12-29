/** Las reglas, una por renglón */
export function RuleList({ rules }: { rules: string[] }) {
  return (
    <ul className="max-w-[60ch] space-y-2.5 text-[15px] leading-[1.43] tracking-[-0.016em] text-gray-600 md:text-[17px]">
      {rules.map((r) => (
        <li key={r} className="flex gap-2.5">
          <span aria-hidden className="mt-[0.62em] h-1 w-1 shrink-0 rounded-full bg-gray-500" />
          <span>{r}</span>
        </li>
      ))}
    </ul>
  );
}

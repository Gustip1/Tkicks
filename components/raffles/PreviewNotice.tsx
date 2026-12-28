import Link from 'next/link';

/** Solo la ve el dueño: la sección o la rifa todavía no están a la vista del público */
export function PreviewNotice({ draft = false }: { draft?: boolean }) {
  return (
    <p className="mb-5 rounded-[18px] bg-[#fff4e5] px-4 py-3 text-[15px] leading-snug text-[#8a3200]" role="status">
      {draft ? 'Esta rifa es un borrador: ' : 'La sección está deshabilitada: '}solo la ves vos.{' '}
      <Link href="/admin/rifas" className="font-semibold underline underline-offset-2">
        Ir al panel
      </Link>
    </p>
  );
}

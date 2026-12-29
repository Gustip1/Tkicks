import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="py-16 text-center md:py-24">
      <h1 className="t-display text-gray-900">No encontramos esta subasta</h1>
      <p className="mx-auto mt-2 max-w-[36ch] text-[17px] leading-[1.4] text-gray-600">Puede que el link sea viejo o que la hayamos sacado.</p>
      <Link href="/subastas" className="btn-apple mt-6">
        Ver subastas
      </Link>
    </div>
  );
}

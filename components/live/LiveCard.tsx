import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { cn } from '@/lib/utils';

/**
 * La tarjeta de una rifa o de las subastas: fotos de lo que está en juego
 * arriba y el bloque negro con lo que hay que saber abajo. La rifa lleva las
 * muescas del ticket. Todas miden lo mismo y van una al lado de la otra: el
 * dueño no quiere una destacada y el resto chico (dic 2026).
 */
export function LiveCard({
  href, photos, stack, more = 0, title, heading: Heading = 'h3', lines, cta, ticket, priority, sizes, onClick,
}: {
  href: string;
  photos: string[];
  /** Con dos fotos: una arriba de la otra */
  stack?: boolean;
  /** Cuántas fotos quedaron afuera */
  more?: number;
  title: string;
  heading?: 'h2' | 'h3';
  lines: ReactNode[];
  cta: string;
  ticket?: boolean;
  priority?: boolean;
  sizes: string;
  onClick?: () => void;
}) {
  return (
    <Link prefetch={false} href={href} onClick={onClick} className={cn('live-card', ticket && 'live-card--ticket')}>
      <span className="live-photos" data-n={photos.length} data-stack={stack && photos.length === 2}>
        {photos.map((src, i) => (
          <span key={src} className="live-photo">
            <Image src={src} alt="" fill priority={priority} sizes={sizes} className="object-cover mix-blend-multiply" />
            {more > 0 && i === photos.length - 1 && <span className="live-more">+{more}</span>}
          </span>
        ))}
      </span>
      <span className="live-copy">
        <Heading className="live-title">{title}</Heading>
        {lines.map((line, i) => (
          <span key={i} className={i === 0 ? 'live-line' : 'live-line live-line--soft'}>
            {line}
          </span>
        ))}
        <span className="live-cta">{cta}</span>
      </span>
    </Link>
  );
}

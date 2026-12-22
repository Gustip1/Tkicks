import Image from 'next/image';
import { INSTAGRAM_HANDLE, INSTAGRAM_URL } from '@/lib/accountNotice';
import type { InstagramPost } from '@/lib/instagram';

/**
 * Los últimos posteos, que ya vienen con la portada. Antes los pedía el
 * navegador: sin la cuenta conectada se veía un bloque gris que un segundo
 * después desaparecía y corría todo lo de abajo.
 */
export function InstagramFeed({ posts }: { posts: InstagramPost[] }) {
  if (posts.length === 0) return null;

  return (
    <section className="bleed tile tile-light" aria-labelledby="instagram-title">
      <div className="tile-inner">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 md:mb-10">
          <h2 id="instagram-title" className="t-section">
            {INSTAGRAM_HANDLE}
          </h2>
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className="link-apple t-body">
            Seguir en Instagram
          </a>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:gap-5">
          {posts.slice(0, 8).map((post) => (
            <a
              key={post.id}
              href={post.permalink}
              target="_blank"
              rel="noopener noreferrer"
              data-reveal=""
              className="group relative block aspect-square overflow-hidden rounded-[22px] bg-parchment md:rounded-[28px]"
            >
              <Image
                src={post.imageUrl}
                alt={post.caption || `Posteo de ${INSTAGRAM_HANDLE}`}
                fill
                sizes="(max-width: 640px) 50vw, 25vw"
                className="object-cover transition-transform duration-[1200ms] ease-apple group-hover:scale-[1.04]"
              />
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

import type { ReactNode } from 'react';
import { HeroArt } from '@/components/home/HeroArt';

/**
 * Full-width illustrated band at the top of the search pages.
 * The page's search form goes in `children` and overlaps the bottom of the band.
 */
export function SearchHero({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <>
      <section className="relative -mt-8 ml-[calc(50%-50vw)] w-screen overflow-hidden">
        <div className="relative h-64 sm:h-72">
          <HeroArt fade={false} />
          <div className="absolute inset-0 bg-gradient-to-r from-[#081230]/80 via-[#081230]/30 to-transparent" aria-hidden="true" />
          <div className="relative mx-auto max-w-6xl px-4 pt-10 sm:pt-12">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">{eyebrow}</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">{title}</h1>
            <p className="mt-2 max-w-xl text-sm text-blue-100 sm:text-base">{subtitle}</p>
          </div>
        </div>
      </section>
      <div className="relative z-10 -mt-24 space-y-6 sm:-mt-28">{children}</div>
    </>
  );
}

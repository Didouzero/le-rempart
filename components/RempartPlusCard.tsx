import Image from "next/image";
import Link from "next/link";
import { HideForPlus } from "@/components/PlusProvider";

/** Rempart+ en une seule carte, au bas de l'accueil ; l'offre complète est sur /s-abonner. */
export function RempartPlusCard() {
  return (
    <HideForPlus>
      <section
        className="relative mt-14 block overflow-hidden rounded-lg bg-ink px-5 py-10 text-paper shadow-[var(--shadow-soft)] sm:px-10 sm:py-12"
        aria-label="Le Rempart+"
      >
        <Image
          src="/rempart-plus-hero.jpg"
          alt=""
          fill
          sizes="(min-width: 1024px) 72rem, 100vw"
          className="object-cover object-[center_35%]"
        />
        <div className="pointer-events-none absolute inset-0 bg-black/76" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/55 via-black/20 to-black/35" />
        <div className="relative z-10">
          <p className="font-display text-[0.95rem] tracking-[0.16em] text-accent">Le Rempart+</p>
          <h2 className="font-headline mt-3 max-w-3xl text-[2.1rem] leading-[1.08] sm:text-5xl">
            L&apos;information que les autres n&apos;ont pas.
          </h2>
          <p className="mt-4 max-w-2xl text-base text-white/80 sm:text-lg">
            Deux enquêtes exclusives par semaine, le Brief approfondi chaque matin et aucune publicité.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-5">
            <Link
              href="/s-abonner"
              className="font-display inline-flex items-center rounded-lg bg-accent px-6 py-3 text-[1rem] tracking-[0.07em] text-ink no-underline hover:bg-accent-deep hover:no-underline"
            >
              Je m&apos;abonne
            </Link>
            <p className="text-sm text-white/70">
              <span className="font-display mr-2 text-2xl tracking-[0.04em] text-accent">4,90&nbsp;€</span>
              / mois, sans engagement
            </p>
          </div>
        </div>
      </section>
    </HideForPlus>
  );
}

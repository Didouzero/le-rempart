import { CrownIcon } from "@/components/BrandIcons";
import { CoverImg } from "@/components/CoverImg";
import { CountedLink } from "@/components/PlusTracking";
import type { PromoDossier } from "@/lib/dossier-promo";
import { dossierPath } from "@/lib/seo";
import { keepNumbers } from "@/lib/nbsp";

/** Encadré « L'enquête du Rempart » : fin d'article, ou dernière enquête sur l'accueil (large). */
export function DossierPromo({
  dossier,
  kicker,
  event,
  large = false,
}: {
  dossier: PromoDossier;
  kicker: string;
  event: "enq-article" | "enq-accueil";
  large?: boolean;
}) {
  return (
    <aside aria-label={kicker} data-enquete-promo className={large ? undefined : "max-w-[42rem]"}>
      <CountedLink
        event={event}
        dossierId={dossier.publicId}
        href={dossierPath(dossier.publicId)}
        className={`group block rounded-lg border border-accent/45 bg-card/55 text-ink no-underline shadow-[var(--shadow-soft)] transition hover:border-accent hover:no-underline ${
          large ? "p-4 sm:p-5 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-center lg:gap-8" : "p-4 sm:grid sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center sm:gap-5"
        }`}
      >
        {dossier.coverImageUrl ? (
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl">
            <CoverImg
              url={dossier.coverImageUrl}
              alt=""
              sizes={large ? "(min-width: 1024px) 36rem, 100vw" : "(min-width: 640px) 14rem, 100vw"}
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
        <div className={large ? "mt-5 lg:mt-0" : "mt-4 sm:mt-0"}>
          <p className="font-display flex items-center gap-2 text-[0.8rem] tracking-[0.12em] text-gold">
            <CrownIcon className="h-4 w-4 shrink-0" />
            {kicker}
          </p>
          <p
            className={`font-headline mt-2 font-bold group-hover:text-gold ${
              large ? "text-[1.45rem] leading-[1.18] sm:text-[1.8rem]" : "text-[1.15rem] leading-[1.25]"
            }`}
          >
            {keepNumbers(dossier.title)}
          </p>
          {large ? <p className="mt-3 line-clamp-3 text-[0.98rem] leading-snug text-muted">{keepNumbers(dossier.excerpt)}</p> : null}
          <p className="font-display mt-3 text-[0.85rem] tracking-[0.08em] text-gold">Lire l&apos;enquête →</p>
        </div>
      </CountedLink>
    </aside>
  );
}

import Link from "next/link";
import { CandidateFace } from "@/components/presidentielle/CandidatePhoto";
import { candidatePath, deName } from "@/lib/presidentielle/election";
import { ficheFor } from "@/lib/presidentielle/roster";

/** Fiches programme des candidats cités par ces sujets, ceux du titre d'abord. */
export function candidateFiches(slugs: string[], title = "", max = 2) {
  const rank = (name: string) => {
    const i = title.indexOf(name.split(" ").slice(-1)[0]);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...new Set(slugs)]
    .map((s) => ficheFor(s))
    .filter((f): f is NonNullable<typeof f> => Boolean(f))
    .sort((a, b) => rank(a.name) - rank(b.name))
    .slice(0, max);
}

/**
 * Renvoi vers la fiche programme d'un candidat, sous un article ou sur la page d'un sujet qui le
 * concerne : chaque article sur un candidat mène à son programme (et lui donne du poids auprès
 * de Google). Rien ne s'affiche si aucun sujet n'a de fiche.
 */
export function CandidateProgramLinks({
  slugs,
  max = 2,
  title = "",
}: {
  slugs: string[];
  max?: number;
  /** Titre de l'article : les candidats qui y sont nommés passent en premier, dans l'ordre du titre. */
  title?: string;
}) {
  const fiches = candidateFiches(slugs, title, max);
  if (!fiches.length) return null;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fiches.map((f) => {
        const count = Object.values(f.themes).reduce((a, t) => a + (t?.measures?.length ?? 0), 0);
        return (
          <Link
            key={f.slug}
            href={candidatePath(f.slug)}
            className="pres-program-link group flex items-center gap-3.5 no-underline hover:no-underline"
          >
            {f.photo ? (
              <CandidateFace photo={f.photo} className="h-14 w-14 shrink-0 border-2 border-[#ffbd59]/60" />
            ) : null}
            <span className="min-w-0">
              <span className="font-display block text-[0.7rem] tracking-[0.14em] text-gold uppercase">
                Présidentielle 2027
              </span>
              <span className="font-headline block text-[1.05rem] leading-tight text-ink">
                Le programme {deName(f.name)}
              </span>
              <span className="mt-0.5 block text-[0.82rem] text-muted">
                {count} mesures clés, thème par thème{" "}
                <span aria-hidden className="inline-block text-accent transition-transform group-hover:translate-x-0.5">
                  →
                </span>
              </span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

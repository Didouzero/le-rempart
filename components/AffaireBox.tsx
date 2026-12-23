import Link from "next/link";
import { affaireForArticle, affairePath } from "@/lib/affaires";
import { articlePublicPath } from "@/lib/article-url";

/** Encadré « Suivre l'affaire » en fin d'article : page de référence et épisode précédent. */
export function AffaireBox({ publicId }: { publicId: number }) {
  const found = affaireForArticle(publicId);
  if (!found) return null;
  const { affaire, previous } = found;
  return (
    <aside
      aria-label="Suivre l'affaire"
      className="max-w-[42rem] rounded-lg border border-accent/45 bg-card/55 p-4 shadow-[var(--shadow-soft)] sm:p-5"
    >
      <p className="font-display text-[0.8rem] tracking-[0.12em] text-gold">Suivre l&apos;affaire</p>
      <p className="font-headline mt-2 text-[1.15rem] leading-[1.25] font-bold">
        <Link href={affairePath(affaire.slug)} className="text-ink no-underline hover:text-gold hover:underline">
          {affaire.title}
        </Link>
      </p>
      {previous ? (
        <p className="mt-3 text-[0.95rem] text-muted">
          Épisode précédent : <Link href={articlePublicPath(previous.id)}>{previous.label}</Link>
        </p>
      ) : null}
    </aside>
  );
}

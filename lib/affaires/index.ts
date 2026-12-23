import type { Affaire } from "./types";
import { VALENTIN_REY } from "./valentin-rey";

export type { Affaire } from "./types";

/** Affaires suivies. Une nouvelle affaire : un fichier ici, une ligne dans cette liste. */
export const AFFAIRES: Affaire[] = [VALENTIN_REY];

export function affairePath(slug: string): string {
  return `/affaires/${slug}`;
}

export function affaireBySlug(slug: string): Affaire | undefined {
  return AFFAIRES.find((a) => a.slug === slug);
}

/** Affaire d'un article, avec l'épisode précédent s'il y en a un. */
export function affaireForArticle(publicId: number) {
  for (const affaire of AFFAIRES) {
    const i = affaire.articles.findIndex((a) => a.id === publicId);
    if (i >= 0) return { affaire, previous: i > 0 ? affaire.articles[i - 1]! : null };
  }
  return null;
}

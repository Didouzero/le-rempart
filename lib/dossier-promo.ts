import { prisma, withDbTimeout } from "@/lib/prisma";

export type PromoDossier = {
  publicId: number;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
};

const select = { id: true, publicId: true, title: true, excerpt: true, coverImageUrl: true } as const;

/** Dernière enquête parue. */
export async function latestDossier(): Promise<PromoDossier | null> {
  return withDbTimeout(
    prisma.specialDossier.findFirst({ where: { publishedAt: { not: null } }, orderBy: { publishedAt: "desc" }, select }),
  );
}

/** Enquête d'origine d'un article gratuit, si elle est toujours en ligne. */
export async function dossierByPublicId(publicId: number): Promise<PromoDossier | null> {
  return withDbTimeout(prisma.specialDossier.findFirst({ where: { publicId, publishedAt: { not: null } }, select }));
}

/** Enquêtes réparties entre les articles qui n'en ont aucune sur leur sujet. */
const ROTATION = 5;

/** Une personne en commun rapproche plus qu'un thème ; un lieu seul ne rapproche pas. */
const WEIGHT: Record<string, number> = { personne: 3, organisation: 1, sujet: 1, lieu: 0 };
/** Une seule institution en commun (Conseil de Paris, Assemblée…) ne fait pas un même sujet. */
const MIN_SCORE = 2;

/**
 * Enquête à proposer sous un article : celle qui partage ses sujets (à égalité, la plus récente).
 * À défaut, une des dernières parues, selon le numéro de l'article : deux articles qui se suivent
 * n'affichent pas la même, et chacun garde la sienne jusqu'à la prochaine parution.
 */
export async function dossierForArticle(
  articleId: string,
  articlePublicId: number,
): Promise<{ dossier: PromoDossier; sameTopic: boolean } | null> {
  const tags = await withDbTimeout(prisma.articleTag.findMany({ where: { articleId }, select: { tagId: true } }));
  const shared = tags.length
    ? await withDbTimeout(
        prisma.dossierTag.findMany({
          where: { tagId: { in: tags.map((t) => t.tagId) }, dossier: { publishedAt: { not: null } } },
          select: { tag: { select: { kind: true } }, dossier: { select: { ...select, publishedAt: true } } },
        }),
      )
    : [];
  const scores = new Map<string, { score: number; at: number; dossier: PromoDossier }>();
  for (const { tag, dossier } of shared) {
    const { publishedAt, ...rest } = dossier;
    const entry = scores.get(dossier.id) ?? { score: 0, at: publishedAt?.getTime() ?? 0, dossier: rest };
    entry.score += WEIGHT[tag.kind] ?? 0;
    scores.set(dossier.id, entry);
  }
  const best = [...scores.values()].filter((s) => s.score >= MIN_SCORE).sort((a, b) => b.score - a.score || b.at - a.at)[0];
  if (best) return { dossier: best.dossier, sameTopic: true };
  const recent = await withDbTimeout(
    prisma.specialDossier.findMany({
      where: { publishedAt: { not: null } },
      orderBy: { publishedAt: "desc" },
      take: ROTATION,
      select,
    }),
  );
  return recent.length ? { dossier: recent[articlePublicId % recent.length], sameTopic: false } : null;
}

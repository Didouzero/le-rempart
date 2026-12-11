import { prisma, withDbTimeout } from "@/lib/prisma";

export type CampaignArticle = {
  id: string;
  publicId: number;
  title: string;
  excerpt: string;
  publishedAt: Date | null;
  coverImageUrl: string | null;
  category: string;
};

/** Derniers articles publiés portant l'un de ces sujets (le slug du sujet = celui du candidat). */
export async function articlesForTags(tagSlugs: string[], take = 8): Promise<CampaignArticle[]> {
  if (!tagSlugs.length) return [];
  try {
    return await withDbTimeout(
      prisma.article.findMany({
        where: { status: "published", tags: { some: { tag: { slug: { in: tagSlugs } } } } },
        orderBy: { publishedAt: "desc" },
        take,
        select: {
          id: true,
          publicId: true,
          title: true,
          excerpt: true,
          publishedAt: true,
          coverImageUrl: true,
          category: true,
        },
      }),
    );
  } catch {
    return [];
  }
}

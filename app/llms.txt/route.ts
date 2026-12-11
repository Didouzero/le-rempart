import { articlePublicUrl } from "@/lib/article-url";
import { ARTICLE_CATEGORIES, CATEGORY_META, categoryLabel, categoryPath } from "@/lib/categories";
import { candidatePath, ELECTION, themePath } from "@/lib/presidentielle/election";
import { comparableThemes, FICHES } from "@/lib/presidentielle/roster";
import { prisma, withDbTimeout } from "@/lib/prisma";
import { ABOUT_PATH, CHARTER_PATH, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/seo";

export const revalidate = 3600;

const RECENT = 40;

/** llms.txt (llmstxt.org) : présentation du média pour les moteurs et assistants d'IA. */
export async function GET() {
  let recent: Array<{ publicId: number; title: string; excerpt: string; category: string | null }> = [];
  try {
    recent = await withDbTimeout(
      prisma.article.findMany({
        where: { status: "published" },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        take: RECENT,
        select: { publicId: true, title: true, excerpt: true, category: true },
      }),
    );
  } catch (err) {
    console.error("llms.txt : articles indisponibles", err);
  }

  const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
  const lines = [
    `# ${SITE_NAME}`,
    "",
    `> ${oneLine(SITE_DESCRIPTION)}`,
    "",
    `${SITE_NAME} est un média d'actualité français en ligne, de droite assumée : immigration, justice, économie, politique. Chaque article cite ses sources (documents officiels, médias, déclarations publiques). Les enquêtes Rempart+ sont réservées aux abonnés.`,
    "",
    "## Le média",
    "",
    `- [Qui sommes-nous](${SITE_URL}${ABOUT_PATH}): rédaction et fondateur`,
    `- [Charte éditoriale](${SITE_URL}${CHARTER_PATH}): vérification, corrections, indépendance`,
    `- [Contact](${SITE_URL}/contact)`,
    "",
    "## Rubriques",
    "",
    ...ARTICLE_CATEGORIES.map(
      (c) => `- [${CATEGORY_META[c].label}](${SITE_URL}${categoryPath(c)}): ${oneLine(CATEGORY_META[c].description)}`,
    ),
    "",
    "## Présidentielle 2027",
    "",
    `- [Les candidats et leurs programmes](${SITE_URL}${ELECTION.path}): liste des candidats, dates clés, comparatifs par thème.`,
    ...Object.values(FICHES).map(
      (f) => `- [${f.name} : son programme](${SITE_URL}${candidatePath(f.slug)}): ${oneLine(f.standfirst)}`,
    ),
    ...comparableThemes().map(
      (t) => `- [${t.label} : ce que proposent les candidats](${SITE_URL}${themePath(t.key)})`,
    ),
    "",
    "## Derniers articles",
    "",
    ...recent.map(
      (a) =>
        `- [${oneLine(a.title)}](${articlePublicUrl(a.publicId, SITE_URL)})${a.category ? ` (${categoryLabel(a.category)})` : ""}: ${oneLine(a.excerpt)}`,
    ),
    "",
    "## Optional",
    "",
    `- [Plan du site](${SITE_URL}/sitemap.xml)`,
    `- [Sitemap Google Actualités](${SITE_URL}/news-sitemap.xml)`,
    `- [Flux RSS](${SITE_URL}/rss.xml)`,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

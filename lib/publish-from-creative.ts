import { allocateNextAuthorName } from "@/lib/authors";
import { articlePublicUrl, siteUrlBase } from "@/lib/article-url";
import { classifyArticleCategory, type ArticleCategory } from "@/lib/categories";
import { prepareSiteIllustration } from "@/lib/illustration";
import { resolveRelevantCoverUrl } from "@/lib/openverse";
import { prisma } from "@/lib/prisma";
import { absoluteUrl } from "@/lib/seo";
import { slugify } from "@/lib/slug";
import { withTimeout } from "@/lib/with-timeout";
import { utf8Text, utf8TextOrNull, isPostgresUtf8Error } from "@/lib/utf8";
import { revalidateArticle } from "@/lib/revalidate-article";

async function makeUniqueSlug(title: string) {
  const base = slugify(title);
  let candidate = base;
  let i = 2;
  while (true) {
    const existing = await prisma.article.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
    candidate = `${base}-${i}`;
    i += 1;
  }
}

export function siteUrl(): string {
  return siteUrlBase();
}

function detectImageMime(buffer: Buffer, declared?: string): string {
  if (
    declared &&
    declared.startsWith("image/") &&
    declared !== "application/octet-stream"
  ) {
    return declared;
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46
  ) {
    return "image/webp";
  }
  return "image/jpeg";
}

export type SavedArticle = {
  id: string;
  publicId: number;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  sourceText: string | null;
  sourceUrl: string | null;
  url: string;
  coverImageUrl: string | null;
  creative?: { buffer: Buffer; mime: string };
};

/** Enregistre un article déjà rédigé : illustration, slug, catégorie, auteur. */
export async function saveGeneratedArticle(input: {
  generated: { title: string; excerpt: string; content: string };
  sourceText: string;
  sourceUrl?: string;
  coverImageUrl?: string;
  coverImage?: { buffer: Buffer; mime: string };
  coverCaption?: string;
  /** Rubrique choisie par l'éditeur ; à défaut, classement automatique. */
  category?: ArticleCategory;
  image?: { buffer: Buffer; mime: string };
  notify?: (text: string) => Promise<void>;
}): Promise<SavedArticle> {
  const { generated, sourceUrl } = input;
  const notify = input.notify || (async () => {});

  const preparedCover = input.coverImage?.buffer.length
    ? await prepareSiteIllustration(input.coverImage)
    : null;
  const hasCoverFile = Boolean(preparedCover);
  await notify(
    hasCoverFile
      ? "Illustration : fichier reçu."
      : input.coverImageUrl?.trim()
        ? "Illustration : URL fournie."
        : "Recherche d'illustration site…",
  );
  const providedCover = input.coverImageUrl?.trim() || "";
  const coverImageUrl = providedCover
    ? providedCover
    : hasCoverFile
      ? null
      : await withTimeout(
          resolveRelevantCoverUrl({
            title: generated.title,
            excerpt: generated.excerpt,
          }),
          28_000,
          "Timeout illustration",
        ).catch((err) => {
          console.error(err);
          return null;
        });

  const slug = await makeUniqueSlug(generated.title);
  const creativeMime = input.image
    ? detectImageMime(input.image.buffer, input.image.mime)
    : null;

  const storeBlob =
    input.image &&
    input.image.buffer.length > 0 &&
    input.image.buffer.length < 4_000_000;

  const category =
    input.category ||
    classifyArticleCategory({
      title: generated.title,
      excerpt: generated.excerpt,
      content: generated.content,
    });

  const authorName = await allocateNextAuthorName();

  const payload = {
    title: utf8Text(generated.title, 500),
    excerpt: utf8Text(generated.excerpt, 1500),
    content: utf8Text(generated.content, 80_000),
    sourceText: utf8Text(input.sourceText, 12000),
    sourceUrl: utf8TextOrNull(sourceUrl, 2000),
    slug,
    category,
    authorName,
    status: "published" as const,
    publishedAt: new Date(),
    coverImageUrl: utf8TextOrNull(coverImageUrl, 2000),
    coverImageMime: storeBlob ? creativeMime : null,
    coverImageData: storeBlob ? Buffer.from(input.image!.buffer) : null,
    illustrationMime: preparedCover ? preparedCover.mime : null,
    illustrationData: preparedCover
      ? Buffer.from(preparedCover.buffer)
      : null,
    coverCaption: utf8TextOrNull(input.coverCaption?.trim() || null, 400),
  };

  let article;
  try {
    article = await prisma.article.create({ data: payload });
  } catch (err) {
    if (!isPostgresUtf8Error(err)) throw err;
    console.error("article.create UTF8 — retry without creative blob", err);
    article = await prisma.article.create({
      data: {
        ...payload,
        coverImageMime: null,
        coverImageData: null,
      },
    });
  }

  if (hasCoverFile) {
    const hosted = absoluteUrl(`/api/media/${article.id}/illustration`);
    article = await prisma.article.update({
      where: { id: article.id },
      data: { coverImageUrl: hosted },
    });
  }
  revalidateArticle(article.publicId);

  return {
    id: article.id,
    publicId: article.publicId,
    slug: article.slug,
    title: article.title,
    excerpt: article.excerpt,
    content: article.content,
    sourceText: article.sourceText,
    sourceUrl: article.sourceUrl,
    url: articlePublicUrl(article.publicId, siteUrl()),
    coverImageUrl: article.coverImageUrl,
    creative: input.image
      ? { buffer: input.image.buffer, mime: creativeMime || "image/jpeg" }
      : undefined,
  };
}

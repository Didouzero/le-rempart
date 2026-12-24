import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { AffaireBox } from "@/components/AffaireBox";
import { affaireForArticle } from "@/lib/affaires";
import { NewsletterSignup } from "@/components/NewsletterSignup";
import { ArticleBody } from "@/components/ArticleBody";
import { Caption, captionText } from "@/components/CoverCaption";
import { CoverImg } from "@/components/CoverImg";
import { JsonLd } from "@/components/JsonLd";
import { DossierPromo } from "@/components/DossierPromo";
import { ReadingBar } from "@/components/ReadingBar";
import { RelatedArticles } from "@/components/RelatedArticles";
import { ArticleViewBeacon } from "@/components/ArticleViewBeacon";
import { NewsletterNudge } from "@/components/NewsletterNudge";
import { ArticleEndMeta, Byline, readingMinutesOf, wasUpdated } from "@/components/ArticleMeta";
import { articleAuthorName, SITE_AUTHOR } from "@/lib/authors";
import { articlePublicPath, articlePublicUrl } from "@/lib/article-url";
import {
  categoryLabel,
  categoryPath,
  type ArticleCategory,
} from "@/lib/categories";
import { prisma, withDbTimeout } from "@/lib/prisma";
import { splitDossierBox } from "@/lib/dossier-box";
import { dossierByPublicId, dossierForArticle } from "@/lib/dossier-promo";
import { findRelatedArticles } from "@/lib/related-articles";
import {
  absoluteUrl,
  breadcrumbJsonLd,
  buildPageMetadata,
  newsArticleJsonLd,
  SITE_OG_IMAGE,
  SITE_NAME,
} from "@/lib/seo";
import { nudgePitch } from "@/lib/nudge-pitch";
import { hostedIllustrationSize } from "@/lib/illustration-size";
import { articleTags, tagPath, type TagWithCount } from "@/lib/tags";
import { keepNumbers } from "@/lib/nbsp";

type Props = {
  params: Promise<{ id: string }>;
};

// Servie depuis le cache CDN : régénérée toutes les 5 minutes, ou aussitôt après
// une publication ou une correction (lib/revalidate-article.ts).
// Rafraîchi à chaque publication ou correction (revalidateArticle) ; sinon une fois par jour.
export const revalidate = 86400;

/** Aucune page générée au build : chaque article est mis en cache à sa première visite. */
export function generateStaticParams() {
  return [];
}

type ArticleRow = {
  id: string;
  publicId: number;
  title: string;
  excerpt: string;
  content: string;
  authorName: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
  coverImageUrl: string | null;
  coverCaption: string | null;
  category: ArticleCategory;
};

/** Mémorisée le temps d'un rendu : métadonnées et page partagent la même requête. */
const findByPublicId = cache(async function findByPublicId(
  publicId: number,
): Promise<ArticleRow | null> {
  return withDbTimeout(
    prisma.article.findFirst({
      where: { publicId, status: "published" },
      select: {
        id: true,
        publicId: true,
        title: true,
        excerpt: true,
        content: true,
        authorName: true,
        publishedAt: true,
        updatedAt: true,
        coverImageUrl: true,
        coverCaption: true,
        category: true,
      },
    }),
  );
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const asNumber = Number(id);
  if (!Number.isInteger(asNumber) || asNumber <= 0) {
    return { title: SITE_NAME };
  }
  const article = await findByPublicId(asNumber);
  if (!article) return { title: "Article introuvable" };

  const path = articlePublicPath(article.publicId);
  const url = articlePublicUrl(article.publicId);
  const imageUrl = article.coverImageUrl || absoluteUrl(SITE_OG_IMAGE);
  const section = categoryLabel(article.category);
  const author = articleAuthorName(article.authorName);
  const imageSize = hostedIllustrationSize(article.coverImageUrl, article.id);

  return {
    ...buildPageMetadata({
      title: article.title,
      description: article.excerpt,
      path,
      ogType: "article",
      image: imageUrl,
      imageAlt: article.title,
      imageSize,
    }),
    authors: [
      author === SITE_AUTHOR.name
        ? { name: author, url: absoluteUrl(SITE_AUTHOR.path) }
        : { name: author },
    ],
    // Le template ajoute déjà « — Le Rempart » ; OG title = titre seul + siteName
    openGraph: {
      title: article.title,
      description: article.excerpt,
      type: "article",
      url,
      siteName: SITE_NAME,
      locale: "fr_FR",
      publishedTime: article.publishedAt?.toISOString(),
      modifiedTime: article.updatedAt?.toISOString(),
      section,
      authors: [author],
      images: [{ url: imageUrl, alt: article.title, ...(imageSize ?? {}) }],
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description: article.excerpt,
      images: [imageUrl],
    },
  };
}

export default async function ArticlePage({ params }: Props) {
  const { id } = await params;
  const asNumber = Number(id);

  if (!Number.isInteger(asNumber) || asNumber <= 0) {
    const bySlug = await withDbTimeout(
      prisma.article.findFirst({
        where: { slug: id, status: "published" },
        select: { publicId: true },
      }),
    );
    if (bySlug) permanentRedirect(articlePublicPath(bySlug.publicId));
    notFound();
  }

  // Une panne de base lève une erreur : le cache garde la version précédente au lieu d'un 404.
  const article = await findByPublicId(asNumber);

  if (!article) {
    // Un 404 reste en cache plusieurs minutes, et Vercel peut le resservir après la
    // publication : Facebook lit alors une page d'erreur et l'aperçu du lien est
    // générique. Pour un numéro encore libre ou un article pas encore publié, on lève
    // une erreur, qui n'est jamais mise en cache. Seuls les quelques numéros qui suivent
    // le dernier article sont concernés : au-delà, un robot qui tâtonne reçoit un 404
    // et la Search Console ne compte pas d'erreurs serveur.
    const [row, latest] = await Promise.all([
      withDbTimeout(
        prisma.article.findUnique({ where: { publicId: asNumber }, select: { id: true } }),
      ),
      withDbTimeout(prisma.article.aggregate({ _max: { publicId: true } })),
    ]);
    const max = latest._max.publicId ?? 0;
    if (row || (asNumber > max && asNumber <= max + 5)) {
      throw new Error(`Article ${asNumber} pas encore publié`);
    }
    notFound();
  }

  let related: Awaited<ReturnType<typeof findRelatedArticles>> = [];
  try {
    related = await findRelatedArticles({
      excludeId: article.id,
      category: article.category,
      title: article.title,
      excerpt: article.excerpt,
    });
  } catch {
    related = [];
  }

  let tags: TagWithCount[] = [];
  try {
    tags = await articleTags(article.id);
  } catch {
    tags = [];
  }

  // Article gratuit : l'enquête dont il est tiré, à la place de l'encadré en texte enregistré avec lui.
  const box = splitDossierBox(article.content);
  const origin = box ? await dossierByPublicId(box.dossierId).catch(() => null) : null;
  const content = box && origin ? box.body : article.content;

  // Un seul encadré : l'enquête d'origine, sinon l'affaire suivie. Un article qui cite déjà une
  // enquête n'en montre pas d'autre.
  const affaire = origin ? null : affaireForArticle(article.publicId);
  const promo = origin || affaire || /\/dossiers\/\d+/.test(article.content)
    ? null
    : await dossierForArticle(article.id, article.publicId).catch(() => null);

  const url = articlePublicUrl(article.publicId);
  const section = categoryLabel(article.category);
  const rubriquePath = categoryPath(article.category);
  const author = articleAuthorName(article.authorName);
  const imageSize = hostedIllustrationSize(article.coverImageUrl, article.id);
  // Temps de lecture (230 mots par minute) et date de mise à jour, affichée
  // seulement pour une vraie correction, au moins une heure après la publication.
  const readingMinutes = readingMinutesOf(content);
  const updated = wasUpdated(article.publishedAt, article.updatedAt);

  return (
    <article className="animate-fade-up">
      <JsonLd
        data={newsArticleJsonLd({
          title: article.title,
          excerpt: article.excerpt,
          url,
          imageUrl: article.coverImageUrl,
          publishedAt: article.publishedAt,
          updatedAt: article.updatedAt,
          section,
          authorName: author,
          imageSize,
          tags: tags.map((t) => ({
            name: t.name,
            kind: t.kind,
            url: absoluteUrl(tagPath(t.slug)),
          })),
          imageCaption: article.coverCaption,
        })}
      />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Dernières news", path: "/" },
          { name: section, path: rubriquePath },
          { name: article.title, path: articlePublicPath(article.publicId) },
        ])}
      />

      {/* Colonne de lecture centrée : fil d'Ariane, titre, photo et texte alignés. */}
      <div className="mx-auto max-w-[44rem]">
        {/* Repères fixes (article-*) : les zones sans pub réglées dans AdSense s'y accrochent, ne pas les renommer. */}
        <header id="article-tete" className="mb-8">
          {/* La rubrique une seule fois, en surtitre ; la date est dans la signature. */}
          <p className="section-kicker">
            <span className="live-dot" aria-hidden />
            <Link
              href={rubriquePath}
              className="text-inherit no-underline hover:underline"
            >
              {section}
            </Link>
          </p>
          <h1 id="article-titre" className="font-headline mt-4 text-[1.9rem] leading-[1.1] sm:text-[2.35rem] md:text-[2.75rem]">
            {keepNumbers(article.title)}
          </h1>
          <p className="article-standfirst mt-5">{keepNumbers(article.excerpt)}</p>

          <Byline
            author={author}
            publishedAt={article.publishedAt}
            updatedAt={updated ? article.updatedAt : null}
            readingMinutes={readingMinutes}
            shareUrl={url}
            shareTitle={article.title}
          />
        </header>

        {article.coverImageUrl ? (
          <figure className="mb-10">
            {/* 16:9 comme les illustrations demandées (1600 × 900) : jamais rognée. */}
            <div className="media-frame aspect-[16/9] w-full shadow-[var(--shadow-soft)]">
              <CoverImg
                url={article.coverImageUrl}
                alt={
                  article.coverCaption
                    ? captionText(article.coverCaption)
                    : article.title
                }
                sizes="(min-width: 800px) 48rem, 100vw"
                priority
                className="h-full w-full object-cover"
              />
            </div>
            {article.coverCaption ? (
              <figcaption className="mt-2 text-sm italic text-muted">
                <Caption source={article.coverCaption} />
              </figcaption>
            ) : null}
          </figure>
        ) : null}

        {/* Plus de colonnes de pub autour du texte : la lecture d'abord. */}
        <div id="article-texte" className="article-dropcap">
          <ArticleBody content={content} showNewsletterCta={false} />
        </div>
        {/* Fin d'article : un seul encadré, les articles à lire ensuite, la newsletter, puis le reste en petit. */}
        <footer id="article-fin" className="mt-10 max-w-[42rem] space-y-10">
          {origin ? (
            <DossierPromo dossier={origin} kicker="L'enquête complète · Rempart+" event="enq-article" />
          ) : affaire ? (
            <AffaireBox publicId={article.publicId} />
          ) : promo ? (
            <DossierPromo
              dossier={promo.dossier}
              kicker={promo.sameTopic ? "Notre enquête sur le sujet · Rempart+" : "L'enquête du Rempart · Rempart+"}
              event="enq-article"
            />
          ) : null}
          <RelatedArticles articles={related} title="À lire ensuite" inColumn />
          <NewsletterSignup source="article-end" />
          <ArticleEndMeta tags={tags} title={article.title} url={url} showAuthor={author === SITE_AUTHOR.name} />
        </footer>
        <ReadingBar start="#article-tete" end="#article-fin" />
        <ArticleViewBeacon publicId={article.publicId} />
        <NewsletterNudge
          pitch={nudgePitch({ title: article.title, category: article.category, tags, affaire: affaireForArticle(article.publicId)?.affaire })}
        />
      </div>
    </article>
  );
}

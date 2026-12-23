import type { Metadata } from "next";
import { siteUrlBase } from "@/lib/article-url";
import { SITE_AUTHOR } from "@/lib/authors";
import type { ArticleCategory } from "@/lib/categories";
import { illustrationCrops } from "@/lib/cover-image";
import { rssAlternateTypes } from "@/lib/rss-links";

export const SITE_NAME = "Le Rempart";
export const SITE_TAGLINE = "Le média de droite assumé";
export const SITE_DOMAIN = "le-rempart.org";
export const SITE_URL = "https://www.le-rempart.org";
export const SITE_DESCRIPTION =
  "Actualité, enquêtes exclusives et analyses sans filtre : immigration, justice, économie, politique. Le Rempart, le média de droite assumé et indépendant.";
export const SITE_DEFAULT_TITLE = "Le Rempart — Le média de droite assumé";
/** Image de partage par défaut (accueil, rubriques, pages sans illustration). */
export const SITE_OG_IMAGE = "/og-image.png";
export const SITE_OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;
/** Logo carré (favicon) — signal marque / publisher Google. */
export const SITE_LOGO_SQUARE = "/favicon.png";
/** Wordmark horizontal — partages / footer. */
export const SITE_LOGO_WORDMARK = "/logo-wordmark.png";

export function absoluteUrl(path = "/"): string {
  const base = siteUrlBase().replace(/\/$/, "") || SITE_URL;
  if (!path || path === "/") return base;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

const FACEBOOK_PAGE =
  process.env.NEXT_PUBLIC_FACEBOOK_PAGE_URL?.trim() ||
  "https://www.facebook.com/934711579721830";

/** Métadonnées page standard (title, description, canonical, OG, Twitter). */
export function buildPageMetadata(input: {
  title: string;
  description: string;
  path: string;
  /** Titre exact sans le template « — Le Rempart ». */
  absoluteTitle?: boolean;
  ogType?: "website" | "article";
  image?: string | null;
  imageAlt?: string;
  /** Dimensions réelles de l'image (og:image:width / height). */
  imageSize?: { width: number; height: number } | null;
  /** Rubrique dont le flux RSS est annoncé en plus du flux général. */
  feedCategory?: ArticleCategory;
  noIndex?: boolean;
}): Metadata {
  const url = absoluteUrl(input.path);
  const image = input.image || absoluteUrl(SITE_OG_IMAGE);
  const imageSize = input.image ? input.imageSize : SITE_OG_IMAGE_SIZE;
  const title = input.absoluteTitle
    ? { absolute: input.title }
    : input.title;

  return {
    title,
    description: input.description,
    applicationName: SITE_NAME,
    authors: [{ name: SITE_AUTHOR.name, url: absoluteUrl(SITE_AUTHOR.path) }],
    creator: SITE_NAME,
    publisher: SITE_NAME,
    alternates: { canonical: url, types: rssAlternateTypes(input.feedCategory) },
    ...(input.noIndex
      ? { robots: { index: false, follow: true, googleBot: { index: false, follow: true } } }
      : {}),
    openGraph: {
      type: input.ogType || "website",
      locale: "fr_FR",
      siteName: SITE_NAME,
      title: input.absoluteTitle
        ? input.title
        : `${input.title} — ${SITE_NAME}`,
      description: input.description,
      url,
      images: [
        {
          url: image,
          alt: input.imageAlt || SITE_NAME,
          ...(imageSize ?? {}),
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: input.absoluteTitle
        ? input.title
        : `${input.title} — ${SITE_NAME}`,
      description: input.description,
      images: [image],
    },
  };
}

/** Identifiants stables : relient articles, auteur et éditeur dans le graphe Google. */
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const AUTHOR_ID = `${SITE_URL}${SITE_AUTHOR.path}#person`;
export const ABOUT_PATH = "/qui-sommes-nous";
export const CHARTER_PATH = "/charte-editoriale";

function publisherRef() {
  return {
    "@type": "NewsMediaOrganization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    url: absoluteUrl("/"),
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(SITE_LOGO_SQUARE),
      width: 512,
      height: 512,
    },
  };
}

/** Schema Person du rédacteur en chef (page auteur, articles, organisation). */
export function authorPersonJsonLd() {
  return {
    "@type": "Person",
    "@id": AUTHOR_ID,
    name: SITE_AUTHOR.name,
    url: absoluteUrl(SITE_AUTHOR.path),
    jobTitle: SITE_AUTHOR.jobTitle,
    description: SITE_AUTHOR.bio,
    ...(SITE_AUTHOR.photo ? { image: absoluteUrl(SITE_AUTHOR.photo) } : {}),
    worksFor: { "@id": ORGANIZATION_ID },
  };
}

export function organizationJsonLd() {
  const url = absoluteUrl("/");
  return {
    "@context": "https://schema.org",
    "@type": "NewsMediaOrganization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    alternateName: "Le Rempart Média",
    url,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(SITE_LOGO_SQUARE),
      width: 512,
      height: 512,
    },
    image: absoluteUrl(SITE_LOGO_WORDMARK),
    sameAs: [
      FACEBOOK_PAGE,
      "https://x.com/rempart_media",
    ].filter(Boolean),
    foundingDate: "2025",
    // Lève l'homonymie avec d'autres titres « Le Rempart » (hebdo de Windsor, Ontario) : média français, en français.
    foundingLocation: { "@type": "Place", name: "Paris, France" },
    areaServed: { "@type": "Country", name: "France" },
    knowsLanguage: "fr-FR",
    description: SITE_DESCRIPTION,
    founder: { "@id": AUTHOR_ID },
    // Politiques éditoriales lues par Google pour juger un éditeur de presse (Google Actualités).
    publishingPrinciples: absoluteUrl(CHARTER_PATH),
    verificationFactCheckingPolicy: absoluteUrl(`${CHARTER_PATH}#verification`),
    correctionsPolicy: absoluteUrl(`${CHARTER_PATH}#corrections`),
    actionableFeedbackPolicy: absoluteUrl(`${CHARTER_PATH}#corrections`),
    ethicsPolicy: absoluteUrl(CHARTER_PATH),
    ownershipFundingInfo: absoluteUrl(`${CHARTER_PATH}#independance`),
    masthead: absoluteUrl(ABOUT_PATH),
    email: "contact@le-rempart.org",
    address: {
      "@type": "PostalAddress",
      streetAddress: "Impasse du Docteur-Jacques-Bertillon",
      postalCode: "75008",
      addressLocality: "Paris",
      addressCountry: "FR",
    },
  };
}

/**
 * Schema WebSite — signal principal du « site name » Google.
 * Ne pas mettre le domaine en alternateName : Google le choisit alors
 * à la place de la marque (c’est exactement le fallback documenté).
 */
export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    alternateName: "Le Rempart Média",
    // Même forme que l'URL d'accueil indexée par Google (barre finale).
    url: `${absoluteUrl("/")}/`,
    inLanguage: "fr-FR",
    publisher: publisherRef(),
  };
}

const CC_LICENSES: Array<[RegExp, string]> = [
  [/\bCC0\b|domaine public|public domain/i, "https://creativecommons.org/publicdomain/zero/1.0/"],
  [/\bCC[ -]BY[ -]SA[ -]?(\d\.\d)\b/i, "https://creativecommons.org/licenses/by-sa/$1/"],
  [/\bCC[ -]BY[ -]?(\d\.\d)\b/i, "https://creativecommons.org/licenses/by/$1/"],
];

/**
 * Crédit de l'illustration tiré de sa légende (« … Photo : Alain Jocard, AFP »), pour que
 * Google Images l'affiche sous la photo. Sans « Photo : » ni « Crédit : », rien n'est transmis.
 */
export function photoCredit(caption?: string | null): Record<string, unknown> | null {
  if (!caption) return null;
  const plain = caption.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  const m = plain.match(/(?:^|[\s.])(?:Photos?|Crédits?(?: photo)?|©)\s*:?\s*(.+?)\s*\.?\s*$/i);
  const credit = m?.[1]?.replace(/\s+/g, " ").trim();
  if (!credit || credit.length < 2) return null;
  // « Alain Jocard, AFP » ou « Kremlin.ru / Wikimedia Commons, CC BY 4.0 » : l'auteur
  // d'abord, puis l'agence ou la plateforme, puis la licence, qui n'est pas un auteur.
  const parts = credit
    .split(/\s*[,/]\s*/)
    .filter((part) => part && !CC_LICENSES.some(([re]) => re.test(part)));
  const creatorName = parts[0] || credit;
  const isPerson = parts.length > 1 && !/\.|\b(AFP|SIPA|Reuters|AP|MaxPPP|Wiki\w*)\b/i.test(creatorName);
  let license: string | undefined;
  for (const [re, url] of CC_LICENSES) {
    const found = credit.match(re);
    if (found) {
      license = url.replace("$1", found[1] || "");
      break;
    }
  }
  return {
    creditText: credit,
    creator: { "@type": isPerson ? "Person" : "Organization", name: creatorName },
    copyrightNotice: credit,
    ...(license ? { license } : {}),
  };
}

export function newsArticleJsonLd(input: {
  title: string;
  excerpt: string;
  url: string;
  imageUrl: string | null;
  publishedAt: Date | null;
  updatedAt: Date | null;
  section: string;
  authorName?: string | null;
  imageSize?: { width: number; height: number } | null;
  /** false pour une enquête Rempart+ : seul un aperçu est servi aux non-abonnés. */
  accessibleForFree?: boolean;
  /** Sujets de l'article (pages /sujets) : keywords et about. */
  tags?: Array<{ name: string; kind: string; url: string }>;
  /** Légende de l'illustration : son crédit est repris pour Google Images. */
  imageCaption?: string | null;
}) {
  const published =
    input.publishedAt?.toISOString() || new Date().toISOString();
  const modified = input.updatedAt?.toISOString() || published;
  const image = input.imageUrl || absoluteUrl(SITE_OG_IMAGE);
  const author = input.authorName?.trim() || SITE_AUTHOR.name;
  const credit = input.imageUrl ? photoCredit(input.imageCaption) : null;

  return {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: input.title,
    description: input.excerpt,
    // 16:9, 4:3 et 1:1 : Google choisit le format selon l'emplacement (À la une, Discover).
    image: [
      input.imageUrl && (input.imageSize || credit)
        ? { "@type": "ImageObject", url: image, ...(input.imageSize || {}), ...(credit || {}) }
        : image,
      ...(input.imageUrl ? illustrationCrops(input.imageUrl) : []).map((crop) => ({
        "@type": "ImageObject",
        ...crop,
        ...(credit || {}),
      })),
    ],
    datePublished: published,
    dateModified: modified,
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": input.url,
    },
    author:
      author === SITE_AUTHOR.name
        ? authorPersonJsonLd()
        : { "@type": "Person", name: author },
    publisher: publisherRef(),
    articleSection: input.section,
    ...(input.tags?.length
      ? {
          keywords: input.tags.map((t) => t.name).join(", "),
          about: input.tags.map((t) => ({
            "@type":
              t.kind === "personne"
                ? "Person"
                : t.kind === "organisation"
                  ? "Organization"
                  : t.kind === "lieu"
                    ? "Place"
                    : "Thing",
            name: t.name,
            url: t.url,
          })),
        }
      : {}),
    inLanguage: "fr-FR",
    isAccessibleForFree: input.accessibleForFree ?? true,
    // Balisage « contenu payant » de Google : la partie réservée est repérée par sa classe,
    // pour que le texte servi à Googlebot ne passe pas pour du cloaking.
    ...(input.accessibleForFree === false
      ? {
          hasPart: {
            "@type": "WebPageElement",
            isAccessibleForFree: false,
            cssSelector: `.${PAYWALL_CLASS}`,
          },
        }
      : {}),
  };
}

/** Classe du bloc réservé aux abonnés Rempart+, citée par le balisage hasPart. */
export const PAYWALL_CLASS = "rempart-paywall";

/** Dernier maillon du fil d'Ariane : titre raccourci. */
export function breadcrumbTitle(title: string): string {
  const t = title.replace(/\s+/g, " ").trim();
  if (t.length <= 33) return t;
  return `${t.slice(0, 33).trimEnd()}...`;
}

/** Adresse publique courte d'une enquête Rempart+ : /dossiers/12. */
export function dossierPath(publicId: number): string {
  return `/dossiers/${publicId}`;
}

/** Page d'abonnement ; avec une enquête, elle rappelle ce que le lecteur voulait lire. */
export function subscribePath(dossierId?: number): string {
  return dossierId ? `/s-abonner?enquete=${dossierId}` : "/s-abonner";
}

export function breadcrumbJsonLd(
  items: Array<{ name: string; path: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function collectionPageJsonLd(input: {
  name: string;
  description: string;
  path: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: input.name,
    description: input.description,
    url: absoluteUrl(input.path),
    isPartOf: {
      "@type": "WebSite",
      name: SITE_NAME,
      url: absoluteUrl("/"),
    },
    inLanguage: "fr-FR",
  };
}

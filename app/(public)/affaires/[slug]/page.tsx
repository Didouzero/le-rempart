import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { Caption, captionText } from "@/components/CoverCaption";
import { CoverImg } from "@/components/CoverImg";
import { JsonLd } from "@/components/JsonLd";
import { ShareButtons } from "@/components/ShareButtons";
import { AFFAIRES, affaireBySlug, affairePath } from "@/lib/affaires";
import { articlePublicPath, articlePublicUrl } from "@/lib/article-url";
import { prisma, withDbTimeout } from "@/lib/prisma";
import { absoluteUrl, breadcrumbJsonLd, buildPageMetadata, ORGANIZATION_ID } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

// Contenu dans le code (lib/affaires) : seule la photo vient de la base.
export const revalidate = 86400;
export const dynamicParams = false;

export function generateStaticParams() {
  return AFFAIRES.map((a) => ({ slug: a.slug }));
}

const coverOf = cache(async (publicId?: number) => {
  if (!publicId) return null;
  try {
    return await withDbTimeout(
      prisma.article.findFirst({
        where: { publicId, status: "published" },
        select: { coverImageUrl: true, coverCaption: true },
      }),
    );
  } catch {
    return null;
  }
});

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T12:00:00Z`),
  );

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const a = affaireBySlug(slug);
  if (!a) return {};
  const cover = await coverOf(a.photoArticle);
  return buildPageMetadata({
    title: a.title,
    absoluteTitle: true,
    description: a.description,
    path: affairePath(a.slug),
    ogType: "article",
    image: cover?.coverImageUrl ?? null,
    imageAlt: a.title,
  });
}

const H2 = "font-headline mt-10 text-[1.55rem] leading-tight";
const inline = { p: ({ children }: { children?: React.ReactNode }) => <>{children}</> };

function Text({ children }: { children: string }) {
  return <ReactMarkdown components={inline}>{children}</ReactMarkdown>;
}

export default async function AffairePage({ params }: Props) {
  const { slug } = await params;
  const a = affaireBySlug(slug);
  if (!a) notFound();
  const cover = await coverOf(a.photoArticle);
  const url = absoluteUrl(affairePath(a.slug));

  return (
    <article className="mx-auto max-w-[44rem] animate-fade-up">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: a.title,
          description: a.description,
          url,
          mainEntityOfPage: url,
          datePublished: a.publishedOn,
          dateModified: a.updatedOn,
          inLanguage: "fr-FR",
          isAccessibleForFree: true,
          ...(cover?.coverImageUrl ? { image: cover.coverImageUrl } : {}),
          author: { "@id": ORGANIZATION_ID },
          publisher: { "@id": ORGANIZATION_ID },
          hasPart: a.articles.map((x) => ({ "@type": "NewsArticle", url: articlePublicUrl(x.id), headline: x.label })),
        }}
      />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Dernières news", path: "/" },
          { name: "Affaires suivies", path: "/affaires" },
          { name: `Affaire ${a.name}`, path: affairePath(a.slug) },
        ])}
      />

      <header className="mb-8">
        <nav aria-label="Fil d'Ariane" className="mb-4 text-sm text-muted">
          <Link href="/">Dernières news</Link> › <Link href="/affaires">Affaires suivies</Link> › Affaire {a.name}
        </nav>
        <p className="section-kicker">
          <span className="live-dot" aria-hidden />
          {a.closed ? "Affaire close" : "Affaire suivie"}
        </p>
        <h1 className="font-headline mt-4 text-[1.9rem] leading-[1.1] sm:text-[2.35rem] md:text-[2.75rem]">{a.title}</h1>
        <p className="mt-4 text-sm text-muted">
          Mis à jour le <time dateTime={a.updatedOn}>{longDate(a.updatedOn)}</time>
        </p>
      </header>

      {cover?.coverImageUrl ? (
        <figure className="mb-8">
          <div className="media-frame aspect-[16/9] w-full shadow-[var(--shadow-soft)]">
            <CoverImg
              url={cover.coverImageUrl}
              alt={cover.coverCaption ? captionText(cover.coverCaption) : a.title}
              sizes="(min-width: 800px) 48rem, 100vw"
              priority
              className="h-full w-full object-cover"
            />
          </div>
          {cover.coverCaption ? (
            <figcaption className="mt-2 text-sm text-muted italic">
              <Caption source={cover.coverCaption} />
            </figcaption>
          ) : null}
        </figure>
      ) : null}

      <div className="text-[1.08rem] leading-relaxed">
        <section aria-labelledby="essentiel">
          <h2 id="essentiel" className="font-headline text-[1.55rem] leading-tight">L&apos;essentiel</h2>
          {a.essential.map((p) => (
            <p key={p} className="mt-3"><Text>{p}</Text></p>
          ))}
        </section>

        <section aria-labelledby="ou-en-est">
          <h2 id="ou-en-est" className={H2}>Où en est l&apos;affaire au {longDate(a.updatedOn)}</h2>
          {a.status.map((p) => (
            <p key={p} className="mt-3"><Text>{p}</Text></p>
          ))}
        </section>

        <section aria-labelledby="chronologie">
          <h2 id="chronologie" className={H2}>La chronologie de l&apos;affaire {a.name}</h2>
          <ol className="mt-5 list-none space-y-5 border-l-2 border-accent/45 p-0 pl-5">
            {a.timeline.map((e) => (
              <li key={e.date}>
                <time dateTime={e.date} className="font-display block text-[0.9rem] tracking-[0.08em] text-gold">
                  {longDate(e.date)}
                </time>
                <Text>{e.text}</Text>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="qui">
          <h2 id="qui" className={H2}>Qui est qui</h2>
          <ul className="mt-4 list-none space-y-3 p-0">
            {a.people.map((p) => (
              <li key={p.name}>
                <strong>{p.name}</strong>, {p.role}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="suite">
          <h2 id="suite" className={H2}>La prochaine étape</h2>
          {a.next.map((p) => (
            <p key={p} className="mt-3"><Text>{p}</Text></p>
          ))}
        </section>

        <section aria-labelledby="articles">
          <h2 id="articles" className={H2}>Tous nos articles sur l&apos;affaire</h2>
          <ul className="mt-4 list-none p-0">
            {[...a.articles].reverse().map((x) => (
              <li key={x.id} className="border-t border-rule py-3">
                <Link href={articlePublicPath(x.id)} className="font-headline font-semibold">{x.label}</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <footer className="mt-10">
        <ShareButtons url={url} title={a.title} />
      </footer>
    </article>
  );
}

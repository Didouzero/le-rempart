import type { Metadata } from "next";
import Link from "next/link";
import { CoverImg } from "@/components/CoverImg";
import { JsonLd } from "@/components/JsonLd";
import { affairePath, affairesByUpdate } from "@/lib/affaires";
import { prisma, withDbTimeout } from "@/lib/prisma";
import { breadcrumbJsonLd, buildPageMetadata, collectionPageJsonLd } from "@/lib/seo";

// Liste dans le code (lib/affaires) : seules les photos viennent de la base.
export const revalidate = 86400;

const TITLE = "Les affaires suivies";
const DESCRIPTION =
  "Les affaires que Le Rempart suit dans la durée : pour chacune, l'essentiel, la chronologie, où en est l'enquête et la prochaine étape.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: "/affaires",
});

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T12:00:00Z`),
  );

async function coversOf(ids: number[]): Promise<Map<number, string>> {
  try {
    const rows = await withDbTimeout(
      prisma.article.findMany({
        where: { publicId: { in: ids }, status: "published" },
        select: { publicId: true, coverImageUrl: true },
      }),
    );
    return new Map(rows.flatMap((r) => (r.coverImageUrl ? [[r.publicId, r.coverImageUrl] as const] : [])));
  } catch {
    return new Map();
  }
}

export default async function AffairesPage() {
  const affaires = affairesByUpdate();
  const covers = await coversOf(affaires.flatMap((a) => (a.photoArticle ? [a.photoArticle] : [])));

  return (
    <div className="mx-auto max-w-[44rem] animate-fade-up">
      <JsonLd data={collectionPageJsonLd({ name: TITLE, description: DESCRIPTION, path: "/affaires" })} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Dernières news", path: "/" },
          { name: "Affaires suivies", path: "/affaires" },
        ])}
      />
      <header className="mb-8">
        <p className="section-kicker">
          <span className="live-dot" aria-hidden />
          Affaires
        </p>
        <h1 className="font-headline mt-2 text-4xl sm:text-5xl">{TITLE}</h1>
        <div className="gold-rule animate-line-grow mt-3 max-w-xs" />
        <p className="mt-4 text-base text-muted">{DESCRIPTION}</p>
      </header>

      <ul className="list-none space-y-5 p-0">
        {affaires.map((a) => {
          const cover = a.photoArticle ? covers.get(a.photoArticle) : undefined;
          return (
            <li key={a.slug}>
              <Link
                href={affairePath(a.slug)}
                className={`group block rounded-lg border border-accent/45 bg-card/55 p-4 text-ink no-underline shadow-[var(--shadow-soft)] transition hover:border-accent hover:no-underline ${
                  cover ? "sm:grid sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center sm:gap-5" : ""
                }`}
              >
                {cover ? (
                  <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl">
                    <CoverImg
                      url={cover}
                      alt=""
                      sizes="(min-width: 640px) 14rem, 100vw"
                      className="h-full w-full object-cover"
                    />
                  </div>
                ) : null}
                <div className={cover ? "mt-4 sm:mt-0" : ""}>
                  <p className="font-display text-[0.8rem] tracking-[0.12em] text-gold">
                    {a.closed ? "Affaire close" : "Affaire suivie"} · {a.articles.length} articles
                  </p>
                  <h2 className="font-headline mt-2 text-[1.25rem] leading-[1.25] font-bold group-hover:text-gold">
                    {a.title}
                  </h2>
                  <p className="mt-2 text-sm text-muted">
                    Mis à jour le <time dateTime={a.updatedOn}>{longDate(a.updatedOn)}</time>
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

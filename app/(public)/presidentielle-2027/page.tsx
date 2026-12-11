import type { Metadata } from "next";
import Link from "next/link";
import { ArticleCard } from "@/components/ArticleCard";
import { JsonLd } from "@/components/JsonLd";
import { ThemeIcon } from "@/components/presidentielle/ThemeIcon";
import { articlesForTags } from "@/lib/presidentielle/articles";
import { candidatePath, ELECTION, themePath } from "@/lib/presidentielle/election";
import { comparableThemes, FICHES, ROSTER } from "@/lib/presidentielle/roster";
import { absoluteUrl, breadcrumbJsonLd, buildPageMetadata, collectionPageJsonLd } from "@/lib/seo";

export const revalidate = 600;

const TITLE = "Présidentielle 2027 : les candidats et leurs programmes";
const DESCRIPTION =
  "Tous les candidats à l'élection présidentielle de 2027, leurs programmes thème par thème (sécurité, immigration, impôts, retraites, énergie) et les dates clés de la campagne.";

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  description: DESCRIPTION,
  path: ELECTION.path,
});

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T12:00:00Z`),
  );

function daysUntil(iso: string): number {
  return Math.ceil((Date.parse(`${iso}T06:00:00Z`) - Date.now()) / 86_400_000);
}

function initials(name: string): string {
  return name
    .split(/[\s-]+/)
    .filter((w) => /^[A-ZÉÈ]/.test(w))
    .map((w) => w[0])
    .slice(0, 2)
    .join("");
}

export default async function ElectionPage() {
  const main = ROSTER.filter((r) => r.main);
  const others = ROSTER.filter((r) => !r.main);
  const themes = comparableThemes();
  // Articles d'un candidat, ou du sujet « Présidentielle 2027 » lui-même.
  const articles = await articlesForTags([...ROSTER.map((r) => r.slug), "presidentielle-2027"], 6);
  const days = daysUntil(ELECTION.firstRound);

  return (
    <div className="mx-auto max-w-6xl animate-fade-up">
      <JsonLd data={collectionPageJsonLd({ name: TITLE, description: DESCRIPTION, path: ELECTION.path })} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Fiches des candidats à la présidentielle 2027",
          itemListElement: Object.values(FICHES).map((f, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: absoluteUrl(candidatePath(f.slug)),
            name: f.name,
          })),
        }}
      />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Dernières news", path: "/" },
          { name: ELECTION.label, path: ELECTION.path },
        ])}
      />

      <header className="border-b-[3px] border-ink pb-7">
        <p className="pres-kicker">Élection présidentielle · 18 avril et 2 mai 2027</p>
        <h1 className="font-headline mt-3 max-w-4xl text-[2.2rem] leading-[1.08] sm:text-[3rem]">{TITLE}</h1>
        <p className="article-standfirst mt-4 max-w-3xl">
          Qui se présente, ce que chacun propose et ce que les programmes ne disent pas. Des fiches tenues à jour
          pendant toute la campagne.
        </p>
      </header>

      <dl className="grid grid-cols-1 border-b border-rule sm:grid-cols-3">
        {[
          ["Fin des parrainages", longDate(ELECTION.sponsorshipDeadline)],
          ["Premier tour", days > 0 ? `${longDate(ELECTION.firstRound)} · J-${days}` : longDate(ELECTION.firstRound)],
          ["Second tour", longDate(ELECTION.secondRound)],
        ].map(([label, value]) => (
          <div key={label} className="border-rule px-4 py-4 sm:border-r sm:last:border-r-0">
            <dt className="font-display text-[0.75rem] tracking-[0.14em] text-muted uppercase">{label}</dt>
            <dd className="font-headline mt-1 text-[1.15rem] font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      {themes.length ? (
        <section className="py-6" aria-labelledby="comparer">
          <h2 id="comparer" className="font-display mb-3 text-[0.85rem] tracking-[0.16em] text-accent uppercase">
            Comparer les programmes
          </h2>
          <div className="flex flex-wrap gap-2">
            {themes.map((t) => (
              <Link key={t.key} href={themePath(t.key)} className="pres-chip">
                <ThemeIcon theme={t.key} size={30} />
                {t.label}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="py-6" aria-labelledby="candidats">
        <h2 id="candidats" className="font-headline mb-5 text-[1.8rem]">
          Les principaux candidats
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {main.map((r) => {
            const fiche = FICHES[r.slug];
            const card = (
              <>
                {fiche?.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={fiche.photo.url}
                    alt={`Portrait de ${r.name}`}
                    loading="lazy"
                    className="aspect-[4/3] w-full rounded-t-[var(--radius)] object-cover object-top"
                  />
                ) : (
                  <div className="pres-monogram aspect-[4/3] w-full rounded-t-[var(--radius)] text-4xl">
                    {initials(r.name)}
                  </div>
                )}
                <div className="px-4 pt-3 pb-4">
                  <p className="font-headline text-[1.2rem] leading-tight font-bold">{r.name}</p>
                  <p className="mt-0.5 text-sm text-muted">
                    {r.party} · {r.family}
                  </p>
                  <p className="mt-2 text-xs text-muted">{r.status}</p>
                  <p
                    className={`font-display mt-3 text-[0.8rem] tracking-[0.12em] uppercase ${fiche ? "text-accent" : "text-muted"}`}
                  >
                    {fiche ? "Voir son programme →" : "Fiche en préparation"}
                  </p>
                </div>
              </>
            );
            return (
              <li key={r.slug} className="pres-card overflow-hidden">
                {fiche ? (
                  <Link href={candidatePath(r.slug)} className="block text-ink no-underline hover:no-underline">
                    {card}
                  </Link>
                ) : (
                  card
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="py-6" aria-labelledby="autres">
        <h2 id="autres" className="font-headline mb-4 text-[1.4rem]">
          Les autres candidats déclarés
        </h2>
        <ul className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
          {others.map((r) => (
            <li key={r.slug} className="border-t border-rule py-2.5">
              <span className="font-semibold">{r.name}</span>
              <span className="text-sm text-muted"> · {r.party}</span>
              <span className="block text-xs text-muted">{r.status}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-muted">
          Liste relue le {longDate(ELECTION.rosterCheckedOn)} d&apos;après les candidatures annoncées publiquement. La
          liste officielle sera arrêtée par le Conseil constitutionnel après la clôture des parrainages, le{" "}
          {longDate(ELECTION.sponsorshipDeadline)}.
        </p>
      </section>

      {articles.length ? (
        <section className="py-6" aria-labelledby="campagne">
          <h2 id="campagne" className="font-headline mb-2 text-[1.6rem]">
            La campagne au jour le jour
          </h2>
          <div>
            {articles.map((a, i) => (
              <ArticleCard
                key={a.id}
                id={a.id}
                publicId={a.publicId}
                title={a.title}
                excerpt={a.excerpt}
                publishedAt={a.publishedAt}
                category={a.category}
                hasCover={Boolean(a.coverImageUrl)}
                coverUrl={a.coverImageUrl}
                index={i}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

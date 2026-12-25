import type { Metadata } from "next";
import Link from "next/link";
import { ArticleCard } from "@/components/ArticleCard";
import { JsonLd } from "@/components/JsonLd";
import { CandidatePhoto } from "@/components/presidentielle/CandidatePhoto";
import { ElectionHero } from "@/components/presidentielle/ElectionHero";
import { ThemeIcon } from "@/components/presidentielle/ThemeIcon";
import { articlesForTags } from "@/lib/presidentielle/articles";
import { candidatePath, ELECTION, themePath } from "@/lib/presidentielle/election";
import { comparableThemes, FICHES, ROSTER, WITHDRAWN_FICHES } from "@/lib/presidentielle/roster";
import { absoluteUrl, breadcrumbJsonLd, buildPageMetadata, collectionPageJsonLd } from "@/lib/seo";

export const revalidate = 3600;

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${iso}T12:00:00Z`),
  );

// Titre calqué sur les recherches (« liste candidats présidentielle 2027 ») ;
// description autonome, citable seule (nombre, date de relecture, thèmes).
const TITLE = "Liste des candidats à la présidentielle 2027 et leurs programmes";
const DESCRIPTION = `Les ${ROSTER.length} candidats à l'élection présidentielle de 2027 recensés au ${longDate(ELECTION.rosterCheckedOn)}, de Marine Le Pen à Jean-Luc Mélenchon, et leurs programmes comparés thème par thème : sécurité, immigration, impôts, retraites, énergie.`;

export const metadata: Metadata = buildPageMetadata({
  title: TITLE,
  absoluteTitle: true,
  description: DESCRIPTION,
  path: ELECTION.path,
});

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

      {/* Ouverture : le compte à rebours et les visages, tout de suite. */}
      <ElectionHero />

      {/* Les dates en une phrase autonome : c'est ce que citent les moteurs et les IA. */}
      <p className="mt-6 max-w-3xl leading-relaxed">
        Le premier tour de l&apos;élection présidentielle de 2027 a lieu le dimanche{" "}
        <time dateTime={ELECTION.firstRound}>{longDate(ELECTION.firstRound)}</time> et le second tour le dimanche{" "}
        <time dateTime={ELECTION.secondRound}>{longDate(ELECTION.secondRound)}</time>. L&apos;Élysée a avancé le scrutin
        d&apos;une semaine le 23 décembre 2026. Chaque candidat doit réunir 500 parrainages d&apos;élus avant le{" "}
        <time dateTime={ELECTION.sponsorshipDeadline}>{longDate(ELECTION.sponsorshipDeadline)}</time> à 18 heures.
        L&apos;État rembourse ensuite une partie des{" "}
        <Link href="/articles/681">frais de campagne des candidats à la présidentielle</Link> : au plus 800&nbsp;423 euros
        jusqu&apos;à 5&nbsp;% des voix, 8 millions au-dessus et 10,69 millions pour un finaliste.
      </p>

      {themes.length ? (
        <section className="pt-10" aria-labelledby="comparer">
          <h2 id="comparer" className="font-headline text-[1.7rem] sm:text-[2rem]">
            Comparer les programmes, thème par thème
          </h2>
          <p className="mt-1 text-muted">Ce que propose chaque candidat, côte à côte.</p>
          <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
            {themes.map((t) => {
              const count = Object.values(FICHES).filter((f) => f.themes[t.key]?.measures?.length).length;
              return (
                <li key={t.key}>
                  <Link href={themePath(t.key)} className="pres-theme-tile flex flex-col items-center justify-center text-center">
                    <ThemeIcon theme={t.key} size={46} />
                    <span>
                      <span className="block font-headline mt-2.5 text-[1.05rem] font-bold sm:mt-3 sm:text-[1.1rem]">{t.label}</span>
                      <span className="mt-0.5 block text-[0.78rem] text-muted">{count} candidats</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="pt-12" aria-labelledby="candidats">
        <h2 id="candidats" className="font-headline text-[1.7rem] sm:text-[2rem]">
          Les principaux candidats
        </h2>
        <p className="mt-1 text-muted">Leur programme complet, mesure par mesure, et notre lecture.</p>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {main.map((r) => {
            const fiche = FICHES[r.slug];
            const photo = fiche?.photo ?? r.photo;
            const count = fiche ? Object.values(fiche.themes).reduce((a, t) => a + (t?.measures?.length ?? 0), 0) : 0;
            const card = (
              <>
                <div className="relative aspect-[4/3] overflow-hidden">
                  {photo ? (
                    <span className={`block h-full w-full ${fiche ? "" : "grayscale brightness-75"}`}>
                      <CandidatePhoto
                        photo={photo}
                        alt={`Portrait de ${r.name}`}
                        className="transition-transform duration-500 group-hover:scale-[1.04]"
                      />
                    </span>
                  ) : (
                    <div className="pres-monogram h-full w-full text-4xl">{initials(r.name)}</div>
                  )}
                  {count ? (
                    <span className="font-display absolute bottom-2 left-2 rounded bg-[#0a0a0a]/80 px-2 py-0.5 text-[0.72rem] tracking-[0.1em] text-[#ffbd59] uppercase backdrop-blur">
                      {count} mesures clés
                    </span>
                  ) : (
                    <span className="font-display absolute bottom-2 left-2 rounded bg-[#ffbd59] px-2 py-0.5 text-[0.72rem] tracking-[0.1em] text-[#141210] uppercase">
                      Fiche à venir
                    </span>
                  )}
                </div>
                <div className="px-3.5 pt-3 pb-3.5 sm:px-4">
                  <p className="font-headline text-[1.08rem] leading-tight font-bold sm:text-[1.2rem]">{r.name}</p>
                  <p className="mt-1 text-[0.82rem] leading-snug text-muted">{r.party}</p>
                  <p
                    className={`font-display mt-2.5 text-[0.76rem] tracking-[0.12em] uppercase ${fiche ? "text-accent" : "text-muted"}`}
                  >
                    {fiche ? "Son programme →" : r.status}
                  </p>
                </div>
              </>
            );
            return (
              <li key={r.slug} className="pres-card overflow-hidden transition-shadow hover:shadow-[var(--shadow-soft)]">
                {fiche ? (
                  <Link href={candidatePath(r.slug)} className="group block text-ink no-underline hover:no-underline">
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

      <section className="pt-12" aria-labelledby="autres">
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
        {Object.keys(WITHDRAWN_FICHES).length ? (
          <p className="mt-4 text-sm">
            <span className="font-semibold">Ont renoncé :</span>{" "}
            {Object.values(WITHDRAWN_FICHES).map((f, i) => (
              <span key={f.slug}>
                {i ? ", " : ""}
                <Link href={candidatePath(f.slug)}>{f.name}</Link>
                {f.withdrawn?.supports && FICHES[f.withdrawn.supports]
                  ? ` (soutient ${FICHES[f.withdrawn.supports]!.name})`
                  : ""}
              </span>
            ))}
            .
          </p>
        ) : null}
        <p className="mt-4 text-sm text-muted">
          Liste relue le {longDate(ELECTION.rosterCheckedOn)} d&apos;après les candidatures annoncées publiquement. La
          liste officielle sera arrêtée par le Conseil constitutionnel après la clôture des parrainages, le{" "}
          {longDate(ELECTION.sponsorshipDeadline)}.
        </p>
      </section>

      {articles.length ? (
        <section className="pt-12 pb-4" aria-labelledby="campagne">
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

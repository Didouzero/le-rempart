import type { Metadata } from "next";
import Link from "next/link";
import { ArticleCard } from "@/components/ArticleCard";
import { JsonLd } from "@/components/JsonLd";
import { CandidatePhoto } from "@/components/presidentielle/CandidatePhoto";
import { CountdownDays } from "@/components/presidentielle/CountdownDays";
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

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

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

      {/* Ouverture : le compte à rebours et les visages, tout de suite. */}
      <header className="pres-hero marble-band relative overflow-hidden rounded-[var(--radius)] px-5 pt-7 pb-6 text-white sm:px-8 sm:pt-9">
        <div className="grid items-end gap-6 lg:grid-cols-[1fr_auto]">
          <div>
            <p className="pres-kicker !text-[#ffbd59]">Élection présidentielle 2027</p>
            <h1 className="font-headline mt-3 text-[2.1rem] leading-[1.05] text-white sm:text-[3.2rem]">
              Les candidats et leurs programmes
            </h1>
            <p className="mt-3 max-w-2xl text-[1.02rem] leading-relaxed text-white/75 sm:text-[1.1rem]">
              Qui se présente, ce que chacun propose, ce que les programmes ne disent pas. Des fiches tenues à jour
              jusqu&apos;au second tour.
            </p>
          </div>
          <div className="flex flex-col gap-4 lg:items-end lg:gap-2 lg:text-right">
            <p className="leading-none">
              <span className="font-display block whitespace-nowrap text-[3.4rem] leading-none text-[#ffbd59] sm:text-[4.6rem]">
                J-<CountdownDays date={ELECTION.firstRound} initial={days} />
              </span>
              <span className="font-display mt-1 block text-[0.8rem] tracking-[0.16em] text-white/70 uppercase">
                avant le premier tour
              </span>
            </p>
            <dl className="grid w-full grid-cols-3 gap-3 border-t border-white/10 pt-3 text-left text-[0.78rem] text-white/70 lg:w-auto lg:border-0 lg:pt-0 lg:text-right">
              {[
                ["Parrainages", shortDate(ELECTION.sponsorshipDeadline)],
                ["1er tour", shortDate(ELECTION.firstRound)],
                ["2e tour", shortDate(ELECTION.secondRound)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-display tracking-[0.08em]">{label}</dt>
                  <dd className="font-headline mt-0.5 whitespace-nowrap text-[1rem] font-bold text-white">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {/* Trombinoscope : un accès direct à chaque fiche. */}
        <ul className="pres-faces mt-7 flex gap-3 overflow-x-auto pb-1 lg:justify-between lg:gap-0 lg:overflow-visible">
          {main.map((r) => {
            const fiche = FICHES[r.slug];
            const photo = fiche?.photo ?? r.photo;
            const face = photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo.url} alt="" loading="lazy" className="h-full w-full object-cover object-top" />
            ) : (
              <span className="font-headline text-lg text-[#ffbd59]">{initials(r.name)}</span>
            );
            const body = (
              <>
                <span className="pres-face">{face}</span>
                <span className="mt-1.5 block w-[4.8rem] text-center text-[0.72rem] leading-tight text-white/85">
                  {r.name.split(" ").slice(-1)[0] === "Pen" ? "Le Pen" : r.name.replace(/^\S+\s/, "")}
                </span>
              </>
            );
            return (
              <li key={r.slug} className="shrink-0">
                {fiche ? (
                  <Link href={candidatePath(r.slug)} className="group block no-underline hover:no-underline" title={r.name}>
                    {body}
                  </Link>
                ) : (
                  <span className="block opacity-60" title={`${r.name} : fiche en préparation`}>
                    {body}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </header>

      {themes.length ? (
        <section className="pt-10" aria-labelledby="comparer">
          <h2 id="comparer" className="font-headline text-[1.7rem] sm:text-[2rem]">
            Comparer les programmes, thème par thème
          </h2>
          <p className="mt-1 text-muted">Ce que propose chaque candidat, côte à côte.</p>
          <ul className="mt-5 grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
            {themes.map((t) => {
              const count = Object.values(FICHES).filter((f) => f.themes[t.key]?.measures?.length).length;
              return (
                <li key={t.key}>
                  <Link href={themePath(t.key)} className="pres-theme-tile flex items-center gap-3 sm:flex-col sm:justify-center sm:gap-0 sm:text-center">
                    <ThemeIcon theme={t.key} size={46} />
                    <span>
                      <span className="block font-headline text-[1.05rem] font-bold sm:mt-3 sm:text-[1.1rem]">{t.label}</span>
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
                    <CandidatePhoto
                      photo={photo}
                      alt={`Portrait de ${r.name}`}
                      className="transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="pres-monogram h-full w-full text-4xl">{initials(r.name)}</div>
                  )}
                  {count ? (
                    <span className="font-display absolute bottom-2 left-2 rounded bg-[#0a0a0a]/80 px-2 py-0.5 text-[0.72rem] tracking-[0.1em] text-[#ffbd59] uppercase backdrop-blur">
                      {count} mesures
                    </span>
                  ) : null}
                </div>
                <div className="px-3.5 pt-3 pb-3.5 sm:px-4">
                  <p className="font-headline text-[1.08rem] leading-tight font-bold sm:text-[1.2rem]">{r.name}</p>
                  <p className="mt-1 text-[0.82rem] leading-snug text-muted">{r.party}</p>
                  <p
                    className={`font-display mt-2.5 text-[0.76rem] tracking-[0.12em] uppercase ${fiche ? "text-accent" : "text-muted"}`}
                  >
                    {fiche ? "Son programme →" : "Fiche en préparation"}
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

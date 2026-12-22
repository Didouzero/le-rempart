import type { Metadata } from "next";
import Link from "next/link";
import { CandidateFace } from "@/components/presidentielle/CandidatePhoto";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { MeasureList } from "@/components/presidentielle/MeasureList";
import { ThemeIcon } from "@/components/presidentielle/ThemeIcon";
import { candidatePath, deName, ELECTION, themePath } from "@/lib/presidentielle/election";
import { comparableThemes, FICHES, ROSTER } from "@/lib/presidentielle/roster";
import { isThemeKey, stripCitations, type ThemeKey, themeMeta, THEMES } from "@/lib/presidentielle/themes";
import { breadcrumbJsonLd, buildPageMetadata, collectionPageJsonLd } from "@/lib/seo";

type Props = { params: Promise<{ theme: string }> };

export const revalidate = 3600;

export function generateStaticParams() {
  return THEMES.map((t) => ({ theme: t.key }));
}

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`));

/** Fiches qui ont des mesures sur ce thème, dans l'ordre de la liste des candidats. */
function themeFiches(theme: ThemeKey) {
  return ROSTER.map((r) => FICHES[r.slug]).filter((f) => f && f.themes[theme]?.measures?.length);
}

function texts(theme: ThemeKey) {
  const meta = themeMeta(theme)!;
  // Titre en forme de question, comme la recherche et les questions posées aux IA.
  const title = `${meta.label} : que proposent les candidats à la présidentielle 2027 ?`;
  const fiches = themeFiches(theme);
  let description = `Le programme de chaque candidat à la présidentielle 2027 sur ${meta.long}, mesure par mesure, avec notre lecture.`;
  if (fiches.length >= 2) {
    const range = `${deName(fiches[0]!.name)} à ${fiches[fiches.length - 1]!.name}`.replace(/^d/, "D");
    const updated = fiches.map((f) => f!.updatedAt).sort().at(-1)!;
    description = `${range}, les propositions de ${fiches.length} candidats à la présidentielle 2027 sur ${meta.long}, comparées mesure par mesure. Dernière fiche mise à jour le ${longDate(updated)}.`;
  }
  return { meta, title, description };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { theme } = await params;
  if (!isThemeKey(theme)) return {};
  const { title, description } = texts(theme);
  // Tant que moins de deux candidats sont couverts, la page n'a rien à comparer : hors index.
  const thin = !comparableThemes().some((t) => t.key === theme);
  return buildPageMetadata({ title, absoluteTitle: true, description, path: themePath(theme), noIndex: thin });
}

export default async function ThemePage({ params }: Props) {
  const { theme } = await params;
  if (!isThemeKey(theme)) notFound();
  const { meta, title, description } = texts(theme);
  const fiches = themeFiches(theme);
  const others = comparableThemes().filter((t) => t.key !== theme);

  return (
    <div className="mx-auto max-w-5xl animate-fade-up">
      <JsonLd data={collectionPageJsonLd({ name: title, description, path: themePath(theme) })} />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Dernières news", path: "/" },
          { name: ELECTION.label, path: ELECTION.path },
          { name: meta.label, path: themePath(theme) },
        ])}
      />

      <header className="pres-hero marble-band flex items-start gap-5 rounded-[var(--radius)] px-5 py-7 text-white sm:px-8 sm:py-9">
        <ThemeIcon theme={theme} size={76} className="pres-ico-hero mt-1 hidden sm:inline-flex" />
        <div>
          <Link href={ELECTION.path} className="pres-kicker !text-[#ffbd59] no-underline hover:no-underline">
            {ELECTION.label} · Comparatif
          </Link>
          <h1 className="font-headline mt-3 text-[1.9rem] leading-[1.1] text-white sm:text-[2.6rem]">{title}</h1>
          <p className="mt-3 max-w-2xl text-[1.02rem] leading-relaxed text-white/75">{description}</p>
        </div>
      </header>

      {fiches.length ? (
        <section className="pt-8" aria-labelledby="apercu">
          <h2 id="apercu" className="font-display text-[0.85rem] tracking-[0.16em] text-accent uppercase">
            En un coup d&apos;œil
          </h2>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {fiches.map((f) => {
              const stance = f!.stances.find((x) => x.theme === theme);
              const n = f!.themes[theme]!.measures.length;
              return (
                <li key={f!.slug}>
                  <a href={`#${f!.slug}`} className="pres-glance">
                    {f!.photo ? (
                      <CandidateFace photo={f!.photo} className="h-11 w-11 shrink-0" />
                    ) : (
                      <span className="pres-monogram h-11 w-11 shrink-0 rounded-full text-sm">
                        {f!.name.split(" ").map((w) => w[0]).filter((c) => /[A-ZÉ]/.test(c)).slice(0, 2).join("")}
                      </span>
                    )}
                    <span className="min-w-0">
                      <span className="block font-headline font-bold leading-tight">{f!.name}</span>
                      <span className="block truncate text-[0.85rem] text-muted">
                        {stance ? stance.label : `${n} mesure${n > 1 ? "s" : ""}`}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {fiches.length === 0 ? (
        <p className="py-10 text-muted">Les premières fiches arrivent. Revenez bientôt.</p>
      ) : (
        <div className="space-y-5 py-7">
          {fiches.map((f) => {
            const block = f!.themes[theme]!;
            const stance = f!.stances.find((s) => s.theme === theme);
            return (
              <section key={f!.slug} id={f!.slug} className="pres-card scroll-mt-24 px-5 pt-5 pb-4 sm:px-6">
                <div className="flex flex-wrap items-center gap-3">
                  {f!.photo ? (
                    <CandidateFace photo={f!.photo} className="h-14 w-14 shrink-0" />
                  ) : null}
                  <div>
                    <h2 className="font-headline text-[1.4rem] leading-tight">
                      <Link href={`${candidatePath(f!.slug)}#${theme}`} className="text-ink no-underline hover:underline">
                        {f!.name}
                      </Link>
                    </h2>
                    <p className="text-sm text-muted">{f!.party}</p>
                  </div>
                  {stance ? (
                    <span className="ml-auto text-right">
                      <span className="pres-stance-theme">Sa position</span>
                      <span className="pres-stance-label">{stance.label}</span>
                    </span>
                  ) : null}
                </div>
                <MeasureList measures={block.measures} visible={5} />
                {block.reading ? (
                  <p className="pres-reading">
                    <span className="pres-reading-label">Notre lecture</span>
                    {stripCitations(block.reading.replace(/^Notre lecture\s*:\s*/i, ""))}
                  </p>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {others.length ? (
        <nav className="border-t border-rule py-6" aria-label="Autres thèmes">
          <p className="font-display mb-3 text-[0.85rem] tracking-[0.16em] text-accent uppercase">Les autres thèmes</p>
          <div className="flex flex-wrap gap-2">
            {others.map((t) => (
              <Link key={t.key} href={themePath(t.key)} className="pres-chip">
                <ThemeIcon theme={t.key} size={30} />
                {t.label}
              </Link>
            ))}
          </div>
        </nav>
      ) : null}
    </div>
  );
}

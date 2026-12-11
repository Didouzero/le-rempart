import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/JsonLd";
import { ThemeIcon } from "@/components/presidentielle/ThemeIcon";
import { candidatePath, ELECTION, themePath } from "@/lib/presidentielle/election";
import { comparableThemes, FICHES, ROSTER } from "@/lib/presidentielle/roster";
import { isThemeKey, themeMeta, THEMES } from "@/lib/presidentielle/themes";
import { breadcrumbJsonLd, buildPageMetadata, collectionPageJsonLd } from "@/lib/seo";

type Props = { params: Promise<{ theme: string }> };

export const revalidate = 600;

export function generateStaticParams() {
  return THEMES.map((t) => ({ theme: t.key }));
}

function texts(theme: string) {
  const meta = themeMeta(theme)!;
  const title = `${meta.label} : ce que proposent les candidats à la présidentielle 2027`;
  const description = `Le programme de chaque candidat à la présidentielle 2027 sur ${meta.long}, mesure par mesure et sources à l'appui.`;
  return { meta, title, description };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { theme } = await params;
  if (!isThemeKey(theme)) return {};
  const { title, description } = texts(theme);
  // Tant que moins de deux candidats sont couverts, la page n'a rien à comparer : hors index.
  const thin = !comparableThemes().some((t) => t.key === theme);
  return buildPageMetadata({ title, description, path: themePath(theme), noIndex: thin });
}

export default async function ThemePage({ params }: Props) {
  const { theme } = await params;
  if (!isThemeKey(theme)) notFound();
  const { meta, title, description } = texts(theme);
  // Même ordre que la liste des candidats.
  const fiches = ROSTER.map((r) => FICHES[r.slug]).filter((f) => f && f.themes[theme]?.measures?.length);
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

      <header className="flex items-start gap-5 border-b-[3px] border-ink pb-7">
        <ThemeIcon theme={theme} size={72} className="mt-1 hidden sm:inline-flex" />
        <div>
          <Link href={ELECTION.path} className="pres-kicker no-underline hover:no-underline">
            {ELECTION.label} · Comparatif
          </Link>
          <h1 className="font-headline mt-3 text-[2rem] leading-[1.1] sm:text-[2.6rem]">{title}</h1>
          <p className="article-standfirst mt-4">{description}</p>
        </div>
      </header>

      {fiches.length === 0 ? (
        <p className="py-10 text-muted">Les premières fiches arrivent. Revenez bientôt.</p>
      ) : (
        <div className="space-y-5 py-7">
          {fiches.map((f) => {
            const block = f!.themes[theme]!;
            const stance = f!.stances.find((s) => s.theme === theme);
            return (
              <section key={f!.slug} className="pres-card px-5 pt-5 pb-4 sm:px-6">
                <div className="flex flex-wrap items-center gap-3">
                  {f!.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={f!.photo.url} alt="" className="h-12 w-12 rounded-full object-cover object-top" />
                  ) : null}
                  <div>
                    <h2 className="font-headline text-[1.4rem] leading-tight">
                      <Link href={`${candidatePath(f!.slug)}#${theme}`} className="text-ink no-underline hover:underline">
                        {f!.name}
                      </Link>
                    </h2>
                    <p className="text-sm text-muted">{f!.party}</p>
                  </div>
                  {stance ? <span className={`pres-pill pres-pill-${stance.tone}`}>{stance.label}</span> : null}
                </div>
                <ul className="mt-3">
                  {block.measures.map((m) => (
                    <li key={m.title} className="border-t border-rule py-2.5 leading-relaxed first:border-t-0">
                      <strong>{m.title}.</strong> {m.text}{" "}
                      {m.url ? (
                        <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-sm text-muted">
                          ({m.source})
                        </a>
                      ) : (
                        <span className="text-sm text-muted">({m.source})</span>
                      )}
                    </li>
                  ))}
                </ul>
                {block.reading ? (
                  <p className="pres-reading">
                    <span className="pres-reading-label">Notre lecture</span>
                    {block.reading.replace(/^Notre lecture\s*:\s*/i, "")}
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

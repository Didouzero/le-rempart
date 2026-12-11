import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { JsonLd } from "@/components/JsonLd";
import { ThemeIcon } from "@/components/presidentielle/ThemeIcon";
import { articlePublicPath } from "@/lib/article-url";
import { articlesForTags } from "@/lib/presidentielle/articles";
import { candidatePath, ELECTION, themePath } from "@/lib/presidentielle/election";
import { FICHES, ficheFor } from "@/lib/presidentielle/roster";
import { THEMES, themeMeta, type ThemeKey } from "@/lib/presidentielle/themes";
import type { CandidateFiche } from "@/lib/presidentielle/types";
import { absoluteUrl, breadcrumbJsonLd, buildPageMetadata, ORGANIZATION_ID } from "@/lib/seo";
import { slugify } from "@/lib/slug";

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 600;

export function generateStaticParams() {
  return Object.keys(FICHES).map((slug) => ({ slug }));
}

const longDate = (iso?: string) =>
  iso
    ? new Intl.DateTimeFormat("fr-FR", {
        ...(iso.length === 7 ? {} : { day: "numeric" as const }),
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${iso.length === 7 ? `${iso}-01` : iso}T12:00:00Z`))
    : null;

function age(birthDate?: string): number | null {
  if (!birthDate) return null;
  const b = new Date(`${birthDate}T12:00:00Z`);
  const now = new Date();
  let a = now.getUTCFullYear() - b.getUTCFullYear();
  if (now.getUTCMonth() < b.getUTCMonth() || (now.getUTCMonth() === b.getUTCMonth() && now.getUTCDate() < b.getUTCDate())) a -= 1;
  return a;
}

function title(f: CandidateFiche) {
  return `${f.name} : son programme pour la présidentielle 2027`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = ficheFor(slug);
  if (!f) return {};
  return buildPageMetadata({
    title: title(f),
    description: f.standfirst,
    path: candidatePath(f.slug),
    ogType: "article",
    image: f.photo?.url ?? null,
    imageAlt: f.name,
  });
}

const inline = { p: ({ children }: { children?: React.ReactNode }) => <>{children}</> };

export default async function CandidatePage({ params }: Props) {
  const { slug } = await params;
  const f = ficheFor(slug);
  if (!f) notFound();

  const themes = THEMES.filter((t) => f.themes[t.key]?.measures?.length);
  const articles = await articlesForTags([slugify(f.tag || f.name)], 6);
  const years = age(f.birthDate);
  const url = absoluteUrl(candidatePath(f.slug));

  return (
    <article className="mx-auto max-w-6xl animate-fade-up">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          url,
          name: title(f),
          description: f.standfirst,
          dateModified: f.updatedAt,
          inLanguage: "fr-FR",
          publisher: { "@id": ORGANIZATION_ID },
          mainEntity: {
            "@type": "Person",
            name: f.name,
            ...(f.birthDate ? { birthDate: f.birthDate } : {}),
            ...(f.photo ? { image: f.photo.url } : {}),
            ...(f.currentRole ? { jobTitle: f.currentRole } : {}),
            affiliation: { "@type": "Organization", name: f.party },
          },
        }}
      />
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Dernières news", path: "/" },
          { name: ELECTION.label, path: ELECTION.path },
          { name: f.name, path: candidatePath(f.slug) },
        ])}
      />

      <header className="grid items-end gap-8 border-b-[3px] border-ink pb-7 md:grid-cols-[1fr_15rem]">
        <div>
          <Link href={ELECTION.path} className="pres-kicker no-underline hover:no-underline">
            {ELECTION.label} · Fiche candidat
          </Link>
          <h1 className="font-headline mt-3 text-[2.4rem] leading-[1.05] sm:text-[3.1rem]">{f.name}</h1>
          <p className="font-display mt-2 text-[1.05rem] tracking-[0.08em] text-muted uppercase">
            {f.party} · {f.family}
          </p>
          <p className="article-standfirst mt-4 max-w-2xl">{f.standfirst}</p>
        </div>
        {f.photo ? (
          <figure className="max-w-[15rem]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={f.photo.url}
              alt={`Portrait de ${f.name}`}
              className="aspect-[4/5] w-full rounded-[var(--radius)] object-cover object-top"
            />
            <figcaption className="mt-1.5 text-xs italic text-muted">
              Photo : <a href={f.photo.page} rel="noopener" target="_blank">{f.photo.credit}</a>
            </figcaption>
          </figure>
        ) : null}
      </header>

      <dl className="grid grid-cols-2 border-b border-rule md:grid-cols-4">
        {[
          ["Âge", years ? `${years} ans` : "—"],
          ["Mandat actuel", f.currentRole || "—"],
          [
            "Candidature",
            // « Candidature » : l'accord se fait avec le mot, quel que soit le candidat.
            f.declaredOn
              ? `${f.status === "désigné" ? "Investie" : "Annoncée"} ${f.declaredOn.length === 7 ? "en" : "le"} ${longDate(f.declaredOn)}`
              : f.status,
          ],
          ["Premier tour", longDate(ELECTION.firstRound)!],
        ].map(([label, value]) => (
          <div key={label} className="border-r border-rule px-4 py-4 last:border-r-0">
            <dt className="font-display text-[0.75rem] tracking-[0.14em] text-muted uppercase">{label}</dt>
            <dd className="font-headline mt-1 text-[1.05rem] leading-snug font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      <nav
        aria-label="Thèmes du programme"
        className="z-10 -mx-2 flex gap-2 overflow-x-auto bg-paper/95 px-2 py-4 backdrop-blur md:sticky md:top-16 md:flex-wrap md:overflow-visible"
      >
        {themes.map((t) => (
          <a key={t.key} href={`#${t.key}`} className="pres-chip shrink-0">
            <ThemeIcon theme={t.key} size={30} />
            {t.label}
          </a>
        ))}
      </nav>

      <div className="grid gap-9 pb-10 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0">
          <section className="pres-brief mb-7" aria-label="Son programme en quatre points">
            <p className="pres-brief-label">Son programme en {f.brief.length} points</p>
            <ul>
              {f.brief.map((b) => (
                <li key={b}>
                  <ReactMarkdown components={inline}>{b}</ReactMarkdown>
                </li>
              ))}
            </ul>
          </section>

          {themes.map((t) => {
            const block = f.themes[t.key]!;
            return (
              <section key={t.key} id={t.key} className="pres-card mb-5 scroll-mt-36 px-5 pt-5 pb-4 sm:px-6">
                <div className="flex items-center gap-3.5">
                  <ThemeIcon theme={t.key} size={50} />
                  <h2 className="font-headline text-[1.6rem] leading-tight">{t.label}</h2>
                  <span className="font-display ml-auto text-[0.8rem] tracking-[0.12em] text-muted uppercase">
                    {block.measures.length} mesure{block.measures.length > 1 ? "s" : ""}
                  </span>
                </div>
                <ul className="mt-3">
                  {block.measures.map((m) => (
                    <li
                      key={m.title}
                      className="grid gap-1 border-t border-rule py-3 first:border-t-0 sm:grid-cols-[1fr_auto] sm:gap-4"
                    >
                      <p className="leading-relaxed">
                        <strong className="font-bold">{m.title}.</strong> {m.text}
                      </p>
                      <p className="text-[0.8rem] text-muted sm:max-w-[11rem] sm:text-right">
                        {m.url ? (
                          <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-muted">
                            {m.source}
                          </a>
                        ) : (
                          m.source
                        )}
                      </p>
                    </li>
                  ))}
                </ul>
                {block.reading ? (
                  <p className="pres-reading">
                    <span className="pres-reading-label">Notre lecture</span>
                    {block.reading.replace(/^Notre lecture\s*:\s*/i, "")}
                  </p>
                ) : null}
                <p className="mt-3 text-right text-sm">
                  <Link href={themePath(t.key)} className="text-accent">
                    Comparer avec les autres candidats sur {t.long} →
                  </Link>
                </p>
              </section>
            );
          })}

          <p className="mt-6 text-sm text-muted">
            Fiche mise à jour le {longDate(f.updatedAt)}. Sources :{" "}
            {f.sources.map((s, i) => (
              <span key={s.url}>
                {i ? ", " : ""}
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-muted">
                  {s.label}
                </a>
              </span>
            ))}
            .
          </p>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-36 lg:self-start">
          {f.stances.length ? (
            <div className="pres-card px-5 py-4">
              <h2 className="font-display mb-2 text-[0.85rem] tracking-[0.16em] text-accent uppercase">
                Ses positions en un coup d&apos;œil
              </h2>
              {f.stances.map((s) => {
                const meta = themeMeta(s.theme);
                return (
                  <div key={s.theme} className="flex items-center gap-2.5 border-t border-rule py-2 first-of-type:border-t-0">
                    <ThemeIcon theme={s.theme as ThemeKey} size={30} />
                    <span className="text-[0.95rem]">{meta?.label ?? s.theme}</span>
                    <span className={`pres-pill pres-pill-${s.tone}`}>{s.label}</span>
                  </div>
                );
              })}
            </div>
          ) : null}
          {articles.length ? (
            <div className="pres-card px-5 py-4">
              <h2 className="font-display mb-1 text-[0.85rem] tracking-[0.16em] text-accent uppercase">
                Nos articles sur {f.name}
              </h2>
              {articles.map((a) => (
                <Link
                  key={a.id}
                  href={articlePublicPath(a.publicId)}
                  className="font-headline block border-t border-rule py-2.5 leading-snug font-semibold no-underline first-of-type:border-t-0 hover:underline"
                >
                  {a.title}
                </Link>
              ))}
            </div>
          ) : null}
          <Link
            href={ELECTION.path}
            className="font-display block rounded-lg bg-[#ffbd59] px-4 py-3 text-center tracking-[0.12em] text-[#0a0a0a] uppercase no-underline hover:no-underline"
          >
            Tous les candidats
          </Link>
        </aside>
      </div>
    </article>
  );
}

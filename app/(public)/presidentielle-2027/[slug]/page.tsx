import type { Metadata } from "next";
import Link from "next/link";
import { CandidatePhoto } from "@/components/presidentielle/CandidatePhoto";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import { JsonLd } from "@/components/JsonLd";
import { MeasureList } from "@/components/presidentielle/MeasureList";
import { ThemeIcon } from "@/components/presidentielle/ThemeIcon";
import { articlePublicPath } from "@/lib/article-url";
import { articlesForTags } from "@/lib/presidentielle/articles";
import { candidatePath, ELECTION, themePath, deName } from "@/lib/presidentielle/election";
import { FICHES, ficheFor, WITHDRAWN_FICHES } from "@/lib/presidentielle/roster";
import { stripCitations, THEMES, themeMeta, type ThemeKey } from "@/lib/presidentielle/themes";
import type { CandidateFiche } from "@/lib/presidentielle/types";
import { absoluteUrl, breadcrumbJsonLd, buildPageMetadata, ORGANIZATION_ID } from "@/lib/seo";
import { slugify } from "@/lib/slug";

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 3600;

export function generateStaticParams() {
  return [...Object.keys(FICHES), ...Object.keys(WITHDRAWN_FICHES)].map((slug) => ({ slug }));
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

/**
 * Description autonome (balise meta et JSON-LD) : le chapô de la fiche ne nomme pas le candidat
 * (« L'ancien Premier ministre… »), or c'est ce texte que Google affiche sous le lien et que les IA
 * citent seul. On le fait précéder du nom, du parti et de l'élection.
 */
function description(f: CandidateFiche) {
  if (f.seoDescription) return f.seoDescription;
  if (f.withdrawn) return `Présidentielle 2027, ${f.name} (${f.party}). ${f.withdrawn.text}`;
  return `Présidentielle 2027, ${f.name} (${f.party}). ${f.standfirst}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const f = ficheFor(slug);
  if (!f) return {};
  return buildPageMetadata({
    // Formulé comme la recherche (« programme Mélenchon 2027 ») et sous 60 caractères : sans le
    // suffixe du site, que Google affiche déjà à part.
    title: f.seoTitle || `Programme ${deName(f.name)} 2027 : ses mesures clés`,
    absoluteTitle: true,
    description: description(f),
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
          description: description(f),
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

      <header className="pres-hero marble-band rounded-[var(--radius)] px-5 pt-6 pb-5 text-white sm:px-8 sm:pt-8">
        <div className="grid grid-cols-[1fr_auto] items-start gap-4 sm:gap-8">
          <div className="min-w-0">
            <Link href={ELECTION.path} className="pres-kicker !text-[#ffbd59] no-underline hover:no-underline">
              {ELECTION.label} · Fiche candidat
            </Link>
            <h1 className="font-headline mt-3 text-[2.1rem] leading-[1.04] text-white sm:text-[3.2rem]">{f.name}</h1>
            <p className="font-display mt-2 text-[0.9rem] tracking-[0.08em] text-white/60 uppercase sm:text-[1rem]">
              {f.party} · {f.family}
            </p>
            <p className="mt-4 hidden max-w-2xl text-[1.12rem] leading-relaxed text-white/85 md:block">{f.standfirst}</p>
          </div>
          {f.photo ? (
            <figure className="w-24 sm:w-40 md:w-56">
              <div className="aspect-[4/5] w-full overflow-hidden rounded-[var(--radius)] border border-white/10">
                <CandidatePhoto photo={f.photo} alt={`Portrait de ${f.name}`} aspect={4 / 5} target={0.2} eyeY={0.34} lazy={false} />
              </div>
              <figcaption className="mt-1 text-[0.62rem] leading-tight text-white/45 sm:text-[0.7rem]">
                Photo : <a href={f.photo.page} rel="noopener" target="_blank" className="text-white/55">{f.photo.credit}</a>
              </figcaption>
            </figure>
          ) : null}
        </div>
        <p className="mt-4 text-[1.02rem] leading-relaxed text-white/85 md:hidden">{f.standfirst}</p>
        <dl className="mt-6 grid grid-cols-2 gap-y-3 border-t border-white/10 pt-4 md:grid-cols-4">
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
            <div key={label} className="pr-3">
              <dt className="font-display text-[0.72rem] tracking-[0.14em] text-white/55 uppercase">{label}</dt>
              <dd className="font-headline mt-0.5 text-[0.98rem] leading-snug font-bold text-white sm:text-[1.05rem]">{value}</dd>
            </div>
          ))}
        </dl>
        {/* Date de mise à jour visible dès le haut de la fiche : les IA et les lecteurs vérifient la fraîcheur avant de citer. */}
        <p className="mt-4 text-[0.85rem] text-white/60">
          {/^[AEIOUYÉÈÊÂÎÔÛ]/i.test(f.name) ? "Programme d’" : "Programme de "}
          {f.name} pour la présidentielle 2027 : fiche mise à jour le{" "}
          <time dateTime={f.updatedAt}>{longDate(f.updatedAt)}</time>.
        </p>
      </header>

      {f.withdrawn ? (
        <aside className="mt-5 rounded-[var(--radius)] border-l-4 border-[#ffbd59] bg-[#ffbd59]/10 px-5 py-4" role="note">
          <p className="font-display text-[0.78rem] tracking-[0.14em] text-ink uppercase">
            Candidature abandonnée le {longDate(f.withdrawn.on)}
          </p>
          <p className="mt-1.5 leading-relaxed text-ink">{f.withdrawn.text}</p>
          <p className="mt-2 text-[0.92rem]">
            {f.withdrawn.supports && FICHES[f.withdrawn.supports] ? (
              <>
                <Link href={candidatePath(f.withdrawn.supports)}>
                  Le programme {deName(FICHES[f.withdrawn.supports]!.name)}
                </Link>
                {" · "}
              </>
            ) : null}
            <Link href={ELECTION.path}>Tous les candidats à la présidentielle 2027</Link>
          </p>
        </aside>
      ) : null}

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
          <section className="pres-essentials mb-7" aria-label="L'essentiel de son programme">
            <p className="pres-essentials-label">L&apos;essentiel de son programme</p>
            <ol>
              {f.brief.map((b, i) => {
                // « **Titre** suite » : le titre en gras passe sur sa propre ligne.
                const m = b.match(/^\*\*(.+?)\*\*\s*[:,]?\s*(.*)$/);
                return (
                  <li key={b}>
                    <span className="pres-essentials-n" aria-hidden>
                      {i + 1}
                    </span>
                    <p>
                      {m ? (
                        <>
                          <strong>{m[1]}</strong>
                          {m[2].charAt(0).toUpperCase() + m[2].slice(1)}
                        </>
                      ) : (
                        <ReactMarkdown components={inline}>{b}</ReactMarkdown>
                      )}
                    </p>
                  </li>
                );
              })}
            </ol>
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
                <MeasureList measures={block.measures} />
                {block.reading ? (
                  <p className="pres-reading">
                    <span className="pres-reading-label">Notre lecture</span>
                    {stripCitations(block.reading.replace(/^Notre lecture\s*:\s*/i, ""))}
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

          <p className="mt-6 text-sm text-muted">Fiche mise à jour le {longDate(f.updatedAt)}.</p>
        </div>

        <aside className="space-y-5 lg:sticky lg:top-36 lg:self-start">
          {f.stances.length ? (
            <div className="pres-card px-5 py-4">
              <h2 className="font-display mb-2 text-[0.85rem] tracking-[0.16em] text-accent uppercase">
                Ses positions
              </h2>
              {f.stances.map((s) => {
                const meta = themeMeta(s.theme);
                return (
                  <a key={s.theme} href={`#${s.theme}`} className="pres-stance">
                    <ThemeIcon theme={s.theme as ThemeKey} size={34} />
                    <span>
                      <span className="pres-stance-theme">{meta?.label ?? s.theme}</span>
                      <span className="pres-stance-label">{s.label}</span>
                    </span>
                  </a>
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


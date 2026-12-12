import Link from "next/link";
import { ArrowRightIcon } from "@/components/ArrowRightIcon";
import { CandidateFace } from "@/components/presidentielle/CandidatePhoto";
import { CountdownDays } from "@/components/presidentielle/CountdownDays";
import { candidatePath, ELECTION } from "@/lib/presidentielle/election";
import { FICHES, ROSTER } from "@/lib/presidentielle/roster";

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${iso}T12:00:00Z`));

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

/**
 * Bandeau de la présidentielle : titre, compte à rebours, dates clés et visages des principaux candidats.
 * Page de l'espace : en-tête (h1). Accueil (`cta`) : section (h2) avec un bouton « Consulter ».
 */
export function ElectionHero({ cta = false }: { cta?: boolean }) {
  const main = ROSTER.filter((r) => r.main);
  const days = daysUntil(ELECTION.firstRound);
  const Wrapper = cta ? "section" : "header";
  const Heading = cta ? "h2" : "h1";

  return (
    <Wrapper className="pres-hero marble-band relative overflow-hidden rounded-[var(--radius)] px-5 pt-7 pb-6 text-white sm:px-8 sm:pt-9">
      <div className="grid items-end gap-6 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="pres-kicker !text-[#ffbd59]">
            Élection présidentielle 2027
          </p>
          <Heading className="font-headline mt-3 text-[2.1rem] leading-[1.05] text-white sm:text-[3.2rem]">
            {cta ? (
              <Link
                href={ELECTION.path}
                className="text-white no-underline hover:text-[#ffbd59] hover:no-underline"
              >
                Les candidats et leurs programmes
              </Link>
            ) : (
              "Les candidats et leurs programmes"
            )}
          </Heading>
          <p className="mt-3 max-w-2xl text-[1.02rem] leading-relaxed text-white/75 sm:text-[1.1rem]">
            Qui se présente, ce que chacun propose, ce que les programmes ne
            disent pas. Des fiches tenues à jour jusqu&apos;au second tour.
          </p>
          {cta ? (
            <Link
              href={ELECTION.path}
              className="group font-display mt-5 inline-flex items-center gap-2 rounded-lg bg-[#ffbd59] px-5 py-2.5 text-[0.95rem] tracking-[0.08em] text-[#141210] uppercase no-underline shadow-[0_6px_24px_-8px_rgba(255,189,89,0.6)] transition hover:bg-[#ffcb7a] hover:text-[#141210] hover:no-underline"
            >
              Consulter
              <ArrowRightIcon className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
            </Link>
          ) : null}
        </div>
        <div className="flex flex-col gap-4 lg:items-end lg:gap-2 lg:text-right">
          <p className="leading-none">
            <span className="font-display block whitespace-nowrap text-[3.4rem] leading-none text-[#ffbd59] sm:text-[4.6rem]">
              J-
              <CountdownDays date={ELECTION.firstRound} initial={days} />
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
                <dd className="font-headline mt-0.5 whitespace-nowrap text-[1rem] font-bold text-white">
                  {value}
                </dd>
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
            <CandidateFace photo={photo} className="h-full w-full" />
          ) : (
            <span className="font-headline text-lg text-[#ffbd59]">
              {initials(r.name)}
            </span>
          );
          const body = (
            <>
              <span className={`pres-face ${fiche ? "" : "pres-face-pending"}`}>{face}</span>
              <span className="mt-1.5 block w-[4.8rem] text-center text-[0.72rem] leading-tight text-white/85">
                {r.name.split(" ").slice(-1)[0] === "Pen"
                  ? "Le Pen"
                  : r.name.replace(/^\S+\s/, "")}
              </span>
              {fiche ? null : (
                // Pas encore de fiche : le visage est éteint et le dit en toutes lettres.
                <span className="font-display mt-0.5 block text-center text-[0.6rem] tracking-[0.12em] text-[#ffbd59] uppercase">
                  À venir
                </span>
              )}
            </>
          );
          return (
            <li key={r.slug} className="shrink-0">
              {fiche ? (
                <Link
                  href={candidatePath(r.slug)}
                  className="group block no-underline hover:no-underline"
                  title={r.name}
                >
                  {body}
                </Link>
              ) : (
                <span className="block" title={`${r.name} : fiche à venir`}>
                  {body}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Wrapper>
  );
}

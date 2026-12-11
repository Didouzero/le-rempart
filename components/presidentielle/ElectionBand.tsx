import Link from "next/link";
import { ElectionCountdown } from "@/components/presidentielle/ElectionCountdown";
import { ELECTION } from "@/lib/presidentielle/election";

/** Bandeau fin sous l'en-tête, jusqu'au second tour : l'entrée vers l'espace présidentielle. */
export function ElectionBand() {
  if (Date.now() > Date.parse(`${ELECTION.secondRound}T22:00:00Z`)) return null;
  return (
    <Link
      href={ELECTION.path}
      className="group block border-b border-[#ffbd59]/40 bg-[#ffbd59]/15 text-ink no-underline hover:bg-[#ffbd59]/25 hover:no-underline"
    >
      <div className="mx-auto flex max-w-6xl items-center justify-center gap-2.5 px-4 py-2 text-center text-[0.85rem] sm:text-[0.9rem]">
        <span className="font-display shrink-0 rounded bg-[#0a0a0a] px-1.5 py-0.5 text-[0.72rem] tracking-[0.12em] text-[#ffbd59] uppercase">
          <ElectionCountdown date={ELECTION.firstRound} />
        </span>
        <span>
          <strong className="font-semibold">Présidentielle 2027</strong>
          <span className="hidden sm:inline"> : tous les candidats et leurs programmes</span>
        </span>
        <span className="text-accent transition-transform group-hover:translate-x-0.5" aria-hidden>
          →
        </span>
      </div>
    </Link>
  );
}

import type { Measure } from "@/lib/presidentielle/types";

const VISIBLE = 5;

/** Les 5 premières mesures, puis les autres repliées (sans JavaScript : <details>). */
export function MeasureList({ measures }: { measures: Measure[] }) {
  const item = (m: Measure) => (
    <li key={m.title} className="border-t border-rule py-3 first:border-t-0">
      <p className="leading-relaxed">
        <strong className="font-bold">{m.title}.</strong> {m.text}
      </p>
    </li>
  );
  const rest = measures.slice(VISIBLE);
  return (
    <>
      <ul className="mt-3">{measures.slice(0, VISIBLE).map(item)}</ul>
      {rest.length ? (
        <details className="pres-more group">
          <summary className="pres-more-summary">
            <span className="group-open:hidden">
              Voir {rest.length === 1 ? "l'autre mesure" : `les ${rest.length} autres mesures`}
            </span>
            <span className="hidden group-open:inline">Replier</span>
          </summary>
          <ul className="border-t border-rule">{rest.map(item)}</ul>
        </details>
      ) : null}
    </>
  );
}

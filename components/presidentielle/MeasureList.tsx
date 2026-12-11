import { Expandable } from "@/components/presidentielle/Expandable";
import type { Measure } from "@/lib/presidentielle/types";

const VISIBLE = 10;
const MAX = 20;

function Item({ m, n }: { m: Measure; n: number }) {
  return (
    <li className="pres-measure">
      <span className="pres-measure-n" aria-hidden>
        {n}
      </span>
      <p>
        <strong className="font-bold">{m.title}.</strong> {m.text}
      </p>
    </li>
  );
}

/** Mesures classées par importance : les 10 premières, puis jusqu'à 10 de plus en dépliant. */
export function MeasureList({ measures }: { measures: Measure[] }) {
  const shown = measures.slice(0, VISIBLE);
  const rest = measures.slice(VISIBLE, MAX);
  return (
    <>
      <ol className="mt-3">
        {shown.map((m, i) => (
          <Item key={m.title} m={m} n={i + 1} />
        ))}
      </ol>
      {rest.length ? (
        <Expandable label={rest.length === 1 ? "Voir l'autre mesure" : `Voir les ${rest.length} autres mesures`}>
          <ol>
            {rest.map((m, i) => (
              <Item key={m.title} m={m} n={VISIBLE + i + 1} />
            ))}
          </ol>
        </Expandable>
      ) : null}
    </>
  );
}

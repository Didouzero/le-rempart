import { Expandable } from "@/components/presidentielle/Expandable";
import type { Measure } from "@/lib/presidentielle/types";

const MAX = 20;

function Item({ m, n }: { m: Measure; n: number }) {
  return (
    <li className="pres-measure">
      <span className="pres-measure-n" aria-hidden>
        {n}
      </span>
      <div>
        <p className="pres-measure-title">{m.title}</p>
        <p className="pres-measure-text">{m.text}</p>
      </div>
    </li>
  );
}

/** Mesures classées par importance : les premières, puis le reste (jusqu'à 20) en dépliant. */
export function MeasureList({ measures, visible = 10 }: { measures: Measure[]; visible?: number }) {
  const shown = measures.slice(0, visible);
  const rest = measures.slice(visible, MAX);
  return (
    <>
      <ol className="mt-2">
        {shown.map((m, i) => (
          <Item key={m.title} m={m} n={i + 1} />
        ))}
      </ol>
      {rest.length ? (
        <Expandable label={rest.length === 1 ? "Voir l'autre mesure" : `Voir les ${rest.length} autres mesures`}>
          <ol>
            {rest.map((m, i) => (
              <Item key={m.title} m={m} n={visible + i + 1} />
            ))}
          </ol>
        </Expandable>
      ) : null}
    </>
  );
}

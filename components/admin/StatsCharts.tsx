"use client";

import { Children, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import { CHART } from "@/lib/chart-colors";

export type Point = { label: string; value: number; tip?: string };

const W = 800;
const PAD = { top: 12, right: 12, bottom: 26, left: 44 };

function niceMax(v: number): number {
  // Au moins 2 : avec des petits nombres entiers, la graduation du milieu reste un entier.
  // Montants sous 1 (revenus en euros) : graduation fine plutôt qu'un plafond à 2.
  if (v > 0 && v < 1 && !Number.isInteger(v)) {
    const q = 10 ** Math.floor(Math.log10(v));
    const m = v / q;
    return (m <= 2 ? 2 : m <= 5 ? 5 : 10) * q;
  }
  if (v <= 2) return 2;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(Math.round(n));

function Frame({
  height,
  max,
  labels,
  every,
  children,
}: {
  height: number;
  max: number;
  labels: string[];
  every: number;
  children: React.ReactNode;
}) {
  const plotH = height - PAD.top - PAD.bottom;
  const plotW = W - PAD.left - PAD.right;
  const step = plotW / Math.max(labels.length, 1);
  const ticks = [0, max / 2, max];
  return (
    <>
      {ticks.map((t) => {
        const y = PAD.top + plotH - (t / max) * plotH;
        return (
          <g key={t}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} stroke={t === 0 ? CHART.axis : CHART.grid} />
            <text x={PAD.left - 8} y={y + 4} textAnchor="end" fontSize="11" fill={CHART.muted}>
              {t.toLocaleString("fr-FR", { maximumFractionDigits: t < 1 ? 2 : 1 })}
            </text>
          </g>
        );
      })}
      {labels.map((l, i) =>
        i % every === 0 ? (
          <text
            key={i}
            x={PAD.left + step * i + step / 2}
            y={height - 8}
            textAnchor="middle"
            fontSize="11"
            fill={CHART.muted}
          >
            {l}
          </text>
        ) : null,
      )}
      {children}
    </>
  );
}

function Tooltip({ x, text }: { x: number; text: string }) {
  const left = `${Math.min(Math.max((x / W) * 100, 8), 92)}%`;
  return (
    <div
      className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-md border border-rule bg-card px-2.5 py-1.5 text-xs shadow-sm"
      style={{ left, color: CHART.ink }}
    >
      {text}
    </div>
  );
}

/** Colonnes (une série) avec infobulle au survol. */
export function ColumnChart({
  points,
  color,
  height = 200,
  every = 1,
  title,
}: {
  points: Point[];
  color: string;
  height?: number;
  every?: number;
  title: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...points.map((p) => p.value), 0));
  const plotH = height - PAD.top - PAD.bottom;
  const step = (W - PAD.left - PAD.right) / Math.max(points.length, 1);
  const barW = Math.max(step - 2, 1);
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" role="img" aria-label={title}>
        <Frame height={height} max={max} labels={points.map((p) => p.label)} every={every}>
          {points.map((p, i) => {
            const h = (p.value / max) * plotH;
            const x = PAD.left + step * i + 1;
            const y = PAD.top + plotH - h;
            const r = Math.min(4, barW / 2, h);
            return (
              <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x={PAD.left + step * i} y={PAD.top} width={step} height={plotH} fill="transparent" />
                {h > 0 && (
                  <path
                    d={`M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${y + h} Z`}
                    fill={color}
                    opacity={hover === null || hover === i ? 1 : 0.45}
                  />
                )}
              </g>
            );
          })}
        </Frame>
      </svg>
      {hover !== null && points[hover] && (
        <Tooltip
          x={PAD.left + step * hover + step / 2}
          text={points[hover].tip ?? `${points[hover].label} : ${fmt(points[hover].value)}`}
        />
      )}
    </div>
  );
}

/** Courbe (une série) avec réticule et infobulle au survol. */
export function LineChart({
  points,
  color,
  height = 220,
  every = 7,
  title,
}: {
  points: Point[];
  color: string;
  height?: number;
  every?: number;
  title: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...points.map((p) => p.value), 0));
  const plotH = height - PAD.top - PAD.bottom;
  const step = (W - PAD.left - PAD.right) / Math.max(points.length, 1);
  const xy = points.map((p, i) => [PAD.left + step * i + step / 2, PAD.top + plotH - (p.value / max) * plotH]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = xy.length
    ? `${d} L${xy[xy.length - 1][0]},${PAD.top + plotH} L${xy[0][0]},${PAD.top + plotH} Z`
    : "";
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={title}
        onMouseLeave={() => setHover(null)}
      >
        <Frame height={height} max={max} labels={points.map((p) => p.label)} every={every}>
          <path d={area} fill={color} opacity={0.08} />
          <path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
          {hover !== null && xy[hover] && (
            <>
              <line x1={xy[hover][0]} x2={xy[hover][0]} y1={PAD.top} y2={PAD.top + plotH} stroke={CHART.axis} />
              <circle cx={xy[hover][0]} cy={xy[hover][1]} r={5} fill={color} stroke={CHART.surface} strokeWidth={2} />
            </>
          )}
          {points.map((_, i) => (
            <rect
              key={i}
              x={PAD.left + step * i}
              y={PAD.top}
              width={step}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
          ))}
        </Frame>
      </svg>
      {hover !== null && points[hover] && (
        <Tooltip x={xy[hover][0]} text={points[hover].tip ?? `${points[hover].label} : ${fmt(points[hover].value)}`} />
      )}
    </div>
  );
}

/** Recharge les données de la page toutes les `seconds` secondes. */
export function AutoRefresh({ seconds = 30, renderedAt }: { seconds?: number; renderedAt: string }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return (
    <span className="inline-flex items-center gap-2">
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#0aac23] opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[#0aac23]" />
      </span>
      En direct · actualisé à {renderedAt}, puis toutes les {seconds} s
    </span>
  );
}

export type StackSeries = { key: string; label: string; color: string };
/** `ghost` : valeur de comparaison (ex. la même heure la veille), dessinée en barre fantôme derrière la colonne. */
export type StackColumn = { label: string; values: Record<string, number>; tip?: string; ghost?: number };

/** Colonnes empilées (une couleur par série), légende et infobulle détaillée au survol. */
export function StackedColumnChart({
  columns,
  series,
  height = 220,
  every = 1,
  title,
  ghostLabel = "Hier à la même heure",
}: {
  columns: StackColumn[];
  series: StackSeries[];
  height?: number;
  every?: number;
  title: string;
  ghostLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = columns.map((c) => series.reduce((a, s) => a + (c.values[s.key] ?? 0), 0));
  const hasGhost = columns.some((c) => (c.ghost ?? 0) > 0);
  const max = niceMax(Math.max(...totals, ...columns.map((c) => c.ghost ?? 0), 0));
  const plotH = height - PAD.top - PAD.bottom;
  const step = (W - PAD.left - PAD.right) / Math.max(columns.length, 1);
  const barW = Math.max(step - 2, 1);
  const used = series.filter((s) => columns.some((c) => (c.values[s.key] ?? 0) > 0));
  const ghostFill = "color-mix(in srgb, var(--muted) 14%, transparent)";
  const ghostStroke = "color-mix(in srgb, var(--muted) 70%, transparent)";
  return (
    <div>
      {(used.length > 0 || hasGhost) && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          {used.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </li>
          ))}
          {hasGhost && (
            <li className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-2.5 rounded-sm border border-dashed"
                style={{ background: ghostFill, borderColor: ghostStroke }}
              />
              {ghostLabel}
            </li>
          )}
        </ul>
      )}
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" role="img" aria-label={title}>
          <Frame height={height} max={max} labels={columns.map((c) => c.label)} every={every}>
            {columns.map((c, i) => {
              const x = PAD.left + step * i + 1;
              let y = PAD.top + plotH;
              const segs = used
                .map((s) => ({ s, v: c.values[s.key] ?? 0 }))
                .filter((seg) => seg.v > 0);
              return (
                <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                  <rect x={PAD.left + step * i} y={PAD.top} width={step} height={plotH} fill="transparent" />
                  {(c.ghost ?? 0) > 0 && (() => {
                    const gh = ((c.ghost ?? 0) / max) * plotH;
                    const gy = PAD.top + plotH - gh;
                    const r = Math.min(4, barW / 2, gh);
                    // Barre fantôme : contour pointillé et fond léger, derrière la colonne du jour.
                    return (
                      <path
                        d={`M${x + 0.5},${PAD.top + plotH} V${gy + r} Q${x + 0.5},${gy + 0.5} ${x + r},${gy + 0.5} H${x + barW - r} Q${x + barW - 0.5},${gy + 0.5} ${x + barW - 0.5},${gy + r} V${PAD.top + plotH}`}
                        fill={ghostFill}
                        stroke={ghostStroke}
                        strokeWidth={1}
                        strokeDasharray="3 2"
                        opacity={hover === null || hover === i ? 1 : 0.6}
                      />
                    );
                  })()}
                  {segs.map(({ s, v }, j) => {
                    const h = (v / max) * plotH;
                    y -= h;
                    const top = j === segs.length - 1;
                    const r = top ? Math.min(4, barW / 2, h) : 0;
                    // 2 px d'écart entre segments, pris sur le segment du dessous.
                    const gap = top ? 0 : Math.min(2, h / 2);
                    const yy = y + gap;
                    const hh = h - gap;
                    return (
                      <path
                        key={s.key}
                        d={`M${x},${yy + hh} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + barW - r} Q${x + barW},${yy} ${x + barW},${yy + r} V${yy + hh} Z`}
                        fill={s.color}
                        opacity={hover === null || hover === i ? 1 : 0.45}
                      />
                    );
                  })}
                </g>
              );
            })}
          </Frame>
        </svg>
        {hover !== null && columns[hover] && (totals[hover] > 0 || (columns[hover].ghost ?? 0) > 0) && (
          <div
            className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-md border border-rule bg-card px-3 py-2 text-xs shadow-sm"
            style={{
              left: `${Math.min(Math.max(((PAD.left + step * hover + step / 2) / W) * 100, 12), 88)}%`,
              color: CHART.ink,
            }}
          >
            <p className="mb-1 font-semibold">{columns[hover].tip ?? columns[hover].label}</p>
            {used
              .filter((s) => (columns[hover].values[s.key] ?? 0) > 0)
              .sort((a, b) => (columns[hover].values[b.key] ?? 0) - (columns[hover].values[a.key] ?? 0))
              .map((s) => (
                <p key={s.key} className="flex items-center justify-between gap-4 whitespace-nowrap">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2 w-2 rounded-sm" style={{ background: s.color }} />
                    {s.label}
                  </span>
                  <span className="tabular-nums">{fmt(columns[hover].values[s.key] ?? 0)}</span>
                </p>
              ))}
            {columns[hover].ghost !== undefined && (
              <p className="mt-1 flex items-center justify-between gap-4 whitespace-nowrap border-t border-rule pt-1 text-muted">
                <span className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2 w-2 rounded-sm border border-dashed"
                    style={{ background: ghostFill, borderColor: ghostStroke }}
                  />
                  {ghostLabel}
                </span>
                <span className="tabular-nums">{fmt(columns[hover].ghost ?? 0)}</span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Courbe avec choix de la période (30, 60, 90, 180 jours…). `points` : du plus ancien au plus récent. */
export function RangeLineChart({
  points,
  color,
  title,
  ranges = [30, 60, 90, 180],
  initial = 90,
  emptyNote,
}: {
  points: Point[];
  color: string;
  title: string;
  ranges?: number[];
  initial?: number;
  /** Affiché quand la période demandée dépasse l'historique disponible. */
  emptyNote?: string;
}) {
  const [range, setRange] = useState(initial);
  const shown = points.slice(-range);
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Période">
        {ranges.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRange(r)}
            aria-pressed={range === r}
            className={`rounded-full border px-3 py-1 text-xs transition ${
              range === r ? "border-ink bg-ink text-paper" : "border-rule bg-card text-muted hover:border-ink/40"
            }`}
          >
            {r} jours
          </button>
        ))}
        {emptyNote && points.length < range ? <span className="text-xs text-muted">{emptyNote}</span> : null}
      </div>
      {shown.length > 1 ? (
        <LineChart title={title} color={color} points={shown} every={Math.max(1, Math.ceil(shown.length / 9))} />
      ) : (
        <p className="py-8 text-center text-sm text-muted">Pas encore assez de jours pour tracer une courbe.</p>
      )}
    </div>
  );
}

const TAB_KEY = "rempart-admin-stats-tab";

/**
 * Onglets de la page Statistiques : une rubrique à la fois, sans changer d'adresse.
 * L'onglet choisi est gardé pour la session (rechargement, retour sur la page).
 */
export function StatsTabs({ tabs, children }: { tabs: Array<{ id: string; label: string }>; children: ReactNode }) {
  const panels = Children.toArray(children);
  const [active, setActive] = useState(tabs[0]?.id);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(TAB_KEY);
      if (saved && tabs.some((t) => t.id === saved)) setActive(saved);
    } catch {}
  }, [tabs]);
  const choose = (id: string) => {
    setActive(id);
    try {
      sessionStorage.setItem(TAB_KEY, id);
    } catch {}
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="space-y-8">
      <div
        role="tablist"
        aria-label="Rubriques des statistiques"
        className="sticky top-0 z-10 -mx-1 flex flex-wrap gap-2 bg-paper/95 px-1 py-2 backdrop-blur"
      >
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            onClick={() => choose(t.id)}
            className={`rounded-full border px-4 py-1.5 text-sm transition ${
              active === t.id ? "border-ink bg-ink text-paper" : "border-rule bg-card text-muted hover:border-ink/40 hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {panels.map((panel, i) => (
        <div key={tabs[i]?.id ?? i} role="tabpanel" hidden={tabs[i]?.id !== active}>
          {panel}
        </div>
      ))}
    </div>
  );
}

/** Bouton « Ne pas me compter » : l'appareil de l'éditeur sort du compteur interne (localStorage). */
export function SkipMyVisits() {
  const KEY = "rempart-ne-pas-compter";
  const [skipped, setSkipped] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      setSkipped(localStorage.getItem(KEY) === "1");
    } catch {
      setSkipped(false);
    }
  }, []);
  if (skipped === null) return null;
  const toggle = () => {
    try {
      if (skipped) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, "1");
      setSkipped(!skipped);
    } catch {}
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className={`rounded-full border px-3 py-1 text-xs ${skipped ? "border-accent text-accent" : "border-rule text-muted hover:text-ink"}`}
      title="Réglage propre à cet appareil et à ce navigateur"
    >
      {skipped ? "✓ Mes visites ne sont pas comptées sur cet appareil" : "Ne pas compter mes visites sur cet appareil"}
    </button>
  );
}

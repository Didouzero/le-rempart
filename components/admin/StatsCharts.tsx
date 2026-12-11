"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

/* Palette des graphiques (thème clair de l'admin), validée pour les daltonismes. */
export const CHART = {
  surface: "#ffffff",
  grid: "#e7e7e7",
  axis: "#c2c2c2",
  ink: "#191919",
  muted: "#666666",
  audience: "#a06d16", // l'audience du site : couleur de la marque
  google: "#257de0",
};

export type Point = { label: string; value: number; tip?: string };

const W = 800;
const PAD = { top: 12, right: 12, bottom: 26, left: 44 };

function niceMax(v: number): number {
  if (v <= 0) return 1;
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
              {fmt(t)}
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
      className="pointer-events-none absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-md border border-rule bg-white px-2.5 py-1.5 text-xs shadow-sm"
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

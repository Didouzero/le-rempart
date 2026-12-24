import Link from "next/link";
import { prisma, withDbTimeout } from "@/lib/prisma";
import {
  audienceSummary,
  conversionCounts,
  dailyCounts,
  engagementCounts,
  hourlyCounts,
  lastDays,
  liveCounts,
  parisDay,
  parisHour,
  AUDIENCE_SOURCES,
  SOURCE_LABEL,
} from "@/lib/audience";
import { articleIdFromPath, readAdsenseKpi, readGa4Kpi, readGscKpi, type GscRow } from "@/lib/kpi";
import { AutoRefresh, ColumnChart, RangeLineChart, SkipMyVisits, StackedColumnChart, StatsTabs } from "@/components/admin/StatsCharts";
import { CHART, SOURCE_COLOR, UNKNOWN_SOURCE_COLOR } from "@/lib/chart-colors";

export const dynamic = "force-dynamic";

/* Emplacements des formulaires d'inscription (champ « source » des abonnés). */
const SIGNUP_LABEL: Record<string, string> = {
  "article-end": "Fin d'article",
  "article-banner": "Bandeau mi-article",
  "footer-bar": "Bas de page",
  accueil: "Accueil",
  enquete: "Aperçu d'enquête",
  "article-before-last": "Avant-dernier paragraphe (ancien)",
  "article-mid": "Milieu d'article (ancien)",
  autre: "Autre",
};
const SIGNUP_COLOR: Record<string, string> = {
  "article-end": "#6a4ce2",
  "article-banner": "#00b894",
  "footer-bar": "#f2a600",
  accueil: "#1f9d8b",
  enquete: "#2f7de1",
  "article-before-last": "#ee7fac",
  "article-mid": "#008a17",
  autre: "#9a9a9a",
};



/** Premier jour complet du suivi du rebond par provenance. */
const ENGAGEMENT_START = "2026-12-15";

const nf = new Intl.NumberFormat("fr-FR");
const n = (v: number) => nf.format(Math.round(v));
const pct = (v: number, digits = 1) => `${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: digits })} %`;
const dur = (s: number) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, "0")}`;
const shortDay = (iso: string) => {
  const [, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}`;
};
const euro = (v: number) =>
  v.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const timeFr = (d: Date) =>
  d.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });

function sum(rows: GscRow[]) {
  const clicks = rows.reduce((a, r) => a + r.clicks, 0);
  const impressions = rows.reduce((a, r) => a + r.impressions, 0);
  const weighted = rows.reduce((a, r) => a + (r.position ?? 0) * r.impressions, 0);
  return { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: impressions ? weighted / impressions : 0 };
}

/** Taux de clic : écart en points (4,8 % contre 7 % = « −2,2 pts »), pas en pourcentage relatif. */
function pointsChange(now: number, before: number, ok: boolean) {
  if (!ok) return null;
  const pts = (now - before) * 100;
  return { text: `${pts > 0 ? "+" : "−"}${Math.abs(pts).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} pt`, good: pts >= 0 };
}

/** Position : plus petit = mieux. On dit « gain » ou « recul » en places. */
function placesChange(now: number, before: number, ok: boolean) {
  if (!ok) return null;
  const diff = before - now; // positif = on remonte
  const abs = Math.abs(diff).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return { text: `${diff >= 0 ? "gain" : "recul"} de ${abs} place${Math.abs(diff) >= 2 ? "s" : ""}`, good: diff >= 0 };
}

/* ——— Petits blocs de mise en page ——— */

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-4">
      <div>
        <h2 className="font-display text-2xl">{title}</h2>
        {note && <p className="mt-1 text-sm text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Card({ title, note, children }: { title?: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-rule bg-card px-5 py-4">
      {title && <h3 className="text-sm font-semibold">{title}</h3>}
      {note && <p className="mt-0.5 text-xs text-muted">{note}</p>}
      <div className={title ? "mt-3" : ""}>{children}</div>
    </div>
  );
}

function Tile({ label, value, sub, delta, betterWhenLower, change }: {
  label: string;
  value: string;
  sub?: string;
  delta?: number | null;
  betterWhenLower?: boolean;
  /** Évolution déjà rédigée (ex. « recul de 1,4 place »), à la place du pourcentage. */
  change?: { text: string; good: boolean } | null;
}) {
  let deltaEl = null;
  if (change) {
    deltaEl = (
      <span className={`text-sm font-semibold ${change.good ? "text-[#006c10]" : "text-[#c22d2e]"}`}>
        {change.good ? "▲" : "▼"} {change.text}
      </span>
    );
  } else if (delta !== undefined && delta !== null && Number.isFinite(delta)) {
    const good = betterWhenLower ? delta < 0 : delta > 0;
    deltaEl = (
      <span className={`text-sm font-semibold ${good ? "text-[#006c10]" : "text-[#c22d2e]"}`}>
        {delta > 0 ? "▲" : delta < 0 ? "▼" : "■"} {Math.abs(delta * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} %
      </span>
    );
  }
  return (
    <div className="rounded-lg border border-rule bg-card px-5 py-4">
      <p className="text-xs uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="font-display mt-2 flex items-baseline gap-3 text-4xl">
        {value} {deltaEl}
      </p>
      {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
    </div>
  );
}

function Bars({ rows }: { rows: Array<{ label: string; value: number; color: string; detail?: string }> }) {
  const total = rows.reduce((a, r) => a + r.value, 0) || 1;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} title={`${r.label} : ${n(r.value)} (${pct(r.value / total)})`}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: r.color }} />
              {r.label}
            </span>
            <span className="tabular-nums text-muted">
              <span className="font-semibold text-ink">{n(r.value)}</span> · {pct(r.value / total, 0)}
              {r.detail ? ` · ${r.detail}` : ""}
            </span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-rule">
            <div className="h-2 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.color }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Table({ head, rows, align }: { head: string[]; rows: React.ReactNode[][]; align?: ("l" | "r")[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead className="border-b border-rule text-xs uppercase tracking-[0.08em] text-muted">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={`py-2 pr-3 font-semibold ${align?.[i] === "r" ? "text-right" : ""}`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-rule/70 last:border-0">
              {r.map((c, j) => (
                <td key={j} className={`py-2 pr-3 ${align?.[j] === "r" ? "text-right tabular-nums" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ArticleLink({ id, titles, fallback }: { id: number | null; titles: Map<number, string>; fallback: string }) {
  if (id === null) return <span className="text-muted">{fallback}</span>;
  return (
    <Link href={`/articles/${id}`} target="_blank" className="hover:underline">
      <span className="text-muted">#{id}</span> {titles.get(id) ?? fallback}
    </Link>
  );
}

/* ——— Page ——— */

export default async function AdminStatsPage() {
  const now = new Date();
  const today = parisDay(now);
  const yesterday = parisDay(new Date(now.getTime() - 86_400_000));
  const hourNow = Number(parisHour(now));

  let data;
  try {
    data = await withDbTimeout(
      Promise.all([
        liveCounts(5),
        liveCounts(30),
        hourlyCounts(today),
        hourlyCounts(yesterday),
        audienceSummary([today]),
        audienceSummary(lastDays(7, 1), 15),
        dailyCounts(lastDays(180)),
        readGscKpi(),
        readGa4Kpi(),
        readAdsenseKpi(),
        conversionCounts(lastDays(28)),
        engagementCounts(lastDays(14)),
        prisma.newsletterSubscriber.findMany({
          where: { createdAt: { gte: new Date(now.getTime() - 31 * 86_400_000) } },
          select: { createdAt: true, source: true },
        }),
        prisma.newsletterSubscriber.count({ where: { unsubscribedAt: null } }),
        prisma.membership.findMany({
          where: { createdAt: { gte: new Date(now.getTime() - 90 * 86_400_000) } },
          select: { createdAt: true, status: true, originSource: true },
        }),
        prisma.membership.count({
          where: {
            status: { in: ["active", "past_due"] },
            OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }],
          },
        }),
      ]),
    );
  } catch {
    return (
      <div>
        <h1 className="font-display text-3xl">Statistiques</h1>
        <p className="mt-4 text-muted">Base inaccessible.</p>
      </div>
    );
  }
  const [live5, live30, hoursToday, hoursYesterday, todaySum, week, daily, gsc, ga4, ads, conv28, engagement, recentSubs, activeSubs, recentMembers, activeMembers] = data;

  // Titres des articles cités (compteur interne, Google, GA4).
  const ids = new Set<number>(week.topArticles.map((a) => a.publicId));
  gsc?.pages.forEach((p) => {
    const id = articleIdFromPath(p.page);
    if (id !== null) ids.add(id);
  });
  ga4?.pages.forEach((p) => {
    const id = articleIdFromPath(p.pagePath);
    if (id !== null) ids.add(id);
  });
  const titles = new Map(
    (
      await prisma.article
        .findMany({ where: { publicId: { in: [...ids] } }, select: { publicId: true, title: true } })
        .catch(() => [])
    ).map((a) => [a.publicId, a.title]),
  );

  const visitsSoFarYesterday = hoursYesterday.slice(0, hourNow + 1).reduce((a, h) => a + h.visits, 0);
  const firstDay = daily.findIndex((d) => d.visits > 0);

  // RPM réel : revenus rapportés à toutes les pages vues du compteur interne (AdSense ne voit pas
  // les pages bloquées par un bloqueur de pub ou quittées sans consentement, et les remonte en retard).
  const pagesByDay = new Map(daily.map((d) => [d.day, d.pageViews]));
  pagesByDay.set(today, hoursToday.reduce((a, h) => a + h.pageViews, 0));
  const adsStart = ads?.daily.find((d) => d.earnings > 0)?.date ?? today;
  const sitePages = (days: string[]) => days.filter((d) => d >= adsStart).reduce((a, d) => a + (pagesByDay.get(d) ?? 0), 0);
  const rpmLine = (earnings: number, days: string[], googleRpm: number) => {
    const pages = sitePages(days);
    const real = pages ? (earnings / pages) * 1000 : null;
    return `${n(pages)} pages vues · RPM réel ${real === null ? "—" : euro(real)} (AdSense ${euro(googleRpm)})`;
  };
  const dailyShown = firstDay === -1 ? [] : daily.slice(firstDay);

  // Conversion : inscriptions newsletter (fiches abonnés) et Rempart+.
  const last30 = lastDays(30).reverse();
  const subsByDay = new Map(last30.map((d) => [d, {} as Record<string, number>]));
  for (const sub of recentSubs) {
    const slot = subsByDay.get(parisDay(sub.createdAt));
    if (!slot) continue;
    const source = sub.source?.startsWith("article-banner-") ? "article-banner" : (sub.source ?? "");
    const key = SIGNUP_LABEL[source] ? source : "autre";
    slot[key] = (slot[key] ?? 0) + 1;
  }
  const week7 = new Set(lastDays(7, 1));
  const signups7 = recentSubs.filter((x) => week7.has(parisDay(x.createdAt))).length;
  const signupsToday = recentSubs.filter((x) => parisDay(x.createdAt) === today).length;
  const paying = recentMembers.filter((m) => m.status === "active" || m.status === "past_due");
  // Même période que le comptage du parcours, qui commence le 22/12/2026.
  const funnelStart = Math.max(now.getTime() - 28 * 86_400_000, Date.parse("2026-12-22T17:00:00Z"));
  const paying28 = paying.filter((m) => m.createdAt.getTime() >= funnelStart).length;
  const days8 = new Set(lastDays(8));
  const conv7 = conv28.filter((d) => week7.has(d.day));
  const step = (name: string) => conv28.reduce((a, d) => a + (d.events[name] ?? 0), 0);
  // Clics sur l'encadré de fin d'article, enquête par enquête (comptés depuis le 23/12/2026).
  const boxClicks = new Map<number, number>();
  for (const d of conv28) {
    for (const [name, value] of Object.entries(d.events)) {
      const id = /^enq-article-(\d+)$/.exec(name)?.[1];
      if (id) boxClicks.set(Number(id), (boxClicks.get(Number(id)) ?? 0) + value);
    }
  }
  const boxTitles = boxClicks.size
    ? await prisma.specialDossier
        .findMany({ where: { publicId: { in: [...boxClicks.keys()] } }, select: { publicId: true, title: true } })
        .catch(() => [])
    : [];
  const boxRows = [...boxClicks]
    .map(([id, value]) => ({ id, value, title: boxTitles.find((t) => t.publicId === id)?.title ?? `Enquête ${id}` }))
    .sort((a, b) => b.value - a.value);
  const plusSteps = [
    { label: "Encadré cliqué dans un article", value: step("enq-article") },
    { label: "Encadré cliqué sur l'accueil", value: step("enq-accueil") },
    { label: "Enquête ouverte (non-abonnés)", value: step("enq-vue") },
    { label: "Bouton « S'abonner » de l'enquête vu", value: step("enq-encadre") },
    { label: "Page d'abonnement vue", value: step("abo-vue") },
    { label: "Paiement commencé", value: step("abo-paiement") },
    { label: "Nouveaux abonnés", value: paying28 },
  ];
  const bannerShown7 = conv7.reduce((a, d) => a + (d.events["nl-banner"] ?? 0), 0);
  const bannerSignups7 = conv7.reduce((a, d) => a + (d.signups["article-banner"] ?? 0), 0);
  const members30 = paying.filter((m) => m.createdAt.getTime() > now.getTime() - 30 * 86_400_000);
  const memberOrigins = new Map<string, number>();
  for (const m of paying) {
    const k = m.originSource || "inconnue";
    memberOrigins.set(k, (memberOrigins.get(k) ?? 0) + 1);
  }

  // Google : 28 jours complets (hors aujourd'hui) contre les 28 précédents.
  const gDaily = gsc?.daily ?? [];
  const gDone = gDaily.filter((d) => d.date < today);
  const g28 = sum(gDone.slice(-28));
  const gPrev = sum(gDone.slice(-56, -28));
  const ratio = (a: number, b: number) => (b ? a / b - 1 : null);
  const gToday = gDaily.find((d) => d.date === today);
  const gYesterday = gDaily.find((d) => d.date === yesterday);
  const gHours = (gsc?.hourly ?? []).slice(-48);

  // AdSense : gain ajouté d'une heure à l'autre, d'après les cumuls du jour relevés par le VPS.
  const adsSnaps = ads?.hourly ?? [];
  const adsHours = adsSnaps
    .map((h, i) => {
      const prev = adsSnaps[i - 1];
      const sameDay = prev && prev.hour.slice(0, 10) === h.hour.slice(0, 10);
      return {
        hour: h.hour,
        earnings: Math.max(0, h.earnings - (sameDay ? prev.earnings : 0)),
        pageViews: Math.max(0, h.pageViews - (sameDay ? prev.pageViews : 0)),
      };
    })
    .slice(-48);

  // Rebond et bandeau de consentement (compteurs ajoutés le 14/12/2026 en fin d'après-midi).
  const dailyByDay = new Map(daily.map((d) => [d.day, d]));
  const bounce = (s?: { visits: number; deep: number }) =>
    s && s.visits >= 5 ? pct(1 - Math.min(s.deep, s.visits) / s.visits, 0) : "—";
  const engagementRows = [...engagement]
    .reverse()
    .filter((e) => (dailyByDay.get(e.day)?.visits ?? 0) > 0)
    .map((e) => {
      const d = dailyByDay.get(e.day)!;
      const tracked = e.day >= ENGAGEMENT_START;
      const all = Object.values(e.bySource).reduce(
        (a, s) => ({ visits: a.visits + s.visits, deep: a.deep + s.deep }),
        { visits: 0, deep: 0 },
      );
      return [
        e.day === today ? "Aujourd'hui" : shortDay(e.day),
        n(d.visits),
        (d.pageViews / d.visits).toLocaleString("fr-FR", { maximumFractionDigits: 2 }),
        tracked ? bounce(all) : "—",
        tracked ? bounce(e.bySource.google) : "—",
        tracked ? bounce(e.bySource.facebook) : "—",
        tracked ? bounce(e.bySource.direct) : "—",
      ];
    });
  const consent7 = engagement.slice(-7).reduce(
    (a, e) => {
      for (const [k, v] of Object.entries(e.consent)) a[k] = (a[k] ?? 0) + v;
      return a;
    },
    {} as Record<string, number>,
  );
  const cShown = consent7["consent-shown"] ?? 0;
  const cAnswered = (consent7["consent-accept"] ?? 0) + (consent7["consent-refuse"] ?? 0) + (consent7["consent-partial"] ?? 0);
  const cLeft = consent7["consent-leave"] ?? 0;
  // Bouton clair / sombre : compté depuis le 22/12/2026, rapporté aux visites des mêmes jours.
  const themeDays = new Set(lastDays(7).filter((d) => d >= "2026-12-22"));
  const themeCount = (e: string) => conv28.filter((d) => days8.has(d.day)).reduce((a, d) => a + (themeDays.has(d.day) ? (d.events[e] ?? 0) : 0), 0);
  const themeVisits = daily.reduce((a, d) => a + (themeDays.has(d.day) ? d.visits : 0), 0);
  const themeTiles: Array<[string, number]> = [
    ["Passent en clair", themeCount("theme-light")],
    ["Passent en sombre", themeCount("theme-dark")],
  ];
  const consentTiles: Array<[string, number]> = [
    ["Acceptent", consent7["consent-accept"] ?? 0],
    ["Refusent", consent7["consent-refuse"] ?? 0],
    ["Personnalisent", consent7["consent-partial"] ?? 0],
    ["Quittent sans choisir", cLeft],
    ["Sans suite mesurée", Math.max(0, cShown - cAnswered - cLeft)],
  ];

  const googleShare = week.visits
    ? (week.bySource.find((s) => s.source === "google")?.visits ?? 0) / week.visits
    : 0;

  return (
    <div className="space-y-12">
      <header className="space-y-3">
        <h1 className="font-display text-3xl">Statistiques</h1>
        <p className="text-sm text-muted">
          <AutoRefresh renderedAt={timeFr(now)} />
        </p>
        <SkipMyVisits />
      </header>

      <StatsTabs
        tabs={[
          { id: "direct", label: "En direct" },
          { id: "revenus", label: "Revenus" },
          { id: "audience", label: "Audience" },
          { id: "google", label: "Google" },
          { id: "lecture", label: "Lecture" },
          { id: "conversion", label: "Inscriptions" },
        ]}
      >

      <Section id="direct" title="En direct" note="Compteur interne du site : tous les visiteurs, sans cookie.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Pages vues · 5 min" value={n(live5.pageViews)} sub="lecteurs actifs à l'instant" />
          <Tile label="Visites · 30 min" value={n(live30.visits)} sub={`${n(live30.pageViews)} pages vues`} />
          <Tile
            label="Visites aujourd'hui"
            value={n(todaySum.visits)}
            sub={visitsSoFarYesterday ? `hier à la même heure : ${n(visitsSoFarYesterday)}` : undefined}
            delta={visitsSoFarYesterday ? ratio(todaySum.visits, visitsSoFarYesterday) : null}
          />
          <Tile label="Pages vues aujourd'hui" value={n(todaySum.pageViews)} />
        </div>
        <Card title="Visites heure par heure" note="Aujourd'hui, visites commencées dans l'heure, par provenance ; en pointillé, la même heure hier. Survoler une colonne pour le détail.">
          <StackedColumnChart
            title="Visites par heure et par provenance aujourd'hui"
            every={2}
            series={[
              ...AUDIENCE_SOURCES.map((key) => ({ key, label: SOURCE_LABEL[key], color: SOURCE_COLOR[key] })),
              { key: "inconnue", label: "Provenance non enregistrée", color: UNKNOWN_SOURCE_COLOR },
            ]}
            columns={hoursToday.map((h, i) => {
              const known = Object.values(h.bySource).reduce((a, v) => a + (v ?? 0), 0);
              return {
                label: `${h.hour}h`,
                values: { ...h.bySource, inconnue: Math.max(h.visits - known, 0) },
                tip: `${h.hour}h–${h.hour + 1}h : ${n(h.visits)} visites, ${n(h.pageViews)} pages vues`,
                ghost: hoursYesterday[i]?.visits ?? 0,
              };
            })}
          />
        </Card>
        <Card title="Visites par jour" note="Compteur interne, lancé le 11/12/2026.">
          <RangeLineChart
            title="Visites par jour"
            color={CHART.audience}
            emptyNote="Historique depuis le 11/12/2026."
            points={dailyShown.map((d) => ({
              label: shortDay(d.day),
              value: d.visits,
              tip: `${shortDay(d.day)} : ${n(d.visits)} visites, ${n(d.pageViews)} pages vues`,
            }))}
          />
        </Card>
        {todaySum.bySource.length > 0 && (
          <Card title="D'où viennent les lecteurs aujourd'hui">
            <Bars rows={todaySum.bySource.map((s) => ({ label: s.label, value: s.visits, color: SOURCE_COLOR[s.source] }))} />
          </Card>
        )}
      </Section>

      <Section
        id="revenus"
        title="Revenus publicitaires"
        note={
          ads
            ? `Google AdSense, mis à jour à ${timeFr(new Date(ads.updatedAt))}. Les montants du jour sont des estimations de Google, avec quelques heures de retard. Le RPM réel divise les revenus par toutes les pages vues du compteur du site ; celui d'AdSense ne compte que les pages où Google a vu sa pub (sans bloqueurs ni départs avant le consentement), il est donc plus flatteur.`
            : "Google AdSense : pas encore de chiffres reçus du VPS."
        }
      >
        {ads ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile
                label="Aujourd'hui"
                value={euro(ads.today.earnings)}
                sub={rpmLine(ads.today.earnings, [today], ads.today.rpm)}
              />
              <Tile
                label="Hier"
                value={euro(ads.yesterday.earnings)}
                sub={rpmLine(ads.yesterday.earnings, [yesterday], ads.yesterday.rpm)}
              />
              <Tile
                label="7 derniers jours"
                value={euro(ads.last7.earnings)}
                sub={rpmLine(ads.last7.earnings, lastDays(7), ads.last7.rpm)}
              />
              <Tile
                label="30 derniers jours"
                value={euro(ads.last30.earnings)}
                sub={rpmLine(ads.last30.earnings, lastDays(30), ads.last30.rpm)}
              />
            </div>
            <Card
              title="Revenus heure par heure"
              note="AdSense ne détaille pas les heures : le VPS relève le cumul du jour toutes les 15 minutes, et chaque colonne montre ce qui s'est ajouté pendant l'heure. Google publie ses chiffres avec retard : une colonne reflète l'heure du relevé, pas l'heure exacte des pubs vues."
            >
              {adsHours.length > 1 ? (
                <ColumnChart
                  title="Revenus AdSense par heure"
                  color={CHART.audience}
                  every={3}
                  points={adsHours.map((h) => {
                    const [d, hh] = h.hour.split("T");
                    return {
                      label: `${Number(hh)}h`,
                      value: h.earnings,
                      tip: `${shortDay(d)} ${Number(hh)}h : +${euro(h.earnings)}, +${n(h.pageViews)} pages vues`,
                    };
                  })}
                />
              ) : (
                <p className="py-8 text-center text-sm text-muted">Les relevés horaires commencent : la courbe se remplit au fil des heures.</p>
              )}
            </Card>
            <Card title="Revenus par jour">
              <RangeLineChart
                title="Revenus AdSense par jour"
                color={CHART.audience}
                ranges={[30, 90, 180]}
                initial={30}
                emptyNote="Les pubs ne tournent que depuis le 14/12/2026."
                points={ads.daily.map((d) => ({
                  label: shortDay(d.date),
                  value: d.earnings,
                  tip: `${shortDay(d.date)} : ${euro(d.earnings)}, ${n(d.pageViews)} pages vues, ${n(d.clicks)} clics`,
                }))}
              />
            </Card>
          </>
        ) : (
          <p className="text-sm text-muted">Les chiffres arrivent avec le prochain passage du VPS (toutes les 15 minutes).</p>
        )}
      </Section>

      <Section
        id="audience"
        title="Audience"
        note="7 derniers jours complets (hier compris). Le compteur interne tourne depuis le 11/12/2026."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <Tile label="Visites · 7 jours" value={n(week.visits)} />
          <Tile label="Pages vues · 7 jours" value={n(week.pageViews)} sub={week.visits ? `${(week.pageViews / week.visits).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} par visite` : undefined} />
          <Tile label="Part de Google" value={week.visits ? pct(googleShare, 0) : "—"} sub="des visites" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Provenance des visites">
            {week.bySource.length ? (
              <Bars rows={week.bySource.map((s) => ({ label: s.label, value: s.visits, color: SOURCE_COLOR[s.source] }))} />
            ) : (
              <p className="text-sm text-muted">Premiers chiffres demain.</p>
            )}
          </Card>
          <Card title="Articles les plus lus">
            {week.topArticles.length ? (
              <ol className="space-y-1.5 text-sm">
                {week.topArticles.map((a, i) => (
                  <li key={a.publicId} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">
                      <span className="text-muted">{i + 1}.</span>{" "}
                      <ArticleLink id={a.publicId} titles={titles} fallback="" />
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{n(a.reads)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted">Premiers chiffres demain.</p>
            )}
          </Card>
        </div>
        <Card
          title="Rebond et lecture par visite"
          note="Rebond : part des visites qui s'arrêtent à la première page. Pages par visite depuis le 11/12, rebond par provenance à partir du 15/12. Compteur interne, sans cookie : le bandeau ne le fausse pas."
        >
          <Table
            head={["Jour", "Visites", "Pages / visite", "Rebond", "Google", "Facebook", "Direct"]}
            align={["l", "r", "r", "r", "r", "r", "r"]}
            rows={engagementRows}
          />
        </Card>
        <Card
          title="Bandeau de consentement"
          note="7 derniers jours, aujourd'hui compris, depuis le 14/12/2026. Un visiteur compte une fois par visite. « Quittent sans choisir » : partis du site le bandeau encore affiché. « Sans suite mesurée » : visiteurs encore devant le bandeau, ou départ que le téléphone n'a pas signalé (appli fermée en arrière-plan)."
        >
          {cShown ? (
            <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <dt className="text-xs uppercase tracking-[0.1em] text-muted">Affiché</dt>
                <dd className="font-display mt-1 text-2xl">{n(cShown)}</dd>
              </div>
              {consentTiles.map(([label, v]) => (
                <div key={label}>
                  <dt className="text-xs uppercase tracking-[0.1em] text-muted">{label}</dt>
                  <dd className="font-display mt-1 text-2xl">{pct(v / cShown, 0)}</dd>
                  <dd className="text-xs text-muted">{n(v)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-sm text-muted">Premiers chiffres dans la journée.</p>
          )}
        </Card>
        <Card
          title="Mode clair ou sombre"
          note="7 derniers jours, aujourd'hui compris, depuis le 22/12/2026. Le site s'ouvre en sombre. Clics sur le bouton, comptés une fois par visite et par sens, avec leur part des visites. Un lecteur qui garde le clair d'une visite à l'autre n'est compté que le jour où il l'a choisi."
        >
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            {themeTiles.map(([label, v]) => (
              <div key={label}>
                <dt className="text-xs uppercase tracking-[0.1em] text-muted">{label}</dt>
                <dd className="font-display mt-1 text-2xl">{n(v)}</dd>
                <dd className="text-xs text-muted">{themeVisits ? `${pct(v / themeVisits, 1)} des visites` : "—"}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </Section>

      <Section
        id="google"
        title="Google"
        note={
          gsc
            ? `Search Console, relevée à ${timeFr(new Date(gsc.updatedAt))} (toutes les 15 min). Google publie ses chiffres avec quelques heures de retard.`
            : "Search Console : pas encore de relevé."
        }
      >
        {gsc && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile label="Clics · 28 jours" value={n(g28.clicks)} delta={ratio(g28.clicks, gPrev.clicks)} sub="vs 28 jours précédents" />
              <Tile label="Impressions · 28 jours" value={n(g28.impressions)} delta={ratio(g28.impressions, gPrev.impressions)} />
              <Tile
                label="Taux de clic"
                value={pct(g28.ctr)}
                sub={gPrev.impressions ? `contre ${pct(gPrev.ctr)} avant` : undefined}
                change={pointsChange(g28.ctr, gPrev.ctr, gPrev.impressions > 0)}
              />
              <Tile
                label="Position moyenne"
                value={g28.position.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}
                sub={gPrev.impressions ? `contre ${gPrev.position.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} avant · 1 = premier résultat` : "1 = premier résultat"}
                change={placesChange(g28.position, gPrev.position, gPrev.impressions > 0)}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Tile label="Clics aujourd'hui" value={n(gToday?.clicks ?? 0)} sub="partiel, en cours" />
              <Tile label="Clics hier" value={n(gYesterday?.clicks ?? 0)} sub={`${n(gYesterday?.impressions ?? 0)} impressions`} />
              <Tile
                label="Discover · 28 jours"
                value={n(gsc.surfaces.discover?.clicks ?? 0)}
                sub={`${n(gsc.surfaces.discover?.impressions ?? 0)} impressions`}
              />
              <Tile
                label="Google Actualités · 28 jours"
                value={n((gsc.surfaces.googleNews?.clicks ?? 0) + (gsc.surfaces.news?.clicks ?? 0))}
                sub={`${n((gsc.surfaces.googleNews?.impressions ?? 0) + (gsc.surfaces.news?.impressions ?? 0))} impressions`}
              />
            </div>
            <Card title="Clics Google heure par heure" note="Les 48 dernières heures publiées par Google (heure de Paris).">
              <ColumnChart
                title="Clics Google par heure"
                color={CHART.google}
                every={3}
                points={gHours.map((h) => {
                  const [d, hh] = h.hour.split("T");
                  return {
                    label: `${Number(hh)}h`,
                    value: h.clicks,
                    tip: `${shortDay(d)} ${Number(hh)}h : ${n(h.clicks)} clics, ${n(h.impressions)} impressions`,
                  };
                })}
              />
            </Card>
            <Card title="Clics Google par jour">
              <RangeLineChart
                title="Clics Google par jour"
                color={CHART.google}
                points={gDaily.map((d) => ({
                  label: shortDay(d.date),
                  value: d.clicks,
                  tip: `${shortDay(d.date)} : ${n(d.clicks)} clics, ${n(d.impressions)} impressions, position ${(d.position ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}`,
                }))}
              />
            </Card>
            <div className="grid gap-4">
              <Card title="Recherches qui amènent des lecteurs" note="7 derniers jours. Google masque une partie des recherches.">
                <Table
                  head={["Recherche", "Clics", "Impr.", "Pos."]}
                  align={["l", "r", "r", "r"]}
                  rows={gsc.queries.slice(0, 15).map((q) => [
                    q.query,
                    n(q.clicks),
                    n(q.impressions),
                    (q.position ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 }),
                  ])}
                />
              </Card>
              <Card title="Pages les plus cliquées sur Google" note="7 derniers jours.">
                <Table
                  head={["Page", "Clics", "Impr.", "Pos."]}
                  align={["l", "r", "r", "r"]}
                  rows={gsc.pages.slice(0, 15).map((p) => [
                    <span key="p" className="line-clamp-1">
                      <ArticleLink id={articleIdFromPath(p.page)} titles={titles} fallback={p.page.replace(/^https?:\/\/[^/]+/, "") || "/"} />
                    </span>,
                    n(p.clicks),
                    n(p.impressions),
                    (p.position ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 }),
                  ])}
                />
              </Card>
            </div>
            <Card title="Appareils" note="Clics Google sur 7 jours.">
              <Bars
                rows={gsc.devices.map((d, i) => ({
                  label: { MOBILE: "Mobile", DESKTOP: "Ordinateur", TABLET: "Tablette" }[d.device] ?? d.device,
                  value: d.clicks,
                  color: ["#257de0", "#f47230", "#00b894"][i] ?? "#9a9a9a",
                  detail: `position ${(d.position ?? 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 })}`,
                }))}
              />
            </Card>
          </>
        )}
      </Section>

      <Section
        id="lecture"
        title="Lecture"
        note={
          ga4
            ? `Google Analytics, 7 jours, relevé à ${timeFr(new Date(ga4.updatedAt))}. Ne voit que les visiteurs qui acceptent les cookies : regarder les taux et les durées, pas les volumes.`
            : "Google Analytics : pas encore de relevé."
        }
      >
        {ga4 && (
          <>
            <Card title="Par provenance" note="Visite engagée : plus de 10 secondes, ou 2 pages, ou une action.">
              <Table
                head={["Provenance", "Visites", "Engagées", "Durée moy.", "Pages / visite"]}
                align={["l", "r", "r", "r", "r"]}
                rows={ga4.sources.slice(0, 12).map((s) => [
                  `${s.sessionSource}${s.sessionMedium && s.sessionMedium !== "(none)" ? ` · ${s.sessionMedium}` : ""}`,
                  n(s.sessions),
                  pct(s.engagementRate, 0),
                  dur(s.averageSessionDuration),
                  (s.sessions ? s.screenPageViews / s.sessions : 0).toLocaleString("fr-FR", { maximumFractionDigits: 1 }),
                ])}
              />
            </Card>
            <Card title="Par page" note="Une page très visitée mais peu lue a souvent un titre qui promet plus que le texte.">
              <Table
                head={["Page", "Visites", "Engagées", "Durée moy."]}
                align={["l", "r", "r", "r"]}
                rows={ga4.pages.slice(0, 15).map((p) => [
                  <span key="p" className="line-clamp-1">
                    <ArticleLink id={articleIdFromPath(p.pagePath)} titles={titles} fallback={p.pagePath} />
                  </span>,
                  n(p.sessions),
                  <span key="e" className={p.engagementRate < 0.5 ? "font-semibold text-[#c22d2e]" : ""}>
                    {pct(p.engagementRate, 0)}
                  </span>,
                  dur(p.averageSessionDuration),
                ])}
              />
            </Card>
          </>
        )}
      </Section>
      <Section
        id="conversion"
        title="Inscriptions"
        note="Newsletter gratuite et Rempart+. Le taux d'inscription rapporte les inscriptions aux visites du compteur interne."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Inscrits newsletter" value={n(activeSubs)} sub={`dont ${n(signupsToday)} aujourd'hui`} />
          <Tile
            label="Inscriptions · 7 jours"
            value={n(signups7)}
            sub={week.visits ? `soit 1 visite sur ${n(week.visits / Math.max(signups7, 1))}` : undefined}
          />
          <Tile
            label="Taux d'inscription · 7 jours"
            value={week.visits ? pct(signups7 / week.visits, 2) : "—"}
            sub="objectif : 0,5 à 1 %"
          />
          <Tile
            label="Rempart+ actifs"
            value={n(activeMembers)}
            sub={`${n(members30.length)} nouveau${members30.length > 1 ? "x" : ""} sur 30 jours`}
          />
        </div>
        <Card title="Inscriptions à la newsletter par jour" note="30 jours, par emplacement du formulaire. Survoler une colonne pour le détail.">
          <StackedColumnChart
            title="Inscriptions à la newsletter par jour"
            every={3}
            series={Object.entries(SIGNUP_LABEL).map(([key, label]) => ({ key, label, color: SIGNUP_COLOR[key] }))}
            columns={last30.map((d) => {
              const values = subsByDay.get(d) ?? {};
              const total = Object.values(values).reduce((a, v) => a + v, 0);
              return { label: shortDay(d), values, tip: `${shortDay(d)} : ${n(total)} inscription${total > 1 ? "s" : ""}` };
            })}
          />
        </Card>
        <Card title="Parcours vers Rempart+" note="28 derniers jours, aujourd'hui compris. Comptage commencé le 22/12/2026, sans les abonnés ni l'appareil de l'éditeur.">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
            {plusSteps.map((s) => (
              <div key={s.label} className="flex flex-col justify-between">
                <dt className="text-xs uppercase tracking-[0.1em] text-muted">{s.label}</dt>
                <dd className="font-display mt-1 text-2xl">{n(s.value)}</dd>
              </div>
            ))}
          </dl>
          {boxRows.length ? (
            <div className="mt-5 border-t border-line pt-4 text-sm">
              <p className="text-xs uppercase tracking-[0.1em] text-muted">Encadré en fin d&apos;article : clics par enquête</p>
              <ul className="mt-2 space-y-1.5">
                {boxRows.map((r) => (
                  <li key={r.id} className="flex justify-between gap-4">
                    <span>{r.title}</span>
                    <span className="font-display">{n(r.value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Bandeau à mi-article" note="7 derniers jours complets. Affiché au plus une fois par mois et par lecteur.">
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs uppercase tracking-[0.1em] text-muted">Affiché</dt>
                <dd className="font-display mt-1 text-2xl">{n(bannerShown7)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.1em] text-muted">Inscriptions</dt>
                <dd className="font-display mt-1 text-2xl">{n(bannerSignups7)}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-[0.1em] text-muted">Taux</dt>
                <dd className="font-display mt-1 text-2xl">{bannerShown7 ? pct(bannerSignups7 / bannerShown7, 1) : "—"}</dd>
              </div>
            </dl>
          </Card>
          <Card title="D'où viennent les abonnés Rempart+" note="Abonnements actifs pris sur 90 jours.">
            {memberOrigins.size ? (
              <Bars
                rows={[...memberOrigins.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .map(([label, value]) => ({ label, value, color: CHART.audience }))}
              />
            ) : (
              <p className="text-sm text-muted">Aucun nouvel abonné sur la période.</p>
            )}
          </Card>
        </div>
      </Section>
      </StatsTabs>
    </div>
  );
}

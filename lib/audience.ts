/**
 * Mesure d'audience interne, sans cookie ni donnée personnelle : seuls des totaux
 * par jour sont gardés (lignes AppSetting « aud:AAAA-MM-JJ:… »), jamais d'IP,
 * d'identifiant ou de parcours. Exemptée de consentement au sens de la CNIL.
 *
 *   aud:JOUR:pv              pages vues
 *   aud:JOUR:visit:SOURCE    visites (première page d'une session), par provenance
 *   aud:JOUR:a:NUMÉRO        lectures d'un article (une par session)
 */
import { prisma } from "@/lib/prisma";

const PREFIX = "aud:";
const KEEP_DAYS = 400;

export const AUDIENCE_SOURCES = [
  "google",
  "facebook",
  "x",
  "telegram",
  "ia",
  "autres-moteurs",
  "autres-sites",
  "direct",
] as const;
export type AudienceSource = (typeof AUDIENCE_SOURCES)[number];

export const SOURCE_LABEL: Record<AudienceSource, string> = {
  google: "Google",
  facebook: "Facebook / Instagram",
  x: "X",
  telegram: "Telegram",
  ia: "IA (ChatGPT, Perplexity…)",
  "autres-moteurs": "Autres moteurs",
  "autres-sites": "Autres sites",
  direct: "Direct / inconnu",
};

export function parisDay(d: Date = new Date()): string {
  return d.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
}

/** Provenance d'une visite d'après le référent (et un éventuel utm_source). */
export function classifySource(referrer: string, utm = ""): AudienceSource {
  const u = utm.toLowerCase();
  if (u) {
    if (/facebook|fb|instagram|meta/.test(u)) return "facebook";
    if (/^x$|twitter/.test(u)) return "x";
    if (/telegram/.test(u)) return "telegram";
    if (/chatgpt|openai|perplexity|claude|gemini|copilot/.test(u)) return "ia";
  }
  let host = "";
  try {
    host = new URL(referrer).hostname.toLowerCase();
  } catch {
    // android-app://com.google.android.googlequicksearchbox (Discover, appli Google)
    if (/googlequicksearchbox|com\.google/.test(referrer)) return "google";
    return "direct";
  }
  if (!host || host.endsWith("le-rempart.org")) return "direct";
  if (/(^|\.)google\.[a-z.]+$|googlequicksearchbox/.test(host)) return "google";
  if (/facebook\.com$|fb\.com$|fb\.me$|instagram\.com$|messenger\.com$/.test(host)) return "facebook";
  if (/(^|\.)x\.com$|twitter\.com$|^t\.co$/.test(host)) return "x";
  if (/(^|\.)t\.me$|telegram\.(org|me)$/.test(host)) return "telegram";
  if (/chatgpt\.com$|openai\.com$|perplexity\.ai$|claude\.ai$|gemini\.google\.com$|copilot\.microsoft\.com$|mistral\.ai$/.test(host)) {
    return "ia";
  }
  if (/bing\.com$|duckduckgo\.com$|qwant\.com$|ecosia\.org$|yahoo\.|yandex\.|brave\.com$|startpage\.com$/.test(host)) {
    return "autres-moteurs";
  }
  return "autres-sites";
}

async function bump(keys: string[]): Promise<void> {
  for (const key of keys) {
    await prisma.$executeRaw`
      INSERT INTO "AppSetting" (key, value, "updatedAt") VALUES (${key}, '1', NOW())
      ON CONFLICT (key) DO UPDATE
      SET value = (COALESCE(NULLIF("AppSetting".value, ''), '0')::int + 1)::text, "updatedAt" = NOW()`;
  }
  if (Math.random() < 0.002) {
    const cutoff = new Date(Date.now() - KEEP_DAYS * 86_400_000);
    await prisma.$executeRaw`
      DELETE FROM "AppSetting" WHERE key LIKE 'aud:%' AND "updatedAt" < ${cutoff}`;
  }
}

/** Une page vue ; `source` seulement pour la première page d'une session. */
export async function recordPageView(source: AudienceSource | null): Promise<void> {
  const day = parisDay();
  const keys = [`${PREFIX}${day}:pv`];
  if (source) keys.push(`${PREFIX}${day}:visit:${source}`);
  await bump(keys);
}

/** Une lecture d'article (une par session), gardée pour l'historique. */
export async function recordArticleRead(publicId: number): Promise<void> {
  await bump([`${PREFIX}${parisDay()}:a:${publicId}`]);
}

export type AudienceSummary = {
  days: string[];
  pageViews: number;
  visits: number;
  bySource: Array<{ source: AudienceSource; label: string; visits: number }>;
  topArticles: Array<{ publicId: number; reads: number }>;
};

/** Totaux sur des jours donnés (AAAA-MM-JJ, heure de Paris). */
export async function audienceSummary(days: string[], topLimit = 10): Promise<AudienceSummary> {
  const rows = await prisma.appSetting.findMany({
    where: { OR: days.map((d) => ({ key: { startsWith: `${PREFIX}${d}:` } })) },
    select: { key: true, value: true },
  });
  let pageViews = 0;
  const sources = new Map<string, number>();
  const articles = new Map<number, number>();
  for (const { key, value } of rows) {
    const n = Number(value) || 0;
    const parts = key.split(":"); // aud, jour, type, …
    if (parts[2] === "pv") pageViews += n;
    else if (parts[2] === "visit") sources.set(parts[3], (sources.get(parts[3]) ?? 0) + n);
    else if (parts[2] === "a") {
      const id = Number(parts[3]);
      if (Number.isInteger(id)) articles.set(id, (articles.get(id) ?? 0) + n);
    }
  }
  const bySource = AUDIENCE_SOURCES.map((source) => ({
    source,
    label: SOURCE_LABEL[source],
    visits: sources.get(source) ?? 0,
  }))
    .filter((s) => s.visits > 0)
    .sort((a, b) => b.visits - a.visits);
  return {
    days,
    pageViews,
    visits: bySource.reduce((a, s) => a + s.visits, 0),
    bySource,
    topArticles: [...articles.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, topLimit)
      .map(([publicId, reads]) => ({ publicId, reads })),
  };
}

/** Les `n` derniers jours, aujourd'hui compris (offset 0) ou à partir d'hier (offset 1). */
export function lastDays(n: number, offset = 0): string[] {
  return Array.from({ length: n }, (_, i) => parisDay(new Date(Date.now() - (i + offset) * 86_400_000)));
}

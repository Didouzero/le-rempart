/**
 * Mesure d'audience interne, sans cookie ni donnée personnelle : seuls des totaux
 * par jour sont gardés (lignes AppSetting « aud:AAAA-MM-JJ:… »), jamais d'IP,
 * d'identifiant ou de parcours. Exemptée de consentement au sens de la CNIL.
 *
 *   aud:JOUR:pv              pages vues
 *   aud:JOUR:visit:SOURCE    visites (première page d'une session), par provenance
 *   aud:JOUR:a:NUMÉRO        lectures d'un article (une par session)
 *   aud:JOUR:land:SOURCE:PAGE  visites par provenance et page d'arrivée (article, dossier,
 *                            espace présidentielle) : quels contenus Google, les IA… amènent
 *   aud:JOUR:h:HH:pv|v       pages vues et visites par heure (graphique du jour)
 *   aud:JOUR:h:HH:vs:SOURCE  visites par heure et par provenance
 *   aud:live:MINUTE:pv|v     pages vues et visites par minute (direct), effacées après 2 h
 *   aud:JOUR:ev:NOM          événements comptés (ex. bandeau newsletter affiché)
 *   aud:JOUR:nl:SOURCE       inscriptions à la newsletter, par emplacement
 *   aud:JOUR:pvs:SOURCE      pages vues, rangées selon la provenance de la visite
 *   aud:JOUR:deep:SOURCE     visites allées au-delà de la première page (inverse du rebond)
 *   aud:JOUR:bot:NOM         pages demandées par un robot de moteur ou d'IA (GPTBot, ChatGPT-User…),
 *                            comptées par le middleware (voir lib/ai-bots.ts)
 *   aud:JOUR:botp:NOM:PAGE   pages de contenu lues par un robot « -User » (ChatGPT-User, Claude-User…),
 *                            même clé courte que landingKey : quelles pages les IA lisent pour répondre
 */
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const PREFIX = "aud:";
const KEEP_DAYS = 400;

export const AUDIENCE_SOURCES = [
  "google",
  "facebook",
  "x",
  "telegram",
  "newsletter",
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
  newsletter: "Newsletter",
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
    if (/newsletter|e-?mail|courriel/.test(u)) return "newsletter";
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
  if (!keys.length) return;
  const values = Prisma.join(keys.map((key) => Prisma.sql`(${key}, '1', NOW())`));
  await prisma.$executeRaw`
    INSERT INTO "AppSetting" (key, value, "updatedAt") VALUES ${values}
    ON CONFLICT (key) DO UPDATE
    SET value = (COALESCE(NULLIF("AppSetting".value, ''), '0')::int + 1)::text, "updatedAt" = NOW()`;
  if (Math.random() < 0.02) {
    const liveCutoff = new Date(Date.now() - 2 * 3_600_000);
    await prisma.$executeRaw`
      DELETE FROM "AppSetting" WHERE key LIKE 'aud:live:%' AND "updatedAt" < ${liveCutoff}`;
  }
  if (Math.random() < 0.002) {
    const cutoff = new Date(Date.now() - KEEP_DAYS * 86_400_000);
    await prisma.$executeRaw`
      DELETE FROM "AppSetting" WHERE key LIKE 'aud:%' AND "updatedAt" < ${cutoff}`;
  }
}

/** Heure de Paris (« 00 » à « 23 »). */
export function parisHour(d: Date = new Date()): string {
  return d.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", hour12: false }).slice(0, 2);
}

const minuteOf = (t: number) => Math.floor(t / 60_000);

/**
 * Page d'arrivée retenue pour le comptage par provenance : seulement les contenus
 * (articles, dossiers, espace présidentielle), sous une forme courte et bornée.
 */
export function landingKey(pathname: string): string | null {
  const path = pathname.split(/[?#]/)[0]!.replace(/\/+$/, "");
  const art = path.match(/^\/articles\/(\d{1,6})(?:[/-]|$)/);
  if (art) return `a${art[1]}`;
  const dos = path.match(/^\/dossiers\/(\d{1,6})$/);
  if (dos) return `d${dos[1]}`;
  const aff = path.match(/^\/affaires\/([a-z0-9-]{1,60})$/);
  if (aff) return `af/${aff[1]}`;
  if (path === "/presidentielle-2027") return "p";
  const pres = path.match(/^\/presidentielle-2027\/((?:programmes\/)?[a-z0-9-]{1,60})$/);
  if (pres) return `p/${pres[1]}`;
  return null;
}

export function isAudienceSource(s: unknown): s is AudienceSource {
  return typeof s === "string" && (AUDIENCE_SOURCES as readonly string[]).includes(s);
}

/**
 * Une page vue ; `source` seulement pour la première page d'une session. `visitSource` est la
 * provenance de la visite en cours (pages vues par provenance) et `deep` marque la deuxième page
 * de la visite (visite qui n'a pas rebondi).
 */
export async function recordPageView(
  source: AudienceSource | null,
  landing: string | null = null,
  visit: { visitSource?: AudienceSource | null; deep?: boolean } = {},
): Promise<void> {
  const now = new Date();
  const day = parisDay(now);
  const hour = `${PREFIX}${day}:h:${parisHour(now)}`;
  const live = `${PREFIX}live:${minuteOf(now.getTime())}`;
  const keys = [`${PREFIX}${day}:pv`, `${hour}:pv`, `${live}:pv`];
  if (source) keys.push(`${PREFIX}${day}:visit:${source}`, `${hour}:v`, `${hour}:vs:${source}`, `${live}:v`);
  if (source && landing) keys.push(`${PREFIX}${day}:land:${source}:${landing}`);
  const src = source ?? visit.visitSource ?? null;
  if (src) {
    keys.push(`${PREFIX}${day}:pvs:${src}`);
    if (visit.deep) keys.push(`${PREFIX}${day}:deep:${src}`);
  }
  await bump(keys);
}

/** Une page demandée par un robot de moteur ou d'IA (total par jour et par robot, et par page pour les « -User »). */
export async function recordBotHit(bot: string, page: string | null = null): Promise<void> {
  const day = parisDay();
  const keys = [`${PREFIX}${day}:bot:${bot}`];
  if (page) keys.push(`${PREFIX}${day}:botp:${bot}:${page}`);
  await bump(keys);
}

/** Pages de contenu lues par les robots « -User » sur les jours donnés, des plus lues aux moins lues. */
export async function botPages(
  days: string[],
  limit = 20,
): Promise<Array<{ page: string; hits: number; bots: Record<string, number> }>> {
  const rows = await prisma.appSetting.findMany({
    where: { OR: days.map((d) => ({ key: { startsWith: `${PREFIX}${d}:botp:` } })) },
    select: { key: true, value: true },
  });
  const pages = new Map<string, { page: string; hits: number; bots: Record<string, number> }>();
  for (const { key, value } of rows) {
    const [, , , bot, ...rest] = key.split(":");
    const page = rest.join(":");
    if (!bot || !page) continue;
    const n = Number(value) || 0;
    const entry = pages.get(page) ?? { page, hits: 0, bots: {} };
    entry.hits += n;
    entry.bots[bot] = (entry.bots[bot] ?? 0) + n;
    pages.set(page, entry);
  }
  return [...pages.values()].sort((a, b) => b.hits - a.hits).slice(0, limit);
}

/** Passages des robots par jour : { jour: { robot: n } }. */
export async function botCounts(days: string[]): Promise<Record<string, Record<string, number>>> {
  const rows = await prisma.appSetting.findMany({
    where: { OR: days.map((d) => ({ key: { startsWith: `${PREFIX}${d}:bot:` } })) },
    select: { key: true, value: true },
  });
  const out: Record<string, Record<string, number>> = {};
  for (const { key, value } of rows) {
    const [, day, , bot] = key.split(":");
    if (!day || !bot) continue;
    (out[day] ??= {})[bot] = Number(value) || 0;
  }
  return out;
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
  /** Pages d'arrivée par provenance (clé courte : a583, d15, p/programmes/immigration…). */
  landings: Partial<Record<AudienceSource, Array<{ page: string; visits: number }>>>;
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
  const landings = new Map<string, Map<string, number>>();
  for (const { key, value } of rows) {
    const n = Number(value) || 0;
    const parts = key.split(":"); // aud, jour, type, …
    if (parts[2] === "pv") pageViews += n;
    else if (parts[2] === "visit") sources.set(parts[3], (sources.get(parts[3]) ?? 0) + n);
    else if (parts[2] === "a") {
      const id = Number(parts[3]);
      if (Number.isInteger(id)) articles.set(id, (articles.get(id) ?? 0) + n);
    } else if (parts[2] === "land" && parts[3] && parts[4]) {
      const bySrc = landings.get(parts[3]) ?? new Map<string, number>();
      bySrc.set(parts[4], (bySrc.get(parts[4]) ?? 0) + n);
      landings.set(parts[3], bySrc);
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
    landings: Object.fromEntries(
      [...landings.entries()]
        .filter(([src]) => (AUDIENCE_SOURCES as readonly string[]).includes(src))
        .map(([src, pages]) => [
          src,
          [...pages.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, topLimit)
            .map(([page, visits]) => ({ page, visits })),
        ]),
    ),
  };
}

/** Les `n` derniers jours, aujourd'hui compris (offset 0) ou à partir d'hier (offset 1). */
export function lastDays(n: number, offset = 0): string[] {
  return Array.from({ length: n }, (_, i) => parisDay(new Date(Date.now() - (i + offset) * 86_400_000)));
}

/** Direct : pages vues et visites des `minutes` dernières minutes. */
export async function liveCounts(minutes: number): Promise<{ pageViews: number; visits: number }> {
  const from = minuteOf(Date.now()) - minutes + 1;
  const rows = await prisma.appSetting.findMany({
    where: { key: { startsWith: `${PREFIX}live:` } },
    select: { key: true, value: true },
  });
  let pageViews = 0;
  let visits = 0;
  for (const { key, value } of rows) {
    const [, , minute, kind] = key.split(":");
    if (Number(minute) < from) continue;
    if (kind === "pv") pageViews += Number(value) || 0;
    else if (kind === "v") visits += Number(value) || 0;
  }
  return { pageViews, visits };
}

/** Pages vues et visites heure par heure pour un jour (24 entrées), avec la provenance. */
export async function hourlyCounts(
  day: string,
): Promise<Array<{ hour: number; pageViews: number; visits: number; bySource: Partial<Record<AudienceSource, number>> }>> {
  const rows = await prisma.appSetting.findMany({
    where: { key: { startsWith: `${PREFIX}${day}:h:` } },
    select: { key: true, value: true },
  });
  const out = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    pageViews: 0,
    visits: 0,
    bySource: {} as Partial<Record<AudienceSource, number>>,
  }));
  for (const { key, value } of rows) {
    const [, , , hh, kind, source] = key.split(":");
    const slot = out[Number(hh)];
    if (!slot) continue;
    const v = Number(value) || 0;
    if (kind === "pv") slot.pageViews += v;
    else if (kind === "v") slot.visits += v;
    else if (kind === "vs" && (AUDIENCE_SOURCES as readonly string[]).includes(source)) {
      const src = source as AudienceSource;
      slot.bySource[src] = (slot.bySource[src] ?? 0) + v;
    }
  }
  return out;
}

/** Visites et pages vues jour par jour (du plus ancien au plus récent), en une seule requête. */
export async function dailyCounts(days: string[]): Promise<Array<{ day: string; pageViews: number; visits: number }>> {
  const sorted = [...days].sort();
  if (!sorted.length) return [];
  const rows = await prisma.appSetting.findMany({
    where: { key: { gte: `${PREFIX}${sorted[0]}:`, lt: `${PREFIX}${sorted[sorted.length - 1]};` } },
    select: { key: true, value: true },
  });
  const map = new Map(sorted.map((day) => [day, { day, pageViews: 0, visits: 0 }]));
  for (const { key, value } of rows) {
    const [, day, kind] = key.split(":");
    const slot = map.get(day);
    if (!slot) continue;
    if (kind === "pv") slot.pageViews += Number(value) || 0;
    else if (kind === "visit") slot.visits += Number(value) || 0;
  }
  return [...map.values()];
}

/** Événements comptés côté navigateur, liste fermée. */
export const CONSENT_EVENTS = [
  "consent-shown",
  "consent-accept",
  "consent-refuse",
  "consent-partial",
  "consent-leave",
] as const;
/** Bouton clair / sombre : une fois par visite et par sens. */
export const THEME_EVENTS = ["theme-light", "theme-dark"] as const;
/**
 * Parcours Rempart+ (depuis le 22/12/2026), hors abonnés : clic sur l'encadré d'enquête d'un article
 * ou de l'accueil, enquête ouverte, bouton de l'encadré vu à l'écran (depuis le 23/12/2026), page d'abonnement vue, paiement commencé.
 */
export const PLUS_EVENTS = ["enq-article", "enq-accueil", "enq-vue", "enq-encadre", "abo-vue", "abo-paiement"] as const;
/** Bandeau mi-article : affiché, puis champ e-mail touché ; comptés aussi par accroche (lib/nudge-pitch.ts). */
export const NUDGE_VARIANTS = ["affaire", "personne", "rubrique"] as const;
export const AUDIENCE_EVENTS = ["nl-banner", "nl-champ", ...PLUS_EVENTS, ...THEME_EVENTS, ...CONSENT_EVENTS] as const;
export type AudienceEvent = (typeof AUDIENCE_EVENTS)[number];

/** Encadrés d'enquête : le clic est compté en tout, puis enquête par enquête (« enq-article-18 »). */
export async function recordEvent(
  name: AudienceEvent,
  dossierId?: number,
  variant?: (typeof NUDGE_VARIANTS)[number],
): Promise<void> {
  const key = `${PREFIX}${parisDay()}:ev:${name}`;
  const perDossier = dossierId && (name === "enq-article" || name === "enq-accueil");
  const detail = perDossier ? dossierId : name.startsWith("nl-") ? variant : undefined;
  await bump(detail ? [key, `${key}-${detail}`] : [key]);
}

/** Une inscription à la newsletter (nouvelle ou réinscription), par emplacement. */
export async function recordNewsletterSignup(source: string): Promise<void> {
  const safe = source.replace(/[^a-z0-9-]/gi, "").slice(0, 40) || "autre";
  await bump([`${PREFIX}${parisDay()}:nl:${safe}`]);
}

/** Événements et inscriptions jour par jour. */
export async function conversionCounts(
  days: string[],
): Promise<Array<{ day: string; events: Record<string, number>; signups: Record<string, number> }>> {
  const rows = await prisma.appSetting.findMany({
    where: { OR: days.flatMap((d) => [{ key: { startsWith: `${PREFIX}${d}:ev:` } }, { key: { startsWith: `${PREFIX}${d}:nl:` } }]) },
    select: { key: true, value: true },
  });
  const map = new Map(days.map((day) => [day, { day, events: {} as Record<string, number>, signups: {} as Record<string, number> }]));
  for (const { key, value } of rows) {
    const [, day, kind, rawName] = key.split(":");
    // Le bandeau mi-article est compté par accroche (« article-banner-personne ») : une seule ligne ici.
    const name = rawName.startsWith("article-banner-") ? "article-banner" : rawName;
    const slot = map.get(day);
    if (!slot) continue;
    const bucket = kind === "ev" ? slot.events : slot.signups;
    bucket[name] = (bucket[name] ?? 0) + (Number(value) || 0);
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export type EngagementDay = {
  day: string;
  /** Par provenance : visites, pages vues, visites allées au-delà d'une page. */
  bySource: Partial<Record<AudienceSource, { visits: number; pageViews: number; deep: number }>>;
  /** Bandeau de consentement : affiché, accepté, refusé, personnalisé, quitté sans choisir. */
  consent: Record<(typeof CONSENT_EVENTS)[number], number>;
};

/** Rebond, pages par visite et choix du bandeau, jour par jour (du plus ancien au plus récent). */
export async function engagementCounts(days: string[]): Promise<EngagementDay[]> {
  const rows = await prisma.appSetting.findMany({
    where: {
      OR: days.flatMap((d) =>
        ["visit", "pvs", "deep", "ev:consent-"].map((k) => ({ key: { startsWith: `${PREFIX}${d}:${k}` } })),
      ),
    },
    select: { key: true, value: true },
  });
  const emptyConsent = () =>
    Object.fromEntries(CONSENT_EVENTS.map((e) => [e, 0])) as EngagementDay["consent"];
  const map = new Map(days.map((day) => [day, { day, bySource: {}, consent: emptyConsent() } as EngagementDay]));
  for (const { key, value } of rows) {
    const [, day, kind, name] = key.split(":");
    const slot = map.get(day);
    if (!slot) continue;
    const v = Number(value) || 0;
    if (kind === "ev") {
      if ((CONSENT_EVENTS as readonly string[]).includes(name)) slot.consent[name as keyof EngagementDay["consent"]] += v;
      continue;
    }
    if (!isAudienceSource(name)) continue;
    const s = (slot.bySource[name] ??= { visits: 0, pageViews: 0, deep: 0 });
    if (kind === "visit") s.visits += v;
    else if (kind === "pvs") s.pageViews += v;
    else if (kind === "deep") s.deep += v;
  }
  return [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
}

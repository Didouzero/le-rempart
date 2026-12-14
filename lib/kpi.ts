/**
 * Résumés Search Console, GA4 et AdSense poussés en base par le VPS (tools/seo/kpi-push.mjs,
 * toutes les 15 minutes), lus par la page Statistiques de l'admin.
 */
import { prisma } from "@/lib/prisma";

export type GscRow = { clicks: number; impressions: number; ctr: number; position: number | null };

export type GscKpi = {
  updatedAt: string;
  daily: Array<GscRow & { date: string }>;
  hourly: Array<GscRow & { hour: string }>; // « AAAA-MM-JJTHH », heure de Paris
  queries: Array<GscRow & { query: string }>;
  pages: Array<GscRow & { page: string }>;
  devices: Array<GscRow & { device: string }>;
  surfaces: Record<string, GscRow | null>;
};

export type Ga4Row = {
  sessions: number;
  engagedSessions: number;
  engagementRate: number;
  averageSessionDuration: number;
  screenPageViews: number;
};

export type Ga4Kpi = {
  updatedAt: string;
  sources: Array<Ga4Row & { sessionSource: string; sessionMedium: string }>;
  pages: Array<Ga4Row & { pagePath: string }>;
  devices: Array<Ga4Row & { deviceCategory: string }>;
};

export type AdsenseRow = { earnings: number; pageViews: number; rpm: number; impressions: number; clicks: number };

export type AdsenseKpi = {
  updatedAt: string;
  currency: string;
  today: AdsenseRow;
  yesterday: AdsenseRow;
  last7: AdsenseRow;
  last30: AdsenseRow;
  daily: Array<AdsenseRow & { date: string }>;
  /** Cumul du jour relevé chaque heure par le VPS (« AAAA-MM-JJTHH », heure de Paris). */
  hourly?: Array<{ hour: string; earnings: number; pageViews: number; clicks: number }>;
};

async function read<T>(key: string): Promise<T | null> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  if (!row) return null;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
}

export const readGscKpi = () => read<GscKpi>("kpi:gsc");
export const readGa4Kpi = () => read<Ga4Kpi>("kpi:ga4");
export const readAdsenseKpi = () => read<AdsenseKpi>("kpi:adsense");

/** Numéro d'article d'une URL ou d'un chemin « /articles/583 ». */
export function articleIdFromPath(pathOrUrl: string): number | null {
  const m = pathOrUrl.match(/\/articles\/(\d+)/);
  return m ? Number(m[1]) : null;
}

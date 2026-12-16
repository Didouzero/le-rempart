import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hourlyCounts, parisDay } from "@/lib/audience";
import { readAdsenseKpi } from "@/lib/kpi";

export const dynamic = "force-dynamic";

/**
 * Chiffres du jour pour le widget iPhone de l'éditeur (journée à l'heure de Paris, remise à zéro à minuit) :
 * revenus AdSense estimés, visites venues de Google et pages vues (compteur interne, en temps réel),
 * inscrits actifs à la newsletter gratuite. Totaux seulement, aucune donnée personnelle.
 */
export async function GET() {
  const now = new Date();
  const day = parisDay(now);
  const [ads, hours, subscribers, recent] = await Promise.all([
    readAdsenseKpi().catch(() => null),
    hourlyCounts(day),
    prisma.newsletterSubscriber.count({ where: { unsubscribedAt: null } }),
    prisma.newsletterSubscriber.findMany({
      where: { unsubscribedAt: null, createdAt: { gte: new Date(now.getTime() - 26 * 3_600_000) } },
      select: { createdAt: true },
    }),
  ]);
  // Les inscrits « du jour » : depuis minuit, heure de Paris.
  const todaySubs = recent.filter((r) => parisDay(r.createdAt) === day).length;
  // Les revenus du relevé AdSense ne comptent que s'ils sont bien ceux d'aujourd'hui.
  const adsFresh = ads?.updatedAt && parisDay(new Date(ads.updatedAt)) === day;
  const body = {
    day,
    updatedAt: now.toISOString(),
    revenue: adsFresh ? ads!.today.earnings : 0,
    revenueAt: ads?.updatedAt ?? null,
    googleVisits: hours.reduce((a, h) => a + (h.bySource.google ?? 0), 0),
    pageViews: hours.reduce((a, h) => a + h.pageViews, 0),
    subscribers,
    subscribersToday: todaySubs,
    // Pages vues heure par heure (0 à 23 h, heure de Paris), pour le graphique de la journée.
    hours: hours.map((h) => h.pageViews),
  };
  return NextResponse.json(body, {
    headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=60" },
  });
}

import type { Metadata } from "next";
import { CountView } from "@/components/PlusTracking";
import { RempartPlusOffer } from "@/components/RempartPlusOffer";
import { hasActiveRempartPlus } from "@/lib/membership";
import { prisma, withDbTimeout } from "@/lib/prisma";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "S'abonner au Rempart+",
  description:
    "Rempart+ à 4,90 €/mois : le brief approfondi chaque matin et les dossiers exclusifs.",
  path: "/s-abonner",
});

type Props = {
  searchParams: Promise<{ success?: string; canceled?: string; enquete?: string }>;
};

/** Enquête que le lecteur voulait lire (?enquete=19), rappelée en tête de page. */
async function wantedDossier(param: string | undefined) {
  if (!param || !/^\d{1,5}$/.test(param)) return null;
  return withDbTimeout(
    prisma.specialDossier.findFirst({
      where: { publicId: Number(param), publishedAt: { not: null } },
      select: { publicId: true, title: true },
    }),
  ).catch(() => null);
}

export default async function SabonnerPage({ searchParams }: Props) {
  const params = await searchParams;
  const status =
    params.success === "1"
      ? ("success" as const)
      : params.canceled === "1"
        ? ("canceled" as const)
        : null;
  const [alreadyPlus, dossier] = await Promise.all([hasActiveRempartPlus(), wantedDossier(params.enquete)]);

  return (
    <div className="animate-fade-up">
      {status || alreadyPlus ? null : <CountView event="abo-vue" />}
      <RempartPlusOffer
        alreadyPlus={alreadyPlus}
        status={status}
        showHowItWorks
        titleAs="h1"
        joinOnTop
        dossier={dossier}
      />
    </div>
  );
}

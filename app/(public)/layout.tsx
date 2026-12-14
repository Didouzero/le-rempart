import { AdAnchor } from "@/components/AdAnchor";
import { AdsenseAuto } from "@/components/AdSlot";
import { AudienceBeacon } from "@/components/AudienceBeacon";
import { ElectionBand } from "@/components/presidentielle/ElectionBand";
import { BackToTop } from "@/components/BackToTop";
import { Header } from "@/components/Header";
import { JsonLd } from "@/components/JsonLd";
import { NavigationProgress } from "@/components/NavigationProgress";
import { Suspense } from "react";
import { PlusProvider } from "@/components/PlusProvider";
import { SiteFooter } from "@/components/SiteFooter";
import { organizationJsonLd } from "@/lib/seo";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Aucun cookie lu ici : les pages publiques doivent rester en cache CDN.
  return (
    <PlusProvider>
      <div className="site-shell flex min-h-screen flex-col">
        <JsonLd data={organizationJsonLd()} />
        <AudienceBeacon />
        {/* useSearchParams exige une limite Suspense pour ne pas rendre la page dynamique. */}
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <Header />
        <ElectionBand />
        <div className="mx-auto w-full max-w-6xl flex-1 xl:px-4">
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
            {children}
          </main>
        </div>
        <SiteFooter />
        <BackToTop />
        <AdsenseAuto />
        <AdAnchor />
        {/* Le bas de page reste lisible au-dessus de l'ancre. */}
        <div aria-hidden style={{ height: "var(--ancre-h, 0px)" }} />
      </div>
    </PlusProvider>
  );
}

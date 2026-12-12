"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Mesure d'audience interne, sans cookie : une page vue à chaque changement de page,
 * et la provenance (référent) avec la page d'arrivée pour la première page de la session seulement.
 */
export function AudienceBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    let isNewVisit = false;
    try {
      if (!sessionStorage.getItem("rempart-visite")) {
        sessionStorage.setItem("rempart-visite", "1");
        isNewVisit = true;
      }
    } catch {
      isNewVisit = true;
    }
    let utm = "";
    try {
      utm = new URLSearchParams(window.location.search).get("utm_source") || "";
    } catch {}
    fetch("/api/audience", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        isNewVisit ? { n: 1, r: document.referrer, u: utm, p: pathname } : { n: 0 },
      ),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);
  return null;
}

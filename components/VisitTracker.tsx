"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import type { RawVisit } from "@/lib/visit-origin";

/**
 * Garde en mémoire, le temps de la visite, la page d'arrivée, le site d'où vient le
 * lecteur et la page précédente. Rien n'est écrit sur l'appareil (ni cookie ni stockage) :
 * tout disparaît en fermant l'onglet. Sert seulement à dire, au moment d'un abonnement
 * Rempart+, d'où il part.
 */
type VisitState = RawVisit & { currentPath?: string };

declare global {
  interface Window {
    __rempartVisit?: VisitState;
  }
}

export function readVisit(): RawVisit {
  const v = typeof window === "undefined" ? undefined : window.__rempartVisit;
  // Arrivée directe sur la page d'abonnement : la page précédente est dans le référent.
  let previousPath = v?.previousPath ?? null;
  if (!previousPath && typeof document !== "undefined" && document.referrer) {
    try {
      const ref = new URL(document.referrer);
      if (ref.host === window.location.host) previousPath = ref.pathname;
    } catch {}
  }
  return {
    previousPath,
    landing: v?.landing ?? null,
    referrer: v?.referrer ?? null,
    utmSource: v?.utmSource ?? null,
  };
}

export function VisitTracker() {
  const pathname = usePathname();
  useEffect(() => {
    const w = window;
    if (!w.__rempartVisit) {
      const params = new URLSearchParams(w.location.search);
      let referrer = document.referrer || null;
      try {
        if (referrer && new URL(referrer).host === w.location.host) referrer = null;
      } catch {}
      w.__rempartVisit = {
        landing: pathname,
        referrer,
        utmSource: params.get("utm_source"),
        currentPath: pathname,
        previousPath: null,
      };
      return;
    }
    const v = w.__rempartVisit;
    if (v.currentPath !== pathname) {
      v.previousPath = v.currentPath ?? null;
      v.currentPath = pathname;
    }
  }, [pathname]);
  return null;
}

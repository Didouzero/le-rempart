"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const sessionGet = (k: string) => {
  try {
    return sessionStorage.getItem(k);
  } catch {
    return null;
  }
};
const sessionSet = (k: string, v: string) => {
  try {
    sessionStorage.setItem(k, v);
  } catch {}
};

/** Appareil de l'éditeur : jamais compté (réglé depuis les statistiques de l'admin, ou ?ne-pas-me-compter=1). */
export const SKIP_KEY = "rempart-ne-pas-compter";

function isSkippedDevice(): boolean {
  try {
    const flag = new URLSearchParams(window.location.search).get("ne-pas-me-compter");
    if (flag === "1") localStorage.setItem(SKIP_KEY, "1");
    if (flag === "0") localStorage.removeItem(SKIP_KEY);
    return localStorage.getItem(SKIP_KEY) === "1";
  } catch {
    return false;
  }
}

function sendEvent(e: string, beacon = false) {
  const body = JSON.stringify({ e });
  if (beacon && navigator.sendBeacon?.("/api/audience", body)) return;
  fetch("/api/audience", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(
    () => {},
  );
}

type TcData = {
  eventStatus?: string;
  gdprApplies?: boolean;
  purpose?: { consents?: Record<string, boolean> };
};
type TcfApi = (cmd: string, version: number, cb: (data: TcData, ok: boolean) => void) => void;

/**
 * Bandeau de consentement de Google : compte, sans rien garder sur le visiteur, combien le voient,
 * acceptent, refusent, personnalisent, ou quittent le site sans avoir choisi.
 */
function watchConsent() {
  let shown = false;
  let decided = false;
  const onLeave = () => {
    if (shown && !decided && sessionGet("rempart-cmp") === "shown") {
      sessionSet("rempart-cmp", "left");
      sendEvent("consent-leave", true);
    }
  };
  window.addEventListener("pagehide", onLeave);

  let tries = 0;
  const timer = window.setInterval(() => {
    const api = (window as Window & { __tcfapi?: TcfApi }).__tcfapi;
    if (!api) {
      if (++tries > 40) window.clearInterval(timer);
      return;
    }
    window.clearInterval(timer);
    api("addEventListener", 2, (data, ok) => {
      if (!ok || !data) return;
      if (data.eventStatus === "cmpuishown") {
        shown = true;
        if (sessionGet("rempart-cmp") !== "shown") {
          sessionSet("rempart-cmp", "shown");
          sendEvent("consent-shown");
        }
      } else if (data.eventStatus === "useractioncomplete" && !decided) {
        decided = true;
        sessionSet("rempart-cmp", "done");
        const consents = data.purpose?.consents ?? {};
        const given = Object.values(consents).filter(Boolean).length;
        const total = Math.max(Object.keys(consents).length, 1);
        sendEvent(given === 0 ? "consent-refuse" : given >= total - 1 ? "consent-accept" : "consent-partial");
      }
    });
  }, 250);
}

/**
 * Mesure d'audience interne, sans cookie : une page vue à chaque changement de page,
 * et la provenance (référent) avec la page d'arrivée pour la première page de la session seulement.
 * La provenance reste en mémoire le temps de la visite (sessionStorage), pour ranger les pages
 * suivantes et repérer la deuxième page (visite sans rebond).
 */
export function AudienceBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (isSkippedDevice()) return;
    watchConsent();
  }, []);
  useEffect(() => {
    if (isSkippedDevice()) return;
    const isNewVisit = !sessionGet("rempart-visite");
    if (isNewVisit) sessionSet("rempart-visite", "1");
    const pages = isNewVisit ? 1 : Number(sessionGet("rempart-pages") || "1") + 1;
    sessionSet("rempart-pages", String(pages));
    let utm = "";
    try {
      utm = new URLSearchParams(window.location.search).get("utm_source") || "";
    } catch {}
    const src = sessionGet("rempart-src");
    fetch("/api/audience", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        isNewVisit
          ? { n: 1, r: document.referrer, u: utm, p: pathname }
          : { n: 0, ...(src ? { s: src } : {}), ...(pages === 2 ? { d: 1 } : {}) },
      ),
      keepalive: true,
    })
      .then((res) => (isNewVisit && res.status === 200 ? res.json() : null))
      .then((data: { s?: string } | null) => {
        if (data?.s) sessionSet("rempart-src", data.s);
      })
      .catch(() => {});
  }, [pathname]);
  return null;
}

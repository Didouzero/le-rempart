/**
 * Origine d'un abonnement Rempart+, calculée côté serveur à partir de ce que le
 * navigateur a gardé en mémoire pendant la visite (components/VisitTracker.tsx) :
 * aucune donnée n'est écrite sur l'appareil du lecteur.
 */

export type VisitOrigin = {
  /** Page du site d'où le lecteur est arrivé sur /s-abonner. */
  page: string | null;
  /** Provenance de la visite : newsletter, facebook, x, google, direct, ou le domaine. */
  source: string;
  /** Première page vue pendant cette visite. */
  landing: string | null;
};

export type RawVisit = {
  previousPath?: string | null;
  landing?: string | null;
  referrer?: string | null;
  utmSource?: string | null;
};

const SITE_HOSTS = /(^|\.)le-rempart\.org$/i;

function cleanPath(value: string | null | undefined): string | null {
  if (!value) return null;
  const path = value.trim().slice(0, 200);
  return path.startsWith("/") ? path : null;
}

/** Classe le site d'où vient la visite en quelques familles lisibles. */
export function classifySource(referrer: string | null | undefined, utmSource?: string | null): string {
  const utm = utmSource?.trim().toLowerCase();
  if (utm) return utm.slice(0, 40);
  if (!referrer) return "direct";
  let host = "";
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "direct";
  }
  if (!host || SITE_HOSTS.test(host)) return "direct";
  if (/(^|\.)(facebook\.com|fb\.com|fb\.me)$/.test(host)) return "facebook";
  if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
  if (/(^|\.)(x\.com|twitter\.com|t\.co)$/.test(host)) return "x";
  if (/(^|\.)(t\.me|telegram\.org)$/.test(host)) return "telegram";
  if (/(^|\.)(mail\.google\.com|outlook\.live\.com|mail\.yahoo\.com)$/.test(host)) return "e-mail";
  if (/(^|\.)google\.[a-z.]+$/.test(host) || host === "news.google.com") return "google";
  if (/(^|\.)(bing\.com|duckduckgo\.com|qwant\.com|ecosia\.org)$/.test(host)) return "moteur";
  return host.slice(0, 60);
}

export function visitOrigin(raw: RawVisit | null | undefined): VisitOrigin {
  return {
    page: cleanPath(raw?.previousPath),
    source: classifySource(raw?.referrer, raw?.utmSource),
    landing: cleanPath(raw?.landing),
  };
}

/** Champs à poser dans les métadonnées Stripe (chaînes de 500 caractères au plus). */
export function originMetadata(origin: VisitOrigin): Record<string, string> {
  return {
    origin_page: origin.page || "",
    origin_source: origin.source,
    origin_landing: origin.landing || "",
  };
}

/** Relit l'origine dans les métadonnées Stripe d'une session ou d'un abonnement. */
export function originFromMetadata(meta: Record<string, string> | null | undefined) {
  if (!meta?.origin_source) return {};
  return {
    originPage: meta.origin_page || null,
    originSource: meta.origin_source,
    originLanding: meta.origin_landing || null,
  };
}

import { isAdFree } from "@/lib/ad-free";

/**
 * Consentement aux cookies : bandeau de Google (AdSense, « Confidentialité et messages »,
 * CMP certifiée TCF), chargé avec le script AdSense. Il couvre la publicité et la mesure
 * d'audience, et transmet le choix au Consent Mode v2 de Google.
 */

/**
 * Consent Mode v2, exécuté dans le <head> avant Tag Manager et GA4 : tout est refusé
 * tant que le visiteur n'a pas accepté dans le bandeau de Google, qui met ces signaux à jour.
 */
export const CONSENT_DEFAULT_SCRIPT = `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
  wait_for_update: 500
});`;

/** Ouvre le bandeau dès l'arrivée sur la page (voir openConsentSettings). */
export const OPEN_PARAM = "cookies";

type GoogleFc = { callbackQueue?: Array<() => void>; showRevocationMessage?: () => void };

/** Rouvre le bandeau de Google pour changer son choix. */
export function openConsentSettings() {
  const w = window as Window & { googlefc?: GoogleFc; __tcfapi?: unknown };
  // Page sans pub : le bandeau de Google n'y est pas chargé. On l'ouvre depuis la page Confidentialité.
  if (!w.__tcfapi && isAdFree(w.location.pathname)) {
    w.location.assign(`/confidentialite?${OPEN_PARAM}=1`);
    return;
  }
  w.googlefc = w.googlefc || {};
  w.googlefc.callbackQueue = w.googlefc.callbackQueue || [];
  w.googlefc.callbackQueue.push(() => w.googlefc?.showRevocationMessage?.());
}

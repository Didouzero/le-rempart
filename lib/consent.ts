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

type GoogleFc = { callbackQueue?: Array<() => void>; showRevocationMessage?: () => void };

/** Rouvre le bandeau de Google pour changer son choix. */
export function openConsentSettings() {
  const w = window as Window & { googlefc?: GoogleFc };
  w.googlefc = w.googlefc || {};
  w.googlefc.callbackQueue = w.googlefc.callbackQueue || [];
  w.googlefc.callbackQueue.push(() => w.googlefc?.showRevocationMessage?.());
}

/**
 * Pages sans aucune publicité (décision de l'éditeur, 22/12/2026) : celles qui présentent ou
 * vendent Rempart+. Une pub y rapporte moins d'un euro par mois et y concurrence l'abonnement.
 */
const AD_FREE = [/^\/dossiers(\/|$)/, /^\/rubriques\/enquetes(\/|$)/, /^\/s-abonner(\/|$)/, /^\/resilier(\/|$)/, /^\/connexion(\/|$)/];

export function isAdFree(pathname: string | null | undefined): boolean {
  return AD_FREE.some((re) => re.test(pathname || ""));
}

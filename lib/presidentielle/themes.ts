/** Thèmes des programmes, dans l'ordre d'affichage. */
export const THEMES = [
  { key: "securite", label: "Sécurité", long: "la sécurité" },
  { key: "immigration", label: "Immigration", long: "l'immigration" },
  { key: "economie", label: "Économie", long: "l'économie" },
  { key: "fiscalite", label: "Impôts", long: "les impôts" },
  { key: "retraites", label: "Retraites", long: "les retraites" },
  { key: "energie", label: "Énergie", long: "l'énergie" },
  { key: "europe", label: "Europe", long: "l'Europe" },
  { key: "justice", label: "Justice", long: "la justice" },
  { key: "education", label: "École", long: "l'école" },
  { key: "sante", label: "Santé", long: "la santé" },
] as const;

export type ThemeKey = (typeof THEMES)[number]["key"];

export function themeMeta(key: string) {
  return THEMES.find((t) => t.key === key);
}

export function isThemeKey(key: string): key is ThemeKey {
  return THEMES.some((t) => t.key === key);
}

/**
 * Retire les mentions de source entre parenthèses (« (Public Sénat, 27 janvier 2026) ») :
 * les sources restent dans les fiches pour la vérification, pas à l'écran.
 */
export function stripCitations(text: string): string {
  return text
    .replace(
      /\s*\((?=[^()]*(?:\b(?:19|20)\d{2}\b|franceinfo|Public Sénat|LCP|AFP|Toute l'Europe|PolitiqueMatin|Euronews|Sud Radio|sa page|sa propre page|Le Figaro|Le Monde|JDD|Selectra|Surligneurs|L'Étudiant|programme Attal|Les Échos|Libération))[^()]*\)/g,
      "",
    )
    // « selon LCP » et consorts : le texte dit les faits, sans renvoyer à un média.
    .replace(/\bselon (?:l'AFP|LCP|Public Sénat|Selectra|franceinfo|Toute l'Europe), /g, "")
    .replace(/,?\s*selon (?:le décompte de )?(?:l'AFP|LCP|Public Sénat|Selectra|franceinfo|Toute l'Europe)(?=[\s.,;:])/g, "")
    // Espace avant point et virgule seulement : « : » et « ; » gardent leur espace.
    .replace(/\s+([.,])/g, "$1")
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

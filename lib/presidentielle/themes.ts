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

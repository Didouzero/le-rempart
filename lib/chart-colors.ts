/* Palette des graphiques (thème clair de l'admin), validée pour les daltonismes. */
/* Module ordinaire (pas « use client ») : la page serveur doit pouvoir lire ces valeurs. */
export const CHART = {
  surface: "#ffffff",
  grid: "#e7e7e7",
  axis: "#c2c2c2",
  ink: "#191919",
  muted: "#666666",
  audience: "#a06d16", // l'audience du site : couleur de la marque
  google: "#257de0",
};


/* Couleur de chaque provenance, fixe (jamais selon le rang). Ordre de la palette validée. */
export const SOURCE_COLOR = {
  google: "#257de0",
  facebook: "#f47230",
  x: "#00b894",
  telegram: "#f2a600",
  ia: "#ee7fac",
  "autres-moteurs": "#008a17",
  "autres-sites": "#6a4ce2",
  direct: "#9a9a9a",
} as const;

/** Visites d'avant l'enregistrement de la provenance par heure (11/12/2026 au soir). */
export const UNKNOWN_SOURCE_COLOR = "#d9d4cb";

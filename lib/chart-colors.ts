/* Palette des graphiques (neutres selon le thème de l'admin), validée pour les daltonismes. */
/* Module ordinaire (pas « use client ») : la page serveur doit pouvoir lire ces valeurs. */
export const CHART = {
  // Neutres liés au thème (jour/nuit) : variables CSS, valables dans les attributs SVG comme dans style.
  surface: "var(--card)",
  grid: "var(--rule)",
  axis: "color-mix(in srgb, var(--muted) 50%, transparent)",
  ink: "var(--ink)",
  muted: "var(--muted)",
  audience: "#a06d16", // l'audience du site : couleur de la marque
  google: "#257de0",
};


/* Couleur de chaque provenance, fixe (jamais selon le rang). Ordre de la palette validée. */
export const SOURCE_COLOR = {
  google: "#257de0",
  facebook: "#f47230",
  x: "#00b894",
  telegram: "#f2a600",
  newsletter: "#c22f4a",
  ia: "#ee7fac",
  "autres-moteurs": "#008a17",
  "autres-sites": "#6a4ce2",
  direct: "#9a9a9a",
} as const;

/** Visites d'avant l'enregistrement de la provenance par heure (11/12/2026 au soir). */
export const UNKNOWN_SOURCE_COLOR = "#d9d4cb";

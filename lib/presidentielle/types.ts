import type { ThemeKey } from "@/lib/presidentielle/themes";

export type Measure = { title: string; text: string; source: string; url?: string };
export type ThemeBlock = { measures: Measure[]; reading?: string };
export type Stance = { theme: ThemeKey; label: string; tone: "fort" | "modere" | "flou" };

/** Fiche complète d'un candidat (fichier JSON de lib/presidentielle/fiches). */
export type CandidateFiche = {
  slug: string;
  name: string;
  party: string;
  family: string;
  birthDate?: string;
  currentRole?: string;
  status: string;
  declaredOn?: string;
  declaredSource?: { label: string; url: string } | null;
  /**
   * Photo en plan large : `ratio` (largeur / hauteur de l'image) et `focus`, centre du visage
   * (x, y) et hauteur du visage (h), en fractions de l'image. Sans `focus`, repli : `fit`
   * « contain » montre un portrait serré en entier sur un fond flou.
   */
  photo?: {
    url: string;
    page: string;
    credit: string;
    fit?: "contain";
    ratio?: number;
    focus?: { x: number; y: number; h: number };
  } | null;
  standfirst: string;
  brief: string[];
  themes: Partial<Record<ThemeKey, ThemeBlock>>;
  stances: Stance[];
  tag?: string;
  sources: Array<{ label: string; url: string }>;
  notes?: string;
  /** Date de dernière mise à jour de la fiche (AAAA-MM-JJ). */
  updatedAt: string;
  /**
   * Candidat qui a renoncé : sa fiche reste en ligne (les recherches sur son nom y arrivent),
   * avec un encadré en tête, mais il sort de la liste et des comparatifs. Voir fiches/index.ts.
   */
  withdrawn?: { on: string; text: string; supports?: string };
  /** Titre et description propres à Google, quand le modèle commun ne convient pas. */
  seoTitle?: string;
  seoDescription?: string;
};

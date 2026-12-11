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
  /** fit « contain » : portrait serré, montré en entier sur un fond flou plutôt que rogné. */
  photo?: { url: string; page: string; credit: string; fit?: "contain" } | null;
  standfirst: string;
  brief: string[];
  themes: Partial<Record<ThemeKey, ThemeBlock>>;
  stances: Stance[];
  tag?: string;
  sources: Array<{ label: string; url: string }>;
  notes?: string;
  /** Date de dernière mise à jour de la fiche (AAAA-MM-JJ). */
  updatedAt: string;
};

/** Motifs de départ proposés après une résiliation (réponse facultative). */
export const CANCEL_REASONS = {
  enquete: "Je voulais lire une seule enquête",
  prix: "C'est trop cher",
  temps: "Je n'ai pas le temps de lire",
  contenu: "Le contenu ne me convient pas",
  autre: "Autre raison",
} as const;

export type CancelReason = keyof typeof CANCEL_REASONS;

export const CANCEL_COMMENT_MAX = 500;

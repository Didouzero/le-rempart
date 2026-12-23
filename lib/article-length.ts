/** Longueurs contrôlées avant publication, en mots. */
export const ARTICLE_LENGTH = {
  /** Enquête Rempart+ : lisible en 8 à 10 minutes, 2 000 à 2 500 mots (décision du 14/12/2026). */
  investigationHardMaxWords: 3200,
  investigationMinWords: 1800,
  investigationTargetMin: 2000,
  investigationTargetMax: 2500,
} as const;

/** Repères de l'élection présidentielle de 2027. */
export const ELECTION = {
  path: "/presidentielle-2027",
  label: "Présidentielle 2027",
  // Calendrier avancé d'une semaine par l'Élysée le 23/12/2026 (18 avril et 2 mai auparavant).
  firstRound: "2027-04-11",
  secondRound: "2027-04-25",
  /** Sixième vendredi avant le premier tour, à 18 heures (loi du 6 novembre 1962, art. 3). */
  sponsorshipDeadline: "2027-03-05",
  /** Date à laquelle la liste des candidats a été relue. */
  rosterCheckedOn: "2026-12-20",
} as const;

export function candidatePath(slug: string): string {
  return `${ELECTION.path}/${slug}`;
}

export function themePath(theme: string): string {
  return `${ELECTION.path}/programmes/${theme}`;
}

/** « de Marine Le Pen », « d'Éric Zemmour » : l'élision devant une voyelle. */
export function deName(name: string): string {
  return /^[AEIOUYÉÈÊÀÂÎÔ]/i.test(name) ? `d'${name}` : `de ${name}`;
}

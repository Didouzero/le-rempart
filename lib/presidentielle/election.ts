/** Repères de l'élection présidentielle de 2027. */
export const ELECTION = {
  path: "/presidentielle-2027",
  label: "Présidentielle 2027",
  firstRound: "2027-04-18",
  secondRound: "2027-05-02",
  sponsorshipDeadline: "2027-03-12",
  /** Date à laquelle la liste des candidats a été relue. */
  rosterCheckedOn: "2026-12-12",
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

/**
 * Candidats à la présidentielle 2027, relus le 11/12/2026 d'après Toute l'Europe (mise à jour
 * du 03/12/2026), ICI et le jeu de données Hémicycle sur data.gouv.fr. Une fiche complète
 * existe quand un fichier du même nom est dans lib/presidentielle/fiches.
 */
import { THEMES } from "@/lib/presidentielle/themes";
import type { CandidateFiche } from "@/lib/presidentielle/types";
import allFiches from "@/lib/presidentielle/fiches/index";

export type RosterEntry = {
  slug: string;
  name: string;
  party: string;
  family: string;
  /** Mention courte affichée sous le nom. */
  status: string;
  main: boolean;
  /** Photo de la carte tant que la fiche n'existe pas (ensuite, celle de la fiche). */
  photo?: NonNullable<CandidateFiche["photo"]>;
};

export const ROSTER: RosterEntry[] = [
  { slug: "marine-le-pen", name: "Marine Le Pen", party: "Rassemblement national", family: "Droite nationale", status: "Candidate déclarée", main: true },
  { slug: "eric-zemmour", name: "Éric Zemmour", party: "Reconquête", family: "Droite nationale", status: "Candidat déclaré", main: true },
  { slug: "bruno-retailleau", name: "Bruno Retailleau", party: "Les Républicains", family: "Droite", status: "Désigné par son parti", main: true },
  { slug: "david-lisnard", name: "David Lisnard", party: "Nouvelle Énergie", family: "Droite", status: "Candidat déclaré", main: true },
  { slug: "dominique-de-villepin", name: "Dominique de Villepin", party: "La France humaniste", family: "Divers", status: "Candidat déclaré", main: true },
  { slug: "edouard-philippe", name: "Édouard Philippe", party: "Horizons", family: "Centre droit", status: "Candidat déclaré", main: true },
  { slug: "gabriel-attal", name: "Gabriel Attal", party: "Renaissance", family: "Centre", status: "Candidat déclaré", main: true },
  { slug: "bernard-cazeneuve", name: "Bernard Cazeneuve", party: "La Convention", family: "Gauche", status: "Candidature non officialisée", main: true },
  { slug: "raphael-glucksmann", name: "Raphaël Glucksmann", party: "Place publique", family: "Gauche", status: "Vainqueur de la primaire", main: true },
  {
    slug: "marine-tondelier",
    name: "Marine Tondelier",
    party: "Les Écologistes",
    family: "Écologistes",
    status: "Sous réserve du vote des adhérents",
    main: true,
    photo: {
      url: "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3c/20210819_tondelier.m_5686.jpg/1280px-20210819_tondelier.m_5686.jpg",
      page: "https://commons.wikimedia.org/wiki/File:20210819_tondelier.m_5686.jpg",
      credit: "Greenbox / Wikimedia Commons, CC BY-SA 4.0",
      ratio: 4276 / 2856,
      focus: { x: 0.42, y: 0.4, h: 0.4 },
    },
  },
  { slug: "fabien-roussel", name: "Fabien Roussel", party: "Parti communiste français", family: "Gauche", status: "Candidat déclaré", main: true },
  { slug: "jean-luc-melenchon", name: "Jean-Luc Mélenchon", party: "La France insoumise", family: "Gauche radicale", status: "Candidat déclaré", main: true },

  { slug: "xavier-bertrand", name: "Xavier Bertrand", party: "Divers droite", family: "Droite", status: "Candidature annoncée", main: false },
  { slug: "nicolas-dupont-aignan", name: "Nicolas Dupont-Aignan", party: "Debout la France", family: "Droite souverainiste", status: "Candidat déclaré", main: false },
  { slug: "florian-philippot", name: "Florian Philippot", party: "Les Patriotes", family: "Souverainiste", status: "Candidat déclaré", main: false },
  { slug: "francois-asselineau", name: "François Asselineau", party: "Union populaire républicaine", family: "Souverainiste", status: "Candidat déclaré", main: false },
  { slug: "olivier-becht", name: "Olivier Becht", party: "Divers centre", family: "Centre", status: "Candidat déclaré", main: false },
  { slug: "natacha-polony", name: "Natacha Polony", party: "Sans étiquette", family: "Divers", status: "Candidate déclarée", main: false },
  { slug: "teddy-riner", name: "Teddy Riner", party: "Sans étiquette", family: "Divers", status: "Candidat déclaré", main: false },
  { slug: "delphine-batho", name: "Delphine Batho", party: "Génération écologie", family: "Écologistes", status: "Candidate déclarée", main: false },
  { slug: "nathalie-arthaud", name: "Nathalie Arthaud", party: "Lutte ouvrière", family: "Extrême gauche", status: "Candidate déclarée", main: false },
  { slug: "anasse-kazib", name: "Anasse Kazib", party: "Révolution permanente", family: "Extrême gauche", status: "Candidat déclaré", main: false },
  { slug: "selma-labib", name: "Selma Labib", party: "NPA-Révolutionnaires", family: "Extrême gauche", status: "Candidate déclarée", main: false },
  { slug: "juan-branco", name: "Juan Branco", party: "Les Ruches", family: "Divers", status: "Candidat déclaré", main: false },
  { slug: "francis-lalanne", name: "Francis Lalanne", party: "Sans étiquette", family: "Divers", status: "Candidat déclaré", main: false },
  { slug: "sylvain-durif", name: "Sylvain Durif", party: "Sans étiquette", family: "Divers", status: "Candidat déclaré", main: false },
  { slug: "clara-egger", name: "Clara Egger", party: "Solution démocratique", family: "Divers", status: "Candidate déclarée", main: false },
  { slug: "mira-markovic", name: "Mira Markovic", party: "Parti animaliste", family: "Divers", status: "Candidate déclarée", main: false },
  { slug: "antoine-mikolajczak", name: "Antoine Mikolajczak", party: "Équinoxe", family: "Divers", status: "Candidat déclaré", main: false },
  { slug: "benoit-mathieu", name: "Benoît Mathieu", party: "Sans étiquette", family: "Divers", status: "Candidat déclaré", main: false },
  { slug: "manolo-mlekuz", name: "Manolo Mlekuz", party: "Trajectoire", family: "Divers", status: "Candidat déclaré", main: false },
  { slug: "jean-francois-legendre", name: "Jean-François Legendre", party: "À nous maintenant", family: "Divers", status: "Candidat déclaré", main: false },
  { slug: "sonni-baramoto", name: "Sonni Baramoto", party: "Nous le Peuple Nous la France", family: "Divers", status: "Candidat déclaré", main: false },
  { slug: "erwan-rohou", name: "Erwan Rohou", party: "Mouvement écologiste indépendant", family: "Divers", status: "Candidat déclaré", main: false },
];

/** Fiches complètes, chargées depuis lib/presidentielle/fiches. */
export const FICHES: Record<string, CandidateFiche> = allFiches;

export function ficheFor(slug: string): CandidateFiche | null {
  return FICHES[slug] ?? null;
}

export function rosterEntry(slug: string): RosterEntry | null {
  return ROSTER.find((r) => r.slug === slug) ?? null;
}

/** Thèmes couverts par au moins deux fiches : leur comparatif a de quoi comparer. */
export function comparableThemes() {
  return THEMES.filter((t) => Object.values(FICHES).filter((f) => f.themes[t.key]?.measures?.length).length >= 2);
}

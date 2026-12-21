/**
 * Fiches publiées. Pour en ajouter une : déposer <slug>.json ici (format :
 * « A. veille/presidentielle/FORMAT.md », plus "updatedAt"), puis l'importer ci-dessous.
 */
import type { CandidateFiche } from "@/lib/presidentielle/types";
import bernardCazeneuve from "./bernard-cazeneuve.json";
import fabienRoussel from "./fabien-roussel.json";
import dominiqueDeVillepin from "./dominique-de-villepin.json";
import edouardPhilippe from "./edouard-philippe.json";
import gabrielAttal from "./gabriel-attal.json";
import davidLisnard from "./david-lisnard.json";
import raphaelGlucksmann from "./raphael-glucksmann.json";
import brunoRetailleau from "./bruno-retailleau.json";
import ericZemmour from "./eric-zemmour.json";
import jeanLucMelenchon from "./jean-luc-melenchon.json";
import marineLePen from "./marine-le-pen.json";

const fiches: Record<string, CandidateFiche> = {
  "fabien-roussel": fabienRoussel as CandidateFiche,
  "dominique-de-villepin": dominiqueDeVillepin as CandidateFiche,
  "edouard-philippe": edouardPhilippe as CandidateFiche,
  "gabriel-attal": gabrielAttal as CandidateFiche,
  "david-lisnard": davidLisnard as CandidateFiche,
  "raphael-glucksmann": raphaelGlucksmann as CandidateFiche,
  "bruno-retailleau": brunoRetailleau as CandidateFiche,
  "eric-zemmour": ericZemmour as CandidateFiche,
  "jean-luc-melenchon": jeanLucMelenchon as CandidateFiche,
  "marine-le-pen": marineLePen as CandidateFiche,
};

export default fiches;

/**
 * Candidats qui ont renoncé (champ `withdrawn` rempli) : fiche toujours en ligne, hors de la
 * liste et des comparatifs. Un retrait déplace la fiche ici au lieu de la supprimer.
 */
export const withdrawnFiches: Record<string, CandidateFiche> = {
  "bernard-cazeneuve": bernardCazeneuve as CandidateFiche,
};

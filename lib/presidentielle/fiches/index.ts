/**
 * Fiches publiées. Pour en ajouter une : déposer <slug>.json ici (format :
 * « A. veille/presidentielle/FORMAT.md », plus "updatedAt"), puis l'importer ci-dessous.
 */
import type { CandidateFiche } from "@/lib/presidentielle/types";
import ericZemmour from "./eric-zemmour.json";

const fiches: Record<string, CandidateFiche> = {
  "eric-zemmour": ericZemmour as CandidateFiche,
};

export default fiches;

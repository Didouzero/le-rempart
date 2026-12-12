/**
 * Textes d'introduction des pages Sujets (/sujets/<slug>) : quelques lignes sur la personne
 * ou l'organisation, dans le HTML servi, pour que Google et les IA comprennent de qui parle
 * la page et la jugent digne de la recherche de son nom. Ils servent aussi de description.
 *
 * Règles : des faits publics et datés, aucun délit imputé sans décision de justice (une
 * enquête reste présentée comme telle), 50 à 100 mots. L'agent SEO peut en ajouter.
 */
export const SUJET_INTROS: Record<string, string> = {
  "jean-luc-melenchon":
    "Jean-Luc Mélenchon, fondateur de La France insoumise, est candidat à l'élection présidentielle de 2027, sa quatrième après 2012, 2017 et 2022, où il avait manqué le second tour avec 21,95 % des voix. Le Rempart suit sa campagne, ses alliances à gauche, ses sorties sur la police, les médias et la « créolisation », et les polémiques qui entourent son mouvement.",
  "la-france-insoumise":
    "La France insoumise (LFI), le mouvement fondé en 2016 par Jean-Luc Mélenchon, compte des dizaines de députés à l'Assemblée nationale et dirige depuis 2026 plusieurs villes de Seine-Saint-Denis, dont Saint-Denis et La Courneuve. Le Rempart suit ses députés, ses maires, son boycott de certains médias et la campagne présidentielle de son candidat.",
  "bally-bagayoko":
    "Bally Bagayoko, figure de La France insoumise, est maire de Saint-Denis (Seine-Saint-Denis) depuis 2026, après avoir été adjoint dans la même ville. Le Rempart suit sa gestion municipale, ses prises de position pendant les blocages de lycées, ses passages sur LCI et l'enquête du parquet national financier qui le vise, dans laquelle il dénonce une volonté de le salir.",
  "aly-diouara":
    "Aly Diouara, député La France insoumise de Seine-Saint-Denis depuis 2024, est aussi maire de La Courneuve depuis 2026. Le Rempart suit ses décisions municipales, comme le retrait de l'alcool des colis de Noël des retraités, et la polémique sur le logement social qu'il conserve malgré son indemnité de parlementaire.",
  "jordan-bardella":
    "Jordan Bardella préside le Rassemblement national depuis 2022 et siège au Parlement européen, où il avait conduit la liste arrivée en tête des élections européennes de 2024. Le Rempart suit ses déplacements, ses passages dans les médias, l'accueil que lui réserve la gauche militante et les attaques visant son parti.",
  "gabriel-attal":
    "Gabriel Attal, ancien Premier ministre d'Emmanuel Macron en 2024, dirige le parti Renaissance et s'est déclaré candidat à l'élection présidentielle de 2027. Le Rempart suit sa campagne, ses propositions et la concurrence qui l'oppose aux autres prétendants issus de l'ancienne majorité présidentielle.",
  "raphael-glucksmann":
    "Raphaël Glucksmann, député européen et cofondateur de Place publique, est candidat à l'élection présidentielle de 2027 pour la gauche sociale-démocrate. Le Rempart suit sa campagne, ses propositions et sa rivalité avec Jean-Luc Mélenchon pour la première place à gauche.",
  "sebastien-delogu":
    "Sébastien Delogu, député La France insoumise des Bouches-du-Rhône depuis 2022, élu dans les quartiers nord de Marseille, est l'un des insoumis les plus exposés de l'Assemblée nationale. Le Rempart suit ses interventions, ses provocations contre le Rassemblement national et les polémiques qui jalonnent son mandat.",
};

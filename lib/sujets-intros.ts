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
    "Jean-Luc Mélenchon, fondateur de La France insoumise, est candidat à l'élection présidentielle de 2027, sa quatrième après 2012, 2017 et 2022, où il avait manqué le second tour avec 21,95 % des voix. Depuis décembre 2026, Les Écologistes soutiennent sa candidature. Le Rempart suit sa campagne, ses alliances à gauche, ses sorties sur la police, les médias et la « créolisation », et les polémiques qui entourent son mouvement.",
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
  "emmanuel-macron":
    "Emmanuel Macron est président de la République depuis 2017, réélu en 2022 face à Marine Le Pen. La Constitution lui interdit un troisième mandat consécutif en 2027, mais il n'exclut pas un retour plus tard. Le Rempart suit ses déplacements, ses dépenses, ses décisions face aux violences et aux crises, et une impopularité record en fin de second quinquennat.",
  "rassemblement-national":
    "Le Rassemblement national, nom adopté en 2018 par l'ancien Front national, est présidé par Jordan Bardella et a pour candidate à l'élection présidentielle de 2027 Marine Le Pen. Le Rempart suit son congrès, ses propositions, la place qui lui est faite dans l'audiovisuel public et les attaques visant ses militants et ses élus.",
  "marine-le-pen":
    "Marine Le Pen, figure historique du Rassemblement national, est candidate déclarée à l'élection présidentielle de 2027, après avoir atteint le second tour en 2017 et en 2022 face à Emmanuel Macron. Le Rempart suit sa campagne, ses propositions, dont un référendum sur l'immigration, ses échanges avec ses adversaires et les réactions qu'elle suscite à gauche.",
  "marine-tondelier":
    "Marine Tondelier, secrétaire nationale des Écologistes depuis 2022, a renoncé à l'élection présidentielle de 2027 le 13 décembre 2026, après le vote de ses adhérents pour un accord de coalition avec La France insoumise. Son parti soutient désormais Jean-Luc Mélenchon. Le Rempart suit ses propositions, ses prises de position contre le RN et les tiraillements de la gauche.",
  "edouard-philippe":
    "Édouard Philippe, Premier ministre d'Emmanuel Macron de 2017 à 2020, maire du Havre et président d'Horizons, est candidat à l'élection présidentielle de 2027. Le Rempart suit sa campagne, ses réunions publiques, sa rivalité avec Gabriel Attal pour l'héritage de la majorité présidentielle et ses échanges avec Marine Le Pen.",
  "teddy-riner":
    "Teddy Riner, judoka quintuple champion olympique, s'est déclaré candidat sans étiquette à l'élection présidentielle de 2027 le 9 novembre 2026, sans avoir jamais exercé de mandat électif. Le Rempart suit sa campagne, ses soutiens et les défections qui ont suivi son entrée en campagne, ses scores dans les sondages et les polémiques autour de sa candidature.",
  "yael-braun-pivet":
    "Yaël Braun-Pivet, députée Renaissance des Yvelines, préside l'Assemblée nationale depuis 2022. Le Rempart suit sa gestion du Palais-Bourbon, ses dépenses et ses travaux, son refus de baisser l'indemnité des députés et ses ambitions dans la perspective de l'élection présidentielle de 2027.",
  "antoine-leaument":
    "Antoine Léaument, député La France insoumise de l'Essonne depuis 2022, ancien responsable de la communication numérique de Jean-Luc Mélenchon, est l'un des insoumis les plus présents sur les réseaux sociaux et les plateaux. Le Rempart suit ses déclarations, sur Mao, les médias ou ses fins de mois, et ses prises de position pendant les blocages de lycées.",
  "sebastien-lecornu":
    "Sébastien Lecornu, ancien ministre des Armées, est Premier ministre d'Emmanuel Macron depuis l'automne 2025. Le Rempart suit son action à Matignon, le budget 2027 et ses promesses sur les prélèvements, sa gestion des crises et les spéculations sur une candidature à l'élection présidentielle, qu'il dit ne pas envisager.",
  "rima-hassan":
    "Rima Hassan, juriste franco-palestinienne, est députée européenne La France insoumise depuis 2024. Le 30 novembre 2026, le tribunal correctionnel de Paris l'a condamnée à six mois de prison avec sursis pour apologie du terrorisme, sans la déclarer inéligible ; elle dénonce un acharnement politique. Le Rempart suit ses prises de position sur Israël et le terrorisme, et ses actions au Parlement européen.",
  "manon-aubry":
    "Manon Aubry, députée européenne La France insoumise depuis 2019, copréside le groupe de la Gauche au Parlement européen. Le Rempart suit ses déclarations contre les milliardaires et les grands patrons, ses réactions à l'actualité internationale et sa présence aux côtés des mobilisations de jeunes.",
  "sarah-knafo":
    "Sarah Knafo, députée européenne Reconquête depuis 2024 et proche d'Éric Zemmour, est l'une des figures les plus médiatisées de la droite nationale. Le Rempart suit ses passages dans les médias, dont son entretien houleux sur franceinfo en octobre 2026, ses démarches auprès de l'Arcom et de la justice, et le soutien que lui témoigne Vincent Bolloré.",
  "mathilde-panot":
    "Mathilde Panot, députée du Val-de-Marne, préside le groupe La France insoumise à l'Assemblée nationale. Le Rempart suit ses prises de position sur Israël, l'université ou le Rassemblement national, son interdiction d'entrée en Israël avec Jean-Luc Mélenchon en novembre 2026 et les débats internes à son mouvement.",
  "leon-xiv":
    "Léon XIV, né Robert Francis Prevost aux États-Unis, est pape depuis mai 2025. Il a effectué fin septembre 2026 une visite en France, avec une messe sur les Champs-Élysées et une étape à Metz. Le Rempart a suivi ce voyage, la présence comptée d'Emmanuel Macron, les absences à gauche et les débats sur la laïcité qu'il a ravivés.",
  "robert-menard":
    "Robert Ménard, maire de Béziers depuis 2014, est connu pour ses positions sur l'immigration et sa crèche de Noël à l'hôtel de ville. Condamné début décembre 2026 à 10 000 euros d'amende et un an d'inéligibilité pour avoir refusé de marier un Algérien visé par une OQTF, il a fait appel et reste maire. Le Rempart suit sa gestion et ses combats.",
  "segolene-royal":
    "Ségolène Royal, ancienne ministre et candidate socialiste à l'élection présidentielle de 2007, a été battue en octobre 2026 par Raphaël Glucksmann à la primaire de la gauche. Le Rempart suit ses déclarations sur le Rassemblement national, les violences urbaines et son rapprochement avec Jean-Luc Mélenchon, qu'elle n'exclut plus de soutenir en 2027.",
  "brigitte-macron":
    "Brigitte Macron est l'épouse d'Emmanuel Macron, président de la République depuis 2017. Le Rempart suit le coût de ses activités relevé par la Cour des comptes, son entourage à l'Élysée, ses déplacements officiels et les polémiques médiatiques qui la concernent.",
  "eric-ciotti":
    "Éric Ciotti, ancien président des Républicains, préside l'Union des droites pour la République (UDR), alliée du Rassemblement national, et dirige la ville de Nice depuis 2026. Le Rempart suit ses décisions municipales, comme le drapeau et la Marseillaise chaque semaine dans les écoles, sa rivalité avec Christian Estrosi et ses prises de position nationales.",
  "david-lisnard":
    "David Lisnard, maire de Cannes et président de Nouvelle Énergie, est candidat à l'élection présidentielle de 2027 pour la droite libérale. Le Rempart suit sa campagne, sa progression dans les intentions de vote, ses soutiens, ses audiences télévisées et la concurrence avec Bruno Retailleau et les Républicains.",
  "roland-lescure":
    "Roland Lescure est ministre de l'Économie dans le gouvernement de Sébastien Lecornu. Le Rempart suit ses explications sur la croissance en berne, sa réponse à la flambée des carburants, ses arbitrages fiscaux et la préparation du budget 2027, dernier avant l'élection présidentielle.",
};

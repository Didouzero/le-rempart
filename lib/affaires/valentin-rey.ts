import type { Affaire } from "./types";

export const VALENTIN_REY: Affaire = {
  slug: "valentin-rey",
  name: "Valentin Rey",
  title: "Affaire Valentin Rey : la chronologie et où en est l'enquête",
  description:
    "Valentin Rey, 22 ans, a été tué au couteau à Nîmes dans la nuit du 5 au 6 décembre 2026. Mises en examen, hommage interdit, menaces contre la procureure : les faits, date par date.",
  publishedOn: "2026-12-23",
  updatedOn: "2026-12-23",
  photoArticle: 612,
  articles: [
    { id: 583, label: "Le père de Valentin interpelle Raphaël Arnault" },
    { id: 607, label: "La préfète du Gard interdit l'hommage du 13 décembre" },
    { id: 610, label: "La version du principal suspect face à l'autopsie" },
    { id: 612, label: "Des centaines de personnes défilent malgré l'interdiction" },
    { id: 621, label: "La procureure de Nîmes menacée de mort" },
  ],
  essential: [
    "Valentin Rey, agent municipal de 22 ans, a été tué de deux coups de couteau dans la nuit du 5 au 6 décembre 2026, rue du Cirque-Romain, dans le centre de Nîmes (Gard). Un homme et une femme de 18 ans sont mis en examen, lui pour meurtre, elle pour complicité. Ils sont en détention provisoire et présumés innocents.",
  ],
  status: [
    "L'enquête sur la mort de Valentin Rey est entre les mains d'un juge d'instruction. Dans son communiqué du 12 décembre 2026, le parquet de Nîmes indique qu'aucun caractère raciste n'est établi « à ce stade » et place une moquerie à l'origine de l'altercation.",
    "Trois autres enquêtes se sont greffées sur ce dossier : la première sur la fuite des procès-verbaux d'audition, la deuxième sur les menaces de mort visant la procureure, la troisième sur le rassemblement interdit du 13 décembre.",
  ],
  timeline: [
    {
      date: "2026-12-06",
      text: "Vers 1 heure du matin, Valentin Rey est poignardé rue du Cirque-Romain. Il meurt au CHU Carémeau. Deux suspects de 18 ans, repérés par les caméras de la ville, sont interpellés.",
    },
    {
      date: "2026-12-07",
      text: "Les deux suspects sont mis en examen et écroués. Le même jour, Bruno Rey, père de la victime et boulanger à Nîmes, [s'adresse au député LFI Raphaël Arnault](/articles/583) dans une vidéo.",
    },
    {
      date: "2026-12-08",
      text: "Une minute de silence est observée devant l'hôtel de ville de Nîmes.",
    },
    {
      date: "2026-12-10",
      text: "Les déclarations des suspects en garde à vue sortent dans la presse. [Le récit du jeune homme se heurte aux deux plaies relevées](/articles/610) par l'autopsie.",
    },
    {
      date: "2026-12-11",
      text: "La famille organise une marche blanche à Langlade, le village de Valentin Rey. Le parquet ouvre une enquête sur la fuite des procès-verbaux. Au soir, la préfète du Gard [interdit le rassemblement annoncé pour le dimanche](/articles/607).",
    },
    {
      date: "2026-12-12",
      text: "Le tribunal administratif de Nîmes rejette le recours du groupe Tenesoun contre cette interdiction.",
    },
    {
      date: "2026-12-13",
      text: "[Environ 500 personnes selon ICI, près de 2 000 selon Occidentis](/articles/612) marchent malgré tout jusqu'à la rue du Cirque-Romain.",
    },
    {
      date: "2026-12-14",
      text: "Le procureur général de Nîmes révèle [les menaces de mort reçues par la procureure Cécile Gensac](/articles/621). Le pôle national de lutte contre la haine en ligne se saisit.",
    },
    {
      date: "2026-12-15",
      text: "Le parquet de Nîmes annonce [une enquête sur l'organisation et le déroulement du rassemblement interdit](https://stephanelarue.com/mort-de-valentin-le-parquet-de-nimes-enquete-sur-la-marche-dultradroite-interdite/).",
    },
  ],
  people: [
    { name: "Bruno Rey", role: "père de Valentin, boulanger à Nîmes. Il réclame une « justice forte »." },
    { name: "Cécile Gensac", role: "procureure de la République de Nîmes, qui a communiqué sur l'enquête." },
    { name: "Xavier Bonhomme", role: "procureur général près la cour d'appel de Nîmes. Il a apporté son soutien à la procureure." },
    { name: "Fabienne Decottignies", role: "préfète du Gard, signataire de l'interdiction du 13 décembre." },
    { name: "Vincent Bouget", role: "maire communiste de Nîmes. Il a soutenu l'interdiction et dénoncé une « récupération nauséabonde »." },
  ],
  next: [
    "Des [analyses toxicologiques](https://actu17.fr/enquetes/mort-de-valentin-a-nimes-le-parquet-ecarte-a-ce-stade-tout-caractere-raciste-et-devoile-le-passe-judiciaire-de-la-victime.html) étaient encore en cours à la mi-décembre. Elles comptent : la consommation de stupéfiants est retenue comme circonstance aggravante contre les deux mis en examen.",
    "Une fois l'instruction terminée, le juge décidera d'un non-lieu ou d'un renvoi devant une cour d'assises, compétente pour juger un meurtre.",
  ],
};

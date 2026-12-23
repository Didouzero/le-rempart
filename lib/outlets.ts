/** Nom du média à partir d'une adresse : « lefigaro.fr » → « Le Figaro ». */
export function outletFromUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    const map: Record<string, string> = {
      "europe1.fr": "Europe 1",
      "lefigaro.fr": "Le Figaro",
      "lemonde.fr": "Le Monde",
      "lepoint.fr": "Le Point",
      "valeursactuelles.com": "Valeurs Actuelles",
      "bfmtv.com": "BFMTV",
      "francetvinfo.fr": "franceinfo",
      "france3-regions.franceinfo.fr": "France 3",
      "liberation.fr": "Libération",
      "mediacites.fr": "Mediacités",
      "ladepeche.fr": "La Dépêche",
      "leparisien.fr": "Le Parisien",
      "marianne.net": "Marianne",
      "cnews.fr": "CNews",
      "jdd.fr": "JDD",
      "lci.fr": "LCI",
      "rtl.fr": "RTL",
      "jeanmarcmorandini.com": "Jean-Marc Morandini",
      "lamontagne.fr": "La Montagne",
      "lecanardenchaine.fr": "Le Canard enchaîné",
      "canardenchaine.fr": "Le Canard enchaîné",
      "lecanard.fr": "Le Canard enchaîné",
      "ouest-france.fr": "Ouest-France",
      "sudouest.fr": "Sud Ouest",
      "20minutes.fr": "20 Minutes",
      "huffingtonpost.fr": "HuffPost",
      "nouvelobs.com": "L'Obs",
      "lexpress.fr": "L'Express",
      "lesechos.fr": "Les Echos",
      "mediapart.fr": "Mediapart",
      "la-croix.com": "La Croix",
      "rfi.fr": "RFI",
      "ledauphine.com": "Le Dauphiné libéré",
      "laprovence.com": "La Provence",
      "i24news.tv": "i24NEWS",
      "lejdd.fr": "JDD",
      "publicsenat.fr": "Public Sénat",
      "tf1info.fr": "TF1 Info",
      "francebleu.fr": "France Bleu",
      "ici.fr": "ici",
      "actu.fr": "Actu",
      "leprogres.fr": "Le Progrès",
      "letelegramme.fr": "Le Télégramme",
      "nicematin.com": "Nice-Matin",
      "lavoixdunord.fr": "La Voix du Nord",
      "lalsace.fr": "L'Alsace",
      "dna.fr": "DNA",
      "midilibre.fr": "Midi Libre",
      "lindependant.fr": "L'Indépendant",
      "ledauphine.fr": "Le Dauphiné libéré",
      "boulevard-voltaire.fr": "Boulevard Voltaire",
      "frontieresmedia.fr": "Frontières",
      "causeur.fr": "Causeur",
      "lopinion.fr": "L'Opinion",
      "challenges.fr": "Challenges",
      "capital.fr": "Capital",
      "humanite.fr": "L'Humanité",
      "afp.com": "AFP",
      "reuters.com": "Reuters",
    };
    if (map[host]) return map[host];
    // sous-domaine type region.lamontagne.fr
    for (const [key, label] of Object.entries(map)) {
      if (host.endsWith(`.${key}`) || host === key) return label;
    }
    // Repli : « la-croix.com » → « La Croix ».
    const base = host.split(".").slice(-2, -1)[0] || host;
    return base
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  } catch {
    return null;
  }
}

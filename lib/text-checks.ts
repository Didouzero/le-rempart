/**
 * Contrôles et mise en forme des textes de Claude avant publication : flash, article, enquête.
 * Aucun appel à un modèle.
 */

import { outletFromUrl } from "@/lib/outlets";
import { fixFrenchPunctuation } from "@/lib/french-copy";
import { fixOcrNumero } from "@/lib/fact-check";
import {
  enforceLinks,
  outsideLinkTargets,
  stripSourcesSection,
  type LinkPolicy,
} from "@/lib/article-links";
import { italicizeCitations } from "@/lib/italicize-citations";

export const FLASH_PREFIX = "🗞️❗𝙁𝙇𝘼𝙎𝙃 𝙄𝙉𝙁𝙊 —";
const ARTICLE_MIN_WORDS = 300;
/** Au-delà, Google tronque le titre et le chapô (repris en meta description). */
export const TITLE_MAX_CHARS = 100;
export const EXCERPT_MAX_CHARS = 240;
const ARTICLE_MIN_HEADINGS = 2;
/** Formules usées : les relever coûte moins cher que de les relire dans chaque article. */
export const WORN_PHRASES = [
  "n'a pas mâché ses mots",
  "n'ont pas mâché leurs mots",
  "a tenu à souligner",
  "paradoxe révélateur",
  "le chiffre qui pèse",
  "dans ce contexte déjà",
  "ce n'est pas la première fois",
  "dans la foulée",
];
/**
 * Remarques sur ce que la rédaction n'a pas vu, lu ou trouvé : hors sujet pour le lecteur.
 * Testées hors citations, car une personne citée peut dire « nous n'avons pas pu ».
 */
const NEWSROOM_GAPS = [
  /\bnous n'avons (?:pas|ni|rien|aucun|aucune|jamais)\b/,
  /\bje n'ai (?:pas|rien|aucun|aucune)\b/,
  /\bnous (?:ignorons|ne savons pas|ne disposons|n'avons trouvé|n'en savons)\b/,
  /(?:à notre connaissance|à ma connaissance|sauf erreur)\b/,
  /\ble rempart n'a (?:pas|rien|aucun|aucune)\b/,
  /\bnotre rédaction n'a\b/,
  /\bn'a pas pu être (?:vue?|lue?|vérifiée?|consultée?|visionnée?|confirmée?)/,
  /\bimpossible de (?:dire|savoir|vérifier|confirmer|voir)\b/,
  /\bon ignore\b/,
  /\brien ne (?:permet|confirme|prouve|dit|indique)\b/,
  /\baucun élément n'(?:indique|établit|permet|confirme)\b/,
  /\baucun (?:de ses|de ces|des) éléments ne (?:permet|indique|établit|confirme)\b/,
  /\baucune? (?:réaction|réponse|commentaire|déclaration)\b.{0,50}à ce stade/,
  /\bpas (?:encore )?(?:réagi|répondu)\b.{0,30}à ce stade/,
];
/** Un média cité pour un simple constat : la consigne ne le réserve qu'à ses exclusivités. */
const MEDIA_REMARK =
  /\b(?:relève|relèvent|note|notent|souligne|soulignent|observe|observent|constate|constatent|remarque|remarquent|pointe|pointent|commente|commentent) (?:le figaro|le monde|libération|le parisien|l'express|le point|l'opinion|les échos|le jdd|le journal du dimanche|mediapart|marianne|valeurs actuelles|bfmtv|bfm tv|cnews|franceinfo|france info|ouest-france|boulevard voltaire|atlantico|frontières|l'afp|rmc|europe 1|tf1|lci)\b/;
/** La consigne dit 60 mots : la marge laisse passer une longue citation. */
const PARAGRAPH_MAX_WORDS = 80;

// --- Flash --------------------------------------------------------------------

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu;
const HASHTAG = /#[\p{L}\p{N}_]+/gu;
const URLISH =
  /https?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:fr|com|org|net|tv|info|io|eu|be|ch|co|news|media|me|ly)\b/i;

/**
 * Interdit de l'éditeur : aucun lien dans un flash Facebook ou X, ligne des sources comprise.
 * « jeanmarcmorandini.com » devient « Jean-Marc Morandini » au lieu d'un lien cliquable.
 */
export function outletName(raw: string): string {
  const name = raw.trim();
  if (!URLISH.test(name)) return name;
  const url = /^https?:\/\//i.test(name) ? name : `https://${name.replace(/^www\./i, "")}`;
  return outletFromUrl(url) || name.replace(URLISH, "").trim();
}

/** Contrôle final d'un flash prêt à partir : aucune URL ni nom de domaine. */
export function flashLinkIssues(flash: string): string[] {
  return URLISH.test(flash)
    ? ["le flash contient une URL ou un nom de domaine (interdit sur Facebook et X)"]
    : [];
}

/** Sépare le corps du flash de la ligne « SOURCES : … » finale. */
function splitFlash(raw: string): { body: string; outlets: string[] } {
  let text = raw.trim().replace(/^["«»]+|["«»]+$/g, "").trim();
  let outlets: string[] = [];
  const line = text.match(/\n\s*\(?\s*SOURCES?\s*:\s*([^\n]+?)\)?\s*$/i);
  if (line) {
    outlets = line[1]!
      .split(/,|\bet\b/)
      .map((s) => outletName(s.trim().replace(/\.$/, "")))
      .filter(Boolean)
      .slice(0, 2);
    text = text.slice(0, line.index).trim();
  }
  const head = text.match(
    /^[^\p{L}\p{N}]*(?:FLASH INFO|𝙁𝙇𝘼𝙎𝙃 𝙄𝙉𝙁𝙊|𝗙𝗟𝗔𝗦𝗛 𝗜𝗡𝗙𝗢|ꜰʟᴀꜱʜ ɪɴꜰᴏ)\s*[—–:-]?\s*/iu,
  );
  if (head) text = text.slice(head[0].length);
  return { body: text.trim(), outlets };
}

export function finishFlash(raw: string, providedUrl?: string): string {
  const { body, outlets } = splitFlash(raw);
  const clean = fixFrenchPunctuation(sanitize(fixOcrNumero(body)));
  const names = outlets.length
    ? outlets
    : [providedUrl && outletFromUrl(providedUrl)].filter(
        (x): x is string => Boolean(x),
      );
  const sourceLine = names.length
    ? `\n\n(Source${names.length > 1 ? "s" : ""} : ${names.join(", ")})`
    : "";
  return `${FLASH_PREFIX} ${clean}${sourceLine}`;
}

/** Retire hashtags, emojis, puces et tirets. */
function sanitize(text: string): string {
  return text
    .replace(HASHTAG, "")
    .replace(EMOJI, "")
    .replace(/^[ \t]*[-–—•][ \t]*/gm, "")
    .replace(/\s+[-–—]+\s+/g, ", ")
    .replace(/[–—]/g, ", ")
    .replace(/[ \t]+([,.])/g, "$1")
    .replace(/,\s*([,.:;!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function countWords(text: string): number {
  return text
    .split(/\s+/)
    .filter((w) => new RegExp("[\\p{L}\\p{N}]", "u").test(w)).length;
}

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = [
  "janvier", "février", "mars", "avril", "mai", "juin", "juillet",
  "août", "septembre", "octobre", "novembre", "décembre",
];
const WEEKDAY_DATE = new RegExp(
  `\\b(${WEEKDAYS.join("|")})\\s+(\\d{1,2})(?:er)?\\s+(${MONTHS.join("|")})(?:\\s+(\\d{4}))?`,
  "gi",
);

/** Jours de la semaine faux (« mercredi 29 octobre 2026 ») : l'année manquante vaut l'année en cours. */
export function wrongWeekdays(text: string, now = new Date()): string[] {
  const issues: string[] = [];
  for (const m of text.matchAll(WEEKDAY_DATE)) {
    const year = Number(m[4]) || now.getFullYear();
    const month = MONTHS.indexOf(m[3]!.toLowerCase());
    const real = WEEKDAYS[new Date(Date.UTC(year, month, Number(m[2]))).getUTCDay()]!;
    if (real !== m[1]!.toLowerCase()) {
      issues.push(`« ${m[0]} » est faux, cette date tombe un ${real}`);
    }
  }
  return [...new Set(issues)];
}

/** Phrases qui parlent des recherches de la rédaction au lieu du sujet. */
export function newsroomGaps(text: string): string[] {
  const issues: string[] = [];
  const speech = text.replace(/«[^»]*»/g, " ").replace(/\*\*?/g, "").replace(/’/g, "'");
  for (const sentence of speech.split(/(?<=[.!?])\s+|\n+/)) {
    const line = sentence.toLowerCase();
    if (NEWSROOM_GAPS.some((gap) => gap.test(line))) {
      issues.push(`retire cette remarque hors sujet, ce qui manque ne s'écrit pas : « ${sentence.trim()} »`);
    }
    if (MEDIA_REMARK.test(line)) {
      issues.push(`fais ce constat toi-même, sans citer le média : « ${sentence.trim()} »`);
    }
  }
  return [...new Set(issues)];
}

export function articleIssues(a: { title: string; excerpt: string; content: string }) {
  const issues = [
    ...wrongWeekdays(`${a.title}\n${a.excerpt}\n${a.content}`),
    ...newsroomGaps(`${a.title}\n${a.excerpt}\n${a.content}`),
  ];
  if (a.title.length < 15) issues.push("le titre manque ou est trop court");
  if (a.title.length > TITLE_MAX_CHARS) {
    issues.push(`le titre fait ${a.title.length} caractères, ${TITLE_MAX_CHARS} au plus`);
  }
  if (a.title === a.title.toUpperCase()) issues.push("le titre est tout en majuscules");
  if (a.excerpt.length < 20) issues.push("le chapô (excerpt) manque");
  if (a.excerpt.length > EXCERPT_MAX_CHARS) {
    issues.push(`le chapô fait ${a.excerpt.length} caractères, ${EXCERPT_MAX_CHARS} au plus`);
  }
  const words = countWords(a.content);
  if (words < ARTICLE_MIN_WORDS) {
    issues.push(`le corps fait ${words} mots, il en faut au moins ${ARTICLE_MIN_WORDS}`);
  }
  const longest = Math.max(
    0,
    ...a.content
      .split(/\n{2,}/)
      // Titres, tableaux, encadrés, graphiques et chiffres clés ne sont pas des paragraphes.
      .filter((p) => !/^(#|\||>\s*\[\s*!\s*(encadre|graphique|chiffre)\s*\])/i.test(p.trim()))
      .map(countWords),
  );
  if (longest > PARAGRAPH_MAX_WORDS) {
    issues.push(
      `un paragraphe fait ${longest} mots : coupe-le, la limite est de 60 mots`,
    );
  }
  const body = `${a.title}\n${a.excerpt}\n${a.content}`.toLowerCase().replace(/’/g, "'");
  for (const phrase of WORN_PHRASES) {
    if (body.includes(phrase)) issues.push(`la formule usée « ${phrase} » est interdite`);
  }
  const headings = a.content.match(/^##\s/gm)?.length ?? 0;
  if (headings < ARTICLE_MIN_HEADINGS) {
    issues.push(
      `le corps a ${headings} intertitre(s) « ## », il en faut au moins ${ARTICLE_MIN_HEADINGS}`,
    );
  }
  return issues;
}

export function finishArticle(
  a: { title: string; excerpt: string; content: string },
  policy: LinkPolicy,
) {
  const dashes = (s: string) =>
    fixOcrNumero(s).replace(/\s+[–—]\s+/g, ", ").replace(/[–—]/g, ", ").replace(EMOJI, "");
  const body = italicizeCitations(
    outsideLinkTargets(stripSourcesSection(enforceLinks(a.content, policy)), (text) =>
      text
        .split("\n")
        .map((line) => (line.trim() ? fixFrenchPunctuation(dashes(line)) : ""))
        .join("\n")
        .replace(/\n{3,}/g, "\n\n"),
    ),
  );
  return {
    title: fixFrenchPunctuation(dashes(a.title)).replace(/\.$/, "").slice(0, 220),
    excerpt: fixFrenchPunctuation(dashes(a.excerpt)),
    content: body,
  };
}

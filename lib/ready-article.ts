/**
 * Article déjà rédigé, envoyé au bot à la place du sujet : le bot le publie tel quel.
 *
 * TITRE : …
 * CHAPO : …
 * A LIRE AUSSI : 123, 456      (facultatif)
 * SUJETS : Emmanuel Grégoire (personne), OQTF (sujet)      (facultatif)
 * RELANCE : la question de l'encadré d'abonnement      (enquêtes seulement)
 * FLASH :
 * …
 * ARTICLE :
 * …
 */

import { citedUrls, linkedArticleIds } from "@/lib/article-links";
import {
  articleIssues,
  finishArticle,
  finishFlash,
  flashLinkIssues,
  newsroomGaps,
  wrongWeekdays,
} from "@/lib/text-checks";
import { parseTagLine, type ProposedTag } from "@/lib/tag-parse";
import { ARTICLE_LENGTH } from "@/lib/article-length";

export type ReadyArticle = {
  title: string;
  excerpt: string;
  flash: string;
  content: string;
  readAlsoIds: number[];
  /** Sujets donnés par le rédacteur (pages /sujets). */
  tags: ProposedTag[];
  /** Enquête : question posée au lecteur au moment de la coupure. */
  hook?: string;
};

export function looksLikeReadyArticle(text: string): boolean {
  return /^\s*TITRE\s*:/i.test(text);
}

/** Lève une erreur explicite : un texte incomplet ne doit jamais partir en sujet chez Claude. */
export function parseReadyArticle(text: string): ReadyArticle {
  const m = text.match(
    /^\s*TITRE\s*:\s*(.+?)\s*\n+\s*CHAP[OÔ]\s*:\s*([\s\S]+?)\s*\n+(?:\s*A LIRE AUSSI\s*:\s*(.*?)\s*\n+)?(?:\s*SUJETS\s*:\s*(.*?)\s*\n+)?(?:\s*RELANCE\s*:\s*(.*?)\s*\n+)?\s*FLASH\s*:\s*\n([\s\S]+?)\n+\s*ARTICLE\s*:\s*\n([\s\S]+)$/i,
  );
  if (!m) {
    throw new Error(
      "Texte prêt incomplet : il faut, dans l'ordre, TITRE :, CHAPO :, FLASH : et ARTICLE :.",
    );
  }
  return {
    title: m[1]!.trim(),
    excerpt: m[2]!.trim(),
    readAlsoIds: (m[3] || "").match(/\d+/g)?.map(Number).slice(0, 2) ?? [],
    tags: parseTagLine(m[4] || ""),
    hook: m[5]?.trim() || undefined,
    flash: m[6]!.trim(),
    content: m[7]!.trim(),
  };
}

/** Flash pour Facebook seul : « FLASH : » suivi du texte, sans article. */
export function finishReadyFlash(text: string) {
  const raw = text.match(/^\s*FLASH\s*:\s*\n([\s\S]+)$/i)?.[1]?.trim();
  if (!raw) {
    throw new Error("Flash incomplet : le fichier doit commencer par FLASH :.");
  }
  const flash = finishFlash(raw);
  return {
    flash,
    issues: [...wrongWeekdays(flash), ...newsroomGaps(flash), ...flashLinkIssues(flash)],
  };
}

/** Enquête : mêmes contrôles qu'un article, avec la longueur d'un dossier payant. */
export function finishReadyInvestigation(ready: ReadyArticle) {
  const done = finishReadyArticle(ready);
  const words = done.finished.content.split(/\s+/).filter(Boolean).length;
  const issues = [...done.issues];
  if (words < ARTICLE_LENGTH.investigationMinWords) {
    issues.push(
      `l'enquête fait ${words} mots, il en faut au moins ${ARTICLE_LENGTH.investigationMinWords}`,
    );
  }
  if (words > ARTICLE_LENGTH.investigationHardMaxWords) {
    issues.push(
      `l'enquête fait ${words} mots, ${ARTICLE_LENGTH.investigationHardMaxWords} au plus : resserre (viser ${ARTICLE_LENGTH.investigationTargetMin} à ${ARTICLE_LENGTH.investigationTargetMax})`,
    );
  }
  if (!ready.hook) issues.push("il manque la ligne « RELANCE : » (la question de l'encadré d'abonnement), après SUJETS");
  else if (ready.hook.length > 110) issues.push(`la RELANCE fait ${ready.hook.length} caractères, 110 au plus`);
  const sub = (done.finished.content.match(/^### /gm) || []).length;
  if (sub > 4) issues.push(`${sub} sous-intertitres ###, 4 au plus : garde 5 à 6 parties ## qui portent chacune une révélation`);
  return { ...done, issues };
}

/** Mise en forme finale et contrôles, communs à la publication et au canal Claude. */
export function finishReadyArticle(ready: ReadyArticle) {
  const finished = finishArticle(ready, {
    external: new Set(citedUrls(ready.content)),
    internal: new Set(linkedArticleIds(ready.content)),
  });
  const flash = finishFlash(ready.flash);
  return {
    finished,
    flash,
    issues: [
      ...articleIssues(finished),
      ...wrongWeekdays(flash),
      ...newsroomGaps(flash),
      ...flashLinkIssues(flash),
    ],
  };
}

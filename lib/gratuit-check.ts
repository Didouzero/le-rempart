/**
 * Contrôle de l'article gratuit tiré d'une enquête Rempart+ : un seul fait, un texte neuf et un
 * titre différent, pour que les deux pages ne se disputent pas la même recherche Google.
 * Fonctions sans effet de bord, appelées par scripts/check-free-article.ts sur le VPS.
 */
import { finishReadyArticle, type ReadyArticle } from "@/lib/ready-article";

export const FREE_MIN_WORDS = 350;
export const FREE_MAX_WORDS = 600;
/** Suite de mots identiques tolérée hors citations : un nom d'organisme et sa fonction, pas une phrase. */
export const MAX_SHARED_RUN = 14;
/** Part des groupes de 5 mots de l'article déjà présents dans l'enquête. */
export const MAX_SHARED_RATIO = 0.12;
/** Part des mots importants du titre déjà présents dans celui de l'enquête. */
export const MAX_TITLE_OVERLAP = 0.7;

const SHINGLE = 5;

/** Mots en minuscules, sans accents, liens, balises ni ponctuation. */
export function plainWords(markdown: string): string[] {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Les citations se reprennent mot pour mot : elles coupent le texte au lieu de compter. */
function unquotedPieces(markdown: string): string[][] {
  return markdown
    .split(/«[^»]*»|\n{2,}/)
    .map(plainWords)
    .filter((w) => w.length > 0);
}

export function sharedText(article: string, dossier: string): { ratio: number; longest: string[] } {
  const source = plainWords(dossier);
  const known = new Set<string>();
  for (let i = 0; i + SHINGLE <= source.length; i++) known.add(source.slice(i, i + SHINGLE).join(" "));
  let total = 0;
  let shared = 0;
  let longest: string[] = [];
  for (const words of unquotedPieces(article)) {
    let start = -1;
    for (let i = 0; i + SHINGLE <= words.length; i++) {
      total += 1;
      if (known.has(words.slice(i, i + SHINGLE).join(" "))) {
        shared += 1;
        if (start < 0) start = i;
        const run = words.slice(start, i + SHINGLE);
        if (run.length > longest.length) longest = run;
      } else {
        start = -1;
      }
    }
  }
  return { ratio: total ? shared / total : 0, longest };
}

export function titleOverlap(a: string, b: string): number {
  const strong = (t: string) => new Set(plainWords(t).filter((w) => w.length > 3 || /^\d+$/.test(w)));
  const mine = strong(a);
  const theirs = strong(b);
  if (!mine.size) return 0;
  return [...mine].filter((w) => theirs.has(w)).length / mine.size;
}

/** Encadré ajouté par le site à la fin de l'article : le rédacteur ne l'écrit pas. */
export function dossierBox(dossier: { publicId: number; title: string }): string {
  const title = dossier.title.replace(/[[\]]/g, "");
  return [
    "> [!encadre] L'enquête complète",
    `> Ce fait est tiré d'une enquête du Rempart, réservée aux abonnés Rempart+ : [${title}](https://www.le-rempart.org/dossiers/${dossier.publicId}).`,
  ].join("\n");
}

export function withDossierBox(ready: ReadyArticle, dossier: { publicId: number; title: string }): ReadyArticle {
  return { ...ready, content: `${ready.content.trim()}\n\n${dossierBox(dossier)}` };
}

export function freeArticleIssues(
  ready: ReadyArticle,
  dossier: { publicId: number; title: string; content: string },
): string[] {
  const issues = [...finishReadyArticle(withDossierBox(ready, dossier)).issues];
  const words = ready.content.split(/\s+/).filter(Boolean).length;
  if (words < FREE_MIN_WORDS || words > FREE_MAX_WORDS) {
    issues.push(`le texte fait ${words} mots, il en faut entre ${FREE_MIN_WORDS} et ${FREE_MAX_WORDS}`);
  }
  if (/\/dossiers\/|\[\s*!\s*encadre/i.test(ready.content)) {
    issues.push("retire l'encadré et les liens vers l'enquête : le site les ajoute lui-même");
  }
  const { ratio, longest } = sharedText(`${ready.excerpt}\n\n${ready.content}`, dossier.content);
  if (longest.length > MAX_SHARED_RUN) {
    issues.push(`une phrase est reprise de l'enquête, réécris-la : « ${longest.join(" ")} »`);
  }
  if (ratio > MAX_SHARED_RATIO) {
    issues.push(`${Math.round(ratio * 100)} % du texte reprend l'enquête, ${Math.round(MAX_SHARED_RATIO * 100)} % au plus`);
  }
  const overlap = titleOverlap(ready.title, dossier.title);
  if (overlap > MAX_TITLE_OVERLAP) {
    issues.push("le titre ressemble trop à celui de l'enquête : prends un autre fait et une autre recherche");
  }
  return issues;
}

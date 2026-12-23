/**
 * Fin d'un article gratuit : un encadré en texte qui nomme l'enquête d'origine. Il est enregistré
 * avec l'article, et la page l'affiche sous la forme de l'encadré d'enquête habituel (DossierPromo).
 */
const TITLE = "L'enquête complète";

/** Encadré ajouté par le site à la fin de l'article : le rédacteur ne l'écrit pas. */
export function dossierBox(dossier: { publicId: number; title: string }): string {
  const title = dossier.title.replace(/[[\]]/g, "");
  return [
    `> [!encadre] ${TITLE}`,
    `> Ce fait est tiré d'une enquête du Rempart, réservée aux abonnés Rempart+ : [${title}](https://www.le-rempart.org/dossiers/${dossier.publicId}).`,
  ].join("\n");
}

const BOX = /\n+>\s*\[\s*!\s*encadre\s*\]\s*L['’]enquête complète[ \t]*\n>[^\n]*\/dossiers\/(\d+)\)\.?\s*$/i;

/** Sépare le texte de l'encadré final ; null si l'article n'est pas tiré d'une enquête. */
export function splitDossierBox(content: string): { body: string; dossierId: number } | null {
  const m = BOX.exec(content);
  return m ? { body: content.slice(0, m.index), dossierId: Number(m[1]) } : null;
}

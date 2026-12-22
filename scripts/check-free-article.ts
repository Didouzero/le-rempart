/**
 * Contrôle, sur l'entrée standard, l'article gratuit tiré d'une enquête : règles habituelles
 * des articles, longueur, et ressemblance avec l'enquête publiée.
 *   tsx scripts/check-free-article.ts <numéro de l'enquête> < fichier.txt
 */
import { freeArticleIssues } from "@/lib/gratuit-check";
import { prisma } from "@/lib/prisma";
import { parseReadyArticle } from "@/lib/ready-article";

async function main() {
  let text = "";
  for await (const part of process.stdin) text += part;
  const dossier = await prisma.specialDossier.findFirst({
    where: { publicId: Number(process.argv[2]), publishedAt: { not: null } },
    select: { publicId: true, title: true, content: true },
  });
  if (!dossier) throw new Error("Enquête introuvable ou non publiée.");
  const issues = freeArticleIssues(parseReadyArticle(text), dossier);
  if (issues.length) throw new Error(`Texte à corriger : ${issues.join(" ; ")}`);
  console.log("ok");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.log(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });

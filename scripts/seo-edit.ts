/**
 * Réécriture de titres et de chapôs par l'agent SEO (méthode analyser-seo, sur le VPS).
 * Chaque application est sauvegardée et inscrite au journal, pour mesurer l'effet et annuler.
 *
 *   npx tsx scripts/seo-edit.ts <changements.json>            # aperçu et contrôles
 *   npx tsx scripts/seo-edit.ts <changements.json> --apply    # sauvegarde, écrit en base, IndexNow
 *   npx tsx scripts/seo-edit.ts --revert <sauvegarde.json>    # remet titres et chapôs d'avant
 *
 * changements.json : [{ "publicId": 332, "title": "…", "excerpt": "…" (facultatif), "raison": "…" }]
 * Après l'écriture, les pages sont rafraîchies aussitôt (scripts/revalidate-site.ts), puis IndexNow.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { revalidateSite } from "./revalidate-site";

for (const line of readFileSync(".env", "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
  if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2];
}

const SEO_DIR = "../A. veille/seo";
const MAX_PER_RUN = 5;
const INDEXNOW_KEY = "2752bb9e41ddf746190358170bfcc7f0";
const BASE = "https://www.le-rempart.org";

type Change = { publicId: number; title?: string; excerpt?: string; raison: string };

function check(changes: Change[]): string[] {
  const issues: string[] = [];
  if (!Array.isArray(changes) || changes.length === 0) return ["aucun changement"];
  if (changes.length > MAX_PER_RUN) issues.push(`${changes.length} changements : ${MAX_PER_RUN} au plus par tournée`);
  for (const c of changes) {
    const tag = `#${c.publicId}`;
    if (!Number.isInteger(c.publicId)) issues.push(`${tag} : publicId invalide`);
    if (!c.title && !c.excerpt) issues.push(`${tag} : ni titre ni chapô`);
    if (!c.raison?.trim()) issues.push(`${tag} : raison manquante`);
    if (c.title !== undefined) {
      const t = c.title.trim();
      if (t.length < 30 || t.length > 100) issues.push(`${tag} : titre de ${t.length} caractères (30 à 100)`);
      if (/https?:|www\./i.test(t)) issues.push(`${tag} : lien dans le titre`);
      if (t === t.toUpperCase()) issues.push(`${tag} : titre tout en majuscules`);
    }
    if (c.excerpt !== undefined) {
      const e = c.excerpt.trim();
      if (e.length < 80 || e.length > 240) issues.push(`${tag} : chapô de ${e.length} caractères (80 à 240)`);
      if (!/[.!?»…]$/.test(e)) issues.push(`${tag} : chapô sans phrase finie`);
    }
  }
  return issues;
}

async function indexNow(ids: number[]) {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: "www.le-rempart.org",
      key: INDEXNOW_KEY,
      keyLocation: `${BASE}/${INDEXNOW_KEY}.txt`,
      urlList: ids.map((id) => `${BASE}/articles/${id}`),
    }),
  }).catch(() => null);
  return res?.status ?? "échec";
}

async function main() {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  const args = process.argv.slice(2);
  try {
    if (args[0] === "--revert") {
      const backup = JSON.parse(readFileSync(args[1]!, "utf8")) as Array<{ publicId: number; title: string; excerpt: string }>;
      for (const b of backup) {
        await prisma.article.update({ where: { publicId: b.publicId }, data: { title: b.title, excerpt: b.excerpt } });
        console.log(`#${b.publicId} remis : ${b.title}`);
      }
      appendFileSync(`${SEO_DIR}/journal.jsonl`, JSON.stringify({ at: new Date().toISOString(), revert: args[1], ids: backup.map((b) => b.publicId) }) + "\n");
      console.log(await revalidateSite(backup.map((b) => b.publicId)));
      console.log(`IndexNow : ${await indexNow(backup.map((b) => b.publicId))}`);
      return;
    }

    const changes = JSON.parse(readFileSync(args[0]!, "utf8")) as Change[];
    const issues = check(changes);
    const current = await prisma.article.findMany({
      where: { publicId: { in: changes.map((c) => c.publicId) } },
      select: { publicId: true, title: true, excerpt: true, status: true },
    });
    for (const c of changes) {
      const before = current.find((a) => a.publicId === c.publicId);
      if (!before) issues.push(`#${c.publicId} : article introuvable`);
      else if (before.status !== "published") issues.push(`#${c.publicId} : article non publié`);
      if (!before) continue;
      console.log(`#${c.publicId} — ${c.raison}`);
      if (c.title) console.log(`  titre avant : ${before.title}\n  titre après : ${c.title.trim()} (${c.title.trim().length} car.)`);
      if (c.excerpt) console.log(`  chapô avant : ${before.excerpt}\n  chapô après : ${c.excerpt.trim()} (${c.excerpt.trim().length} car.)`);
    }
    if (issues.length) {
      console.log(`\nREFUSÉ :\n- ${issues.join("\n- ")}`);
      process.exitCode = 1;
      return;
    }
    if (!args.includes("--apply")) {
      console.log("\nAperçu conforme. Relance avec --apply pour écrire.");
      return;
    }

    mkdirSync(`${SEO_DIR}/sauvegardes`, { recursive: true });
    const at = new Date().toISOString();
    const backup = `${SEO_DIR}/sauvegardes/${at.replace(/[:.]/g, "-")}.json`;
    writeFileSync(backup, JSON.stringify(current.map(({ publicId, title, excerpt }) => ({ publicId, title, excerpt })), null, 2));
    for (const c of changes) {
      await prisma.article.update({
        where: { publicId: c.publicId },
        data: { ...(c.title ? { title: c.title.trim() } : {}), ...(c.excerpt ? { excerpt: c.excerpt.trim() } : {}) },
      });
      const before = current.find((a) => a.publicId === c.publicId)!;
      appendFileSync(
        `${SEO_DIR}/journal.jsonl`,
        JSON.stringify({ at, publicId: c.publicId, raison: c.raison, avant: { title: before.title, excerpt: before.excerpt }, apres: { title: c.title, excerpt: c.excerpt }, sauvegarde: backup }) + "\n",
      );
    }
    console.log(`\n${changes.length} article(s) mis à jour. Sauvegarde : ${backup}`);
    console.log(await revalidateSite(changes.map((c) => c.publicId)));
    console.log(`IndexNow : ${await indexNow(changes.map((c) => c.publicId))}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

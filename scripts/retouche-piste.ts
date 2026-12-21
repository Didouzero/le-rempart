/**
 * Retouche d'un article de piste en attente (statut « creative » ou « photo »), sans casser le bot.
 *
 *   npx tsx scripts/retouche-piste.ts <id> <fichier.txt>          # contrôle puis enregistre
 *   npx tsx scripts/retouche-piste.ts <id> <fichier.txt> --dry    # contrôle seulement
 *
 * Le fichier suit le format TITRE / CHAPO / SUJETS / FLASH / ARTICLE. Le texte passe d'abord par
 * le même contrôle que la publication (finishReadyArticle) : au moindre défaut, rien n'est écrit.
 * La piste est réécrite en JSON compact (le bot la retrouve par `"status":"…"` et
 * `"askMessageId":…,`), en gardant statut, créative et message Telegram ; le titre du message
 * « Article prêt » est mis à jour. À lancer depuis le dossier le-rempart.
 */
import { readFileSync } from "fs";
import { resolve } from "path";

for (const line of readFileSync(".env", "utf8").split("\n")) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
  if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2];
}

async function main() {
  const args = process.argv.slice(2);
  const dry = args.includes("--dry");
  const [id, file] = args.filter((a) => a !== "--dry");
  if (!id || !/^[A-Za-z0-9_-]{4,40}$/.test(id) || !file) {
    throw new Error("Usage : npx tsx scripts/retouche-piste.ts <id> <fichier.txt> [--dry]");
  }

  const { finishReadyArticle, parseReadyArticle } = await import("../lib/ready-article");
  const text = readFileSync(resolve(file), "utf8").trim();
  const ready = parseReadyArticle(text);
  const { issues } = finishReadyArticle(ready);
  if (issues.length) {
    throw new Error(`Texte refusé, rien n'est enregistré :\n- ${issues.join("\n- ")}`);
  }
  console.log(`Contrôle OK : ${ready.title}`);
  if (dry) return;

  const { prisma } = await import("../lib/prisma");
  const { pisteReadyKeyboard, pisteReadyText, pisteStep } = await import("../lib/pistes");
  const { getAdminTelegramChatId, telegramEditMessageText } = await import("../lib/telegram");
  try {
    const key = `piste:${id}`;
    const row = await prisma.appSetting.findUnique({ where: { key } });
    if (!row) throw new Error(`Piste ${id} introuvable.`);
    const piste = JSON.parse(row.value);
    if (piste.status !== "creative" && piste.status !== "photo") {
      throw new Error(`Piste ${id} en statut « ${piste.status} » : seul un article qui attend sa créative ou sa photo se retouche ici.`);
    }
    const next = { ...piste, text, readyTitle: ready.title };
    const { count } = await prisma.appSetting.updateMany({
      where: { key, value: row.value },
      data: { value: JSON.stringify(next) },
    });
    if (count !== 1) throw new Error("La piste a changé entre-temps (photo reçue ?) : rien n'est enregistré, relance.");
    console.log(`Piste ${id} enregistrée (statut ${piste.status}, créative ${piste.creativeFileId ? "gardée" : "absente"}).`);

    const chatId = getAdminTelegramChatId();
    if (chatId && piste.askMessageId) {
      await telegramEditMessageText(chatId, piste.askMessageId, pisteReadyText(ready.title, piste.category, pisteStep(next)), {
        reply_markup: pisteReadyKeyboard(id, piste.category),
      }).then(
        () => console.log("Message « Article prêt » mis à jour."),
        (err: unknown) => console.log(`Message Telegram non modifié : ${err instanceof Error ? err.message : err}`),
      );
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

/**
 * Pistes de la veille continue (tools/pistes sur le VPS) : sujets pensés pour Google,
 * publiés sur le site seul. Le VPS dépose chaque piste dans AppSetting (`piste:<id>`)
 * et l'envoie à l'éditeur avec deux boutons. « Rédige » confie la piste à la session
 * Claude du VPS ; rien ne part tant que l'éditeur n'a pas appuyé.
 */
import { prisma } from "@/lib/prisma";
import { isMacOnline, sendToClaude } from "@/lib/claude-job";
import { isArticleCategory } from "@/lib/categories";
import { publishReadyArticlePipeline, telegramNotifier } from "@/lib/publish-pipeline";
import { finishReadyArticle, parseReadyArticle } from "@/lib/ready-article";
import {
  telegramAnswerCallbackQuery,
  telegramDeleteMessage,
  telegramDownloadFile,
  telegramRemoveButtons,
  telegramSendMessage,
} from "@/lib/telegram";

export type Piste = {
  id: string;
  title: string;
  subject: string;
  query?: string;
  why?: string;
  competition?: string;
  sourceUrl?: string;
  sourceName?: string;
  category?: string;
  createdAt: string;
  status: "pending" | "writing" | "rejected" | "photo" | "publishing" | "published";
  decidedAt?: string;
  /** Rempli par tools/pistes/ready.mjs quand l'article est prêt et attend la photo de l'éditeur. */
  text?: string;
  readyTitle?: string;
  askMessageId?: number;
  readyAt?: string;
  url?: string;
};

const key = (id: string) => `piste:${id}`;

async function loadPiste(id: string): Promise<{ piste: Piste; raw: string } | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: key(id) } });
  if (!row) return null;
  try {
    return { piste: JSON.parse(row.value) as Piste, raw: row.value };
  } catch {
    return null;
  }
}

/** Ne change le statut que si personne ne l'a changé entre-temps (double appui). */
async function setStatus(id: string, raw: string, piste: Piste, status: Piste["status"]): Promise<boolean> {
  const next = JSON.stringify({ ...piste, status, decidedAt: new Date().toISOString() });
  const { count } = await prisma.appSetting.updateMany({
    where: { key: key(id), value: raw },
    data: { value: next },
  });
  return count === 1;
}

export function pisteMessage(p: Piste): string {
  return [
    `[REMPART piste-redige ${p.id}]`,
    "Piste de la veille choisie par l'éditeur : article pour le site seul, sans Facebook.",
    `Titre provisoire : ${p.title}`,
    p.query ? `Recherche Google visée : ${p.query}` : "",
    p.category ? `Rubrique suggérée : ${p.category}` : "",
    p.sourceUrl ? `Source repérée : ${p.sourceName ? `${p.sourceName}, ` : ""}${p.sourceUrl}` : "",
    "Sujet :",
    p.subject,
    "",
    "Applique la section « Piste de la veille » de la méthode rediger-article.",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

/** Boutons `piste:go:<id>` et `piste:no:<id>`. Renvoie false si ce n'est pas une piste. */
export async function handlePisteCallback(
  data: string,
  chatId: number,
  callbackId: string,
  messageId?: number,
): Promise<boolean> {
  const m = data.match(/^piste:(go|no):([A-Za-z0-9_-]{4,40})$/);
  if (!m) return false;
  const [, action, id] = m;
  const loaded = await loadPiste(id);
  if (!loaded) {
    await telegramAnswerCallbackQuery(callbackId, "Piste introuvable ou expirée");
    return true;
  }
  const { piste, raw } = loaded;
  if (piste.status !== "pending") {
    await telegramAnswerCallbackQuery(
      callbackId,
      piste.status === "writing" ? "Déjà confiée à Claude" : "Piste déjà écartée",
    );
    return true;
  }

  if (action === "no") {
    await setStatus(id, raw, piste, "rejected");
    await telegramAnswerCallbackQuery(callbackId, "Piste écartée");
    // La piste écartée disparaît de la conversation (ou perd au moins ses boutons).
    if (messageId && !(await telegramDeleteMessage(chatId, messageId))) {
      await telegramRemoveButtons(chatId, messageId);
    }
    return true;
  }

  if (!(await isMacOnline(chatId))) {
    await telegramAnswerCallbackQuery(callbackId, "La session Claude du VPS ne répond pas");
    await telegramSendMessage(
      chatId,
      "La session Claude du VPS ne répond pas : la piste reste en attente. Réappuie sur « Rédige » quand elle est relancée.",
    );
    return true;
  }
  if (!(await setStatus(id, raw, piste, "writing"))) {
    await telegramAnswerCallbackQuery(callbackId, "Déjà confiée à Claude");
    return true;
  }
  await sendToClaude(pisteMessage(piste));
  await telegramAnswerCallbackQuery(callbackId, "Claude rédige");
  if (messageId) await telegramRemoveButtons(chatId, messageId);
  await telegramSendMessage(
    chatId,
    `✍️ Claude rédige « ${piste.title} ». Quand il est prêt, je te demande ta photo et sa légende.`,
  );
  return true;
}

/**
 * Photo de l'éditeur en réponse au message « 📝 Article prêt » (tools/pistes/ready.mjs) :
 * publie l'article de la piste sur le site seul avec cette photo et sa légende, telles quelles.
 * Renvoie false si le message ne répond pas à une piste en attente de photo.
 */
export async function handlePistePhoto(input: {
  chatId: number;
  replyToId?: number;
  fileId: string | null;
  caption: string;
}): Promise<boolean> {
  const { chatId, replyToId, fileId, caption } = input;
  if (!replyToId) return false;
  const row = await prisma.appSetting.findFirst({
    where: { key: { startsWith: "piste:" }, value: { contains: `"askMessageId":${replyToId},` } },
  });
  if (!row) return false;
  let piste: Piste;
  try {
    piste = JSON.parse(row.value) as Piste;
  } catch {
    return false;
  }
  if (piste.askMessageId !== replyToId) return false;
  if (piste.status === "published") {
    await telegramSendMessage(chatId, `Cet article est déjà publié : ${piste.url ?? ""}`.trim());
    return true;
  }
  if (piste.status === "publishing") {
    await telegramSendMessage(chatId, "Publication déjà en cours.");
    return true;
  }
  if (piste.status !== "photo" || !piste.text) return false;
  if (!fileId) {
    await telegramSendMessage(chatId, "J’attends la photo, avec sa légende dans la description de la photo.");
    return true;
  }
  if (!caption) {
    await telegramSendMessage(
      chatId,
      "Il manque la légende : renvoie la photo en réponse au message « Article prêt », avec la description et le crédit dans la description de la photo.",
    );
    return true;
  }

  const ready = parseReadyArticle(piste.text);
  const { issues } = finishReadyArticle(ready);
  if (issues.length) {
    await telegramSendMessage(chatId, `❌ Texte à corriger avant publication : ${issues.join(" ; ")}`);
    return true;
  }
  if (!(await setStatus(piste.id, row.value, piste, "publishing"))) {
    await telegramSendMessage(chatId, "Publication déjà en cours.");
    return true;
  }
  const publishingRaw = (await prisma.appSetting.findUnique({ where: { key: key(piste.id) } }))?.value;

  try {
    const image = await telegramDownloadFile(fileId);
    const result = await publishReadyArticlePipeline({
      ready,
      headline: ready.title,
      // Image Facebook vide : la chaîne publie sur le site seulement.
      image: { buffer: Buffer.alloc(0), mime: "image/jpeg" },
      coverImage: image,
      coverCaption: caption,
      category: piste.category && isArticleCategory(piste.category) ? piste.category : undefined,
      notify: telegramNotifier(chatId),
    });
    await prisma.appSetting.update({
      where: { key: key(piste.id) },
      data: { value: JSON.stringify({ ...piste, status: "published", url: result.article.url }) },
    });
    await telegramSendMessage(chatId, `✅ Publié sur le site : ${result.article.title}\n${result.article.url}`);
  } catch (err) {
    if (publishingRaw) {
      await prisma.appSetting.updateMany({
        where: { key: key(piste.id), value: publishingRaw },
        data: { value: JSON.stringify({ ...piste, status: "photo" }) },
      });
    }
    await telegramSendMessage(
      chatId,
      `❌ Publication impossible : ${err instanceof Error ? err.message : String(err)}\nRenvoie la photo en réponse au message « Article prêt » pour réessayer.`,
    );
  }
  return true;
}

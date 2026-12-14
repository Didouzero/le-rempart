/**
 * Pistes de la veille continue (tools/pistes sur le VPS) : sujets pensés pour Google,
 * publiés sur le site seul. Le VPS dépose chaque piste dans AppSetting (`piste:<id>`)
 * et l'envoie à l'éditeur avec deux boutons. « Rédige » confie la piste à la session
 * Claude du VPS ; rien ne part tant que l'éditeur n'a pas appuyé.
 */
import { prisma } from "@/lib/prisma";
import { isMacOnline, sendToClaude } from "@/lib/claude-job";
import { ARTICLE_CATEGORIES, CATEGORY_META, isArticleCategory } from "@/lib/categories";
import { publishReadyArticlePipeline, telegramNotifier } from "@/lib/publish-pipeline";
import { finishReadyArticle, parseReadyArticle } from "@/lib/ready-article";
import {
  telegramAnswerCallbackQuery,
  telegramDeleteMessage,
  telegramDownloadFile,
  telegramEditMessageText,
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

/**
 * Message « 📝 Article prêt » : rubrique retenue, boutons pour la changer, demande de photo.
 * tools/pistes/ready.mjs envoie le même texte et les mêmes boutons : changer les deux ensemble.
 */
export function pisteReadyText(title: string, category?: string): string {
  const rubrique =
    category && isArticleCategory(category)
      ? `Rubrique : ${CATEGORY_META[category].short}. Touche un bouton pour la changer.`
      : "Rubrique : choisie par le site à la publication. Touche un bouton pour la fixer.";
  return [
    `📝 Article prêt : ${title}`,
    "",
    rubrique,
    "",
    "Glisse ta photo ici, avec sa légende (description et crédit) écrite dans la description de la photo. Je publie aussitôt sur le site seul.",
  ].join("\n");
}

/** Boutons `piste:rub:<id>:<rubrique>`, la rubrique retenue cochée. */
export function pisteReadyKeyboard(id: string, category?: string) {
  const button = (c: (typeof ARTICLE_CATEGORIES)[number]) => ({
    text: `${c === category ? "✓ " : ""}${CATEGORY_META[c].short}`,
    callback_data: `piste:rub:${id}:${c}`,
  });
  return {
    inline_keyboard: [ARTICLE_CATEGORIES.slice(0, 3).map(button), ARTICLE_CATEGORIES.slice(3).map(button)],
  };
}

/** Bouton de rubrique sous « 📝 Article prêt » : change la rubrique tant que la photo n'est pas arrivée. */
async function handlePisteRubrique(
  id: string,
  category: string,
  chatId: number,
  callbackId: string,
  messageId?: number,
): Promise<void> {
  if (!isArticleCategory(category)) {
    await telegramAnswerCallbackQuery(callbackId, "Rubrique inconnue");
    return;
  }
  const loaded = await loadPiste(id);
  if (!loaded) {
    await telegramAnswerCallbackQuery(callbackId, "Piste introuvable");
    return;
  }
  const { piste, raw } = loaded;
  if (piste.status === "published" || piste.status === "publishing") {
    await telegramAnswerCallbackQuery(
      callbackId,
      piste.status === "published" ? "Article déjà publié" : "Publication en cours",
    );
    if (messageId && piste.status === "published") await telegramRemoveButtons(chatId, messageId);
    return;
  }
  if (piste.status !== "photo" || !piste.text) {
    await telegramAnswerCallbackQuery(callbackId, "Cet article n'attend plus sa photo");
    return;
  }
  const label = CATEGORY_META[category].short;
  if (piste.category === category) {
    await telegramAnswerCallbackQuery(callbackId, `Déjà en ${label}`);
    return;
  }
  const { count } = await prisma.appSetting.updateMany({
    where: { key: key(id), value: raw },
    data: { value: JSON.stringify({ ...piste, category }) },
  });
  if (count !== 1) {
    await telegramAnswerCallbackQuery(callbackId, "Réessaie dans un instant");
    return;
  }
  await telegramAnswerCallbackQuery(callbackId, `Rubrique : ${label}`);
  const target = messageId ?? piste.askMessageId;
  if (target) {
    await telegramEditMessageText(chatId, target, pisteReadyText(piste.readyTitle || piste.title, category), {
      reply_markup: pisteReadyKeyboard(id, category),
    });
  }
}

/** Boutons `piste:go:<id>` et `piste:no:<id>`. Renvoie false si ce n'est pas une piste. */
export async function handlePisteCallback(
  data: string,
  chatId: number,
  callbackId: string,
  messageId?: number,
): Promise<boolean> {
  const rub = data.match(/^piste:rub:([A-Za-z0-9_-]{4,40}):([a-z]+)$/);
  if (rub) {
    await handlePisteRubrique(rub[1], rub[2], chatId, callbackId, messageId);
    return true;
  }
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

/** Une photo sans réponse ne vaut que pour un article prêt depuis moins de 24 h. */
const LATEST_PHOTO_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Pistes qui attendent la photo de l'éditeur, la plus récente d'abord. */
async function pistesAwaitingPhoto(): Promise<{ row: { key: string; value: string }; piste: Piste }[]> {
  const rows = await prisma.appSetting.findMany({
    where: { key: { startsWith: "piste:" }, value: { contains: `"status":"photo"` } },
    select: { key: true, value: true },
  });
  const found: { row: { key: string; value: string }; piste: Piste }[] = [];
  for (const row of rows) {
    try {
      const piste = JSON.parse(row.value) as Piste;
      const readyAt = piste.readyAt ? Date.parse(piste.readyAt) : NaN;
      if (
        piste.status === "photo" &&
        piste.text &&
        Number.isFinite(readyAt) &&
        Date.now() - readyAt < LATEST_PHOTO_WINDOW_MS
      ) {
        found.push({ row, piste });
      }
    } catch {
      // ligne illisible : ignorée
    }
  }
  return found.sort((a, b) => Date.parse(b.piste.readyAt!) - Date.parse(a.piste.readyAt!));
}

/**
 * Photo de l'éditeur pour une piste dont l'article est prêt (message « 📝 Article prêt »,
 * tools/pistes/ready.mjs) : publie l'article sur le site seul avec cette photo et sa légende,
 * telles quelles.
 *
 * La piste se trouve par la réponse au message « Article prêt ». Sans réponse (photo glissée
 * dans la conversation), une photo légendée vaut pour l'article qui attend sa photo, si
 * `allowLatest` (aucun autre envoi en cours : créative, /repost, article confié à Claude).
 * S'il y en a plusieurs, l'éditeur doit répondre au bon message.
 * Renvoie false si la photo ne concerne aucune piste.
 */
export async function handlePistePhoto(input: {
  chatId: number;
  replyToId?: number;
  fileId: string | null;
  caption: string;
  allowLatest?: boolean;
}): Promise<boolean> {
  const { chatId, replyToId, fileId, caption, allowLatest } = input;

  let row: { key: string; value: string } | null = null;
  let piste: Piste | null = null;
  if (replyToId) {
    row = await prisma.appSetting.findFirst({
      where: { key: { startsWith: "piste:" }, value: { contains: `"askMessageId":${replyToId},` } },
      select: { key: true, value: true },
    });
    if (row) {
      try {
        piste = JSON.parse(row.value) as Piste;
      } catch {
        piste = null;
      }
      if (piste?.askMessageId !== replyToId) piste = null;
    }
  }
  if (!piste) {
    // Une photo sans légende reste une créative (flux habituel du bot).
    if (!allowLatest || !fileId || !caption) return false;
    const waiting = await pistesAwaitingPhoto();
    if (!waiting.length) return false;
    if (waiting.length > 1) {
      await telegramSendMessage(
        chatId,
        [
          "Plusieurs articles attendent leur photo :",
          ...waiting.map((w) => `• ${w.piste.readyTitle || w.piste.title}`),
          "",
          "Renvoie la photo en réponse au message « Article prêt » du bon article (appui long › Répondre).",
        ].join("\n"),
      );
      return true;
    }
    ({ row, piste } = waiting[0]);
  }
  if (!row || !piste) return false;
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
    // Rubrique fixée : les boutons du message « Article prêt » n'ont plus lieu d'être.
    if (piste.askMessageId) await telegramRemoveButtons(chatId, piste.askMessageId);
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

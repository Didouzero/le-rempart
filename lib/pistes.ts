/**
 * Pistes de la veille continue (tools/pistes sur le VPS) : sujets pensés pour Google.
 * Le VPS dépose chaque piste dans AppSetting (`piste:<id>`) et l'envoie à l'éditeur avec
 * trois boutons : « Site seul » et « Site + FB » confient la piste à la session Claude du VPS,
 * « Non » l'écarte ; rien ne part tant que l'éditeur n'a pas appuyé.
 * Site seul : article prêt → photo légendée → publication sur le site.
 * Site + FB : article prêt → créative → photo légendée → site, puis Facebook et X (le flash).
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
  status: "pending" | "writing" | "rejected" | "creative" | "photo" | "publishing" | "published";
  /** « Site + FB » : le flash part aussi sur Facebook et X, avec la créative de l'éditeur. */
  social?: boolean;
  /** Créative reçue (étape « creative ») : file_id Telegram, téléchargée à la publication. */
  creativeFileId?: string;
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
async function setStatus(
  id: string,
  raw: string,
  piste: Piste,
  status: Piste["status"],
  extra: Partial<Piste> = {},
): Promise<boolean> {
  const next = JSON.stringify({ ...piste, ...extra, status, decidedAt: new Date().toISOString() });
  const { count } = await prisma.appSetting.updateMany({
    where: { key: key(id), value: raw },
    data: { value: next },
  });
  return count === 1;
}

export function pisteMessage(p: Piste): string {
  return [
    `[REMPART piste-redige ${p.id}]`,
    p.social
      ? "Piste de la veille choisie par l'éditeur : article pour le site ET post Facebook et X. Le FLASH est publié tel quel sur Facebook et X : écris-le comme un vrai flash, selon FLASH_SYSTEM comme pour un article Facebook (aucun lien ni nom de domaine)."
      : "Piste de la veille choisie par l'éditeur : article pour le site seul, sans Facebook.",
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
export type PisteStep = "photo" | "creative" | "photo-social";

export function pisteStep(p: Piste): PisteStep {
  return p.status === "creative" ? "creative" : p.social ? "photo-social" : "photo";
}

export function pisteReadyText(title: string, category?: string, step: PisteStep = "photo"): string {
  const rubrique =
    category && isArticleCategory(category)
      ? `Rubrique : ${CATEGORY_META[category].short}. Touche un bouton pour la changer.`
      : "Rubrique : choisie par le site à la publication. Touche un bouton pour la fixer.";
  const ask =
    step === "creative"
      ? "Étape 1 sur 2 : envoie ta créative pour Facebook et X, sans légende (glissée ici ou en réponse à ce message). Je te demande ensuite la photo de l'article."
      : step === "photo-social"
        ? "Étape 2 sur 2 : créative reçue. Glisse maintenant la photo de l'article, avec sa légende (description et crédit) écrite dans la description de la photo. Je publie sur le site, puis sur Facebook et X."
        : "Glisse ta photo ici, avec sa légende (description et crédit) écrite dans la description de la photo. Je publie aussitôt sur le site seul.";
  return [`📝 Article prêt : ${title}`, "", rubrique, "", ask].join("\n");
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
  if ((piste.status !== "photo" && piste.status !== "creative") || !piste.text) {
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
    await telegramEditMessageText(chatId, target, pisteReadyText(piste.readyTitle || piste.title, category, pisteStep(piste)), {
      reply_markup: pisteReadyKeyboard(id, category),
    });
  }
}

/**
 * Boutons `piste:go:<id>` (site seul), `piste:fb:<id>` (site + Facebook et X) et `piste:no:<id>`.
 * Renvoie false si ce n'est pas une piste.
 */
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
  const m = data.match(/^piste:(go|fb|no):([A-Za-z0-9_-]{4,40})$/);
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
      "La session Claude du VPS ne répond pas : la piste reste en attente. Réappuie sur un bouton quand elle est relancée.",
    );
    return true;
  }
  const social = action === "fb";
  if (!(await setStatus(id, raw, piste, "writing", { social }))) {
    await telegramAnswerCallbackQuery(callbackId, "Déjà confiée à Claude");
    return true;
  }
  await sendToClaude(pisteMessage({ ...piste, social }));
  await telegramAnswerCallbackQuery(callbackId, social ? "Claude rédige (site + FB)" : "Claude rédige (site seul)");
  if (messageId) await telegramRemoveButtons(chatId, messageId);
  await telegramSendMessage(
    chatId,
    social
      ? `✍️ Claude rédige « ${piste.title} » pour le site, Facebook et X. Quand il est prêt, je te demande ta créative, puis ta photo et sa légende.`
      : `✍️ Claude rédige « ${piste.title} » pour le site seul. Quand il est prêt, je te demande ta photo et sa légende.`,
  );
  return true;
}

/** Une photo sans réponse ne vaut que pour un article prêt depuis moins de 24 h. */
const LATEST_PHOTO_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Pistes qui attendent la photo (ou la créative) de l'éditeur, la plus récente d'abord. */
async function pistesAwaiting(
  status: "photo" | "creative" | "writing",
): Promise<{ row: { key: string; value: string }; piste: Piste }[]> {
  const rows = await prisma.appSetting.findMany({
    where: { key: { startsWith: "piste:" }, value: { contains: `"status":"${status}"` } },
    select: { key: true, value: true },
  });
  const found: { row: { key: string; value: string }; piste: Piste }[] = [];
  for (const row of rows) {
    try {
      const piste = JSON.parse(row.value) as Piste;
      const readyAt = Date.parse(piste.readyAt || piste.decidedAt || "");
      if (
        piste.status === status &&
        (piste.text || status === "writing") &&
        Number.isFinite(readyAt) &&
        Date.now() - readyAt < LATEST_PHOTO_WINDOW_MS
      ) {
        found.push({ row, piste });
      }
    } catch {
      // ligne illisible : ignorée
    }
  }
  const at = (p: Piste) => Date.parse(p.readyAt || p.decidedAt || "");
  return found.sort((a, b) => at(b.piste) - at(a.piste));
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
 * « Site + FB » : la première image reçue est la créative (sans légende si elle n'est pas
 * envoyée en réponse), la suivante la photo légendée de l'article.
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
    // Glissée sans réponse : une photo légendée va à l'article qui attend sa photo, une image
    // sans légende à l'article qui attend sa créative ; sinon, flux habituel du bot.
    if (!allowLatest || !fileId) return false;
    const waiting = await pistesAwaiting(caption ? "photo" : "creative");
    // Créative envoyée pendant que Claude rédige un « Site + FB » : gardée d'avance.
    if (!waiting.length && !caption) return keepEarlyCreative(chatId, fileId);
    if (!waiting.length) return false;
    if (waiting.length > 1) {
      await telegramSendMessage(
        chatId,
        [
          caption ? "Plusieurs articles attendent leur photo :" : "Plusieurs articles attendent leur créative :",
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
  if (piste.status === "creative" && piste.text) {
    if (!fileId) {
      await telegramSendMessage(chatId, "J’attends la créative (l’image du post Facebook et X).");
      return true;
    }
    return receivePisteCreative(chatId, row.value, piste, fileId);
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
    // Site + FB : la créative part sur Facebook et X avec le flash ; image vide = site seul.
    const creative =
      piste.social && piste.creativeFileId
        ? await telegramDownloadFile(piste.creativeFileId)
        : { buffer: Buffer.alloc(0), mime: "image/jpeg" };
    const result = await publishReadyArticlePipeline({
      ready,
      headline: ready.title,
      image: creative,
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

/**
 * Créative d'une piste « Site + FB » : gardée (file_id), puis nouveau message « Article prêt »
 * qui demande la photo de l'article, avec les boutons de rubrique.
 */
async function receivePisteCreative(chatId: number, raw: string, piste: Piste, fileId: string): Promise<boolean> {
  const title = piste.readyTitle || piste.title;
  const next: Piste = { ...piste, status: "photo", creativeFileId: fileId };
  const sent = await telegramSendMessage(chatId, pisteReadyText(title, piste.category, "photo-social"), {
    reply_markup: pisteReadyKeyboard(piste.id, piste.category),
  });
  const askMessageId = sent.messageId;
  const { count } = await prisma.appSetting.updateMany({
    where: { key: key(piste.id), value: raw },
    data: { value: JSON.stringify({ ...next, askMessageId: askMessageId ?? piste.askMessageId }) },
  });
  if (count !== 1) {
    await telegramSendMessage(chatId, "Créative déjà reçue pour cet article.");
    return true;
  }
  if (piste.askMessageId && askMessageId) await telegramRemoveButtons(chatId, piste.askMessageId);
  return true;
}

/**
 * Image sans légende glissée pendant que Claude rédige une piste « Site + FB » sans créative :
 * c'est sa créative, gardée d'avance ; tools/pistes/ready.mjs ne demandera alors que la photo.
 */
async function keepEarlyCreative(chatId: number, fileId: string): Promise<boolean> {
  const writing = (await pistesAwaiting("writing")).filter((w) => w.piste.social && !w.piste.creativeFileId);
  if (writing.length !== 1) return false;
  const { row, piste } = writing[0];
  const { count } = await prisma.appSetting.updateMany({
    where: { key: row.key, value: row.value },
    data: { value: JSON.stringify({ ...piste, creativeFileId: fileId }) },
  });
  if (count !== 1) return false;
  await telegramSendMessage(
    chatId,
    `🖼 Créative gardée pour « ${piste.title} ». Quand l'article sera prêt, je te demanderai seulement la photo et sa légende.`,
  );
  return true;
}

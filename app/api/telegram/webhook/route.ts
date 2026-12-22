import { createHash, timingSafeEqual } from "crypto";
import { after, NextRequest, NextResponse } from "next/server";
import {
  abandonClaudeJob,
  claimClaudeJob,
  claudeJobAction,
  complementMessage,
  isMacOnline,
  loadClaudeJob,
  missingEnqueteMedia,
  newArticleMessage,
  newClaudeJob,
  newFlashMessage,
  newInvestigationMessage,
  replaceClaudeJob,
  retouchMessage,
  saveClaudeJob,
  sendToClaude,
  startClaudeJob,
  telegramChunks,
  type StoredClaudeJob,
} from "@/lib/claude-job";
import { looksLikeReadyArticle, parseReadyArticle } from "@/lib/ready-article";
import {
  ARTICLE_CATEGORIES,
  CATEGORY_META,
  isArticleCategory,
} from "@/lib/categories";
import { isFacebookConfigured } from "@/lib/facebook";
import {
  DISCOVER_MIN_WIDTH,
  downloadIllustration,
  preparedIllustrationWidth,
} from "@/lib/illustration";
import {
  isKimiQuotaError,
  KIMI_QUOTA_USER_MESSAGE,
  KIMI_RETIRED_MESSAGE,
} from "@/lib/moonshot";
import { publishReadyInvestigation } from "@/lib/investigation";
import { audienceSummary, lastDays } from "@/lib/audience";
import { prisma } from "@/lib/prisma";
import { absoluteUrl, dossierPath } from "@/lib/seo";
import {
  createFacebookOnlyDraft,
  createSiteOnlyDraft,
  deletePublishDraft,
  draftHasCover,
  NO_HEADLINE,
  extractHttpUrl,
  getActivePublishDraft,
  isFacebookOnlyDraft,
  isSiteOnlyDraft,
  type PublishDraftRecord,
  restorePublishDraft,
  setPublishDraftCaption,
  setPublishDraftCategory,
  setPublishDraftCoverFile,
  setPublishDraftCreative,
  setPublishDraftHeadline,
  upsertPublishDraft,
} from "@/lib/publish-draft";
import {
  publishFacebookOnlyPipeline,
  publishReadyArticlePipeline,
  telegramNotifier,
} from "@/lib/publish-pipeline";
import {
  isTelegramPromptDocument,
  isTelegramUserAllowed,
  pickLargestPhoto,
  telegramAnswerCallbackQuery,
  telegramDownloadFile,
  telegramDownloadUtf8Text,
  telegramEditMessageText,
  telegramSendMessage,
  type TelegramUpdate,
} from "@/lib/telegram";
import { revalidateArticle } from "@/lib/revalidate-article";
import {
  handleVeilleApprovalCommand,
  handleVeilleCallback,
} from "@/lib/veille/approve";
import { handlePisteCallback, handlePistePhoto } from "@/lib/pistes";
import { handleGratuitCallback } from "@/lib/gratuit";

export const runtime = "nodejs";
// Recherche + rédaction Kimi (flash puis article) + Facebook : plusieurs minutes.
export const maxDuration = 800;

/** Normalise `/veille_on@MonBot` → `/veille_on`. */
function normalizeCommand(text: string): string {
  const words = text.trim().split(/\s+/);
  const raw = words[0] || "";
  // Sans barre, seul un mot isolé est une commande : « Enquête sur… » est un prompt.
  if (!raw.startsWith("/") && words.length > 1) return "";
  const withSlash = raw.startsWith("/") ? raw : `/${raw}`;
  return withSlash
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/@\w+$/i, "");
}

function illustrationPromptLines(): string[] {
  return [
    "Envoie l’illustration de l’article en FICHIER (JPG, PNG ou WebP) : trombone › Fichier, pour garder la pleine qualité.",
    "Au moins 1 200 px de large, idéal 1600×900 (16:9). Elle sera hébergée sur le site.",
    "Facultatif : écris la légende et le crédit dans la légende du fichier (ex. « Sébastien Lecornu à Matignon, le 26 octobre. Photo : AFP »).",
  ];
}

const CATEGORY_QUESTION = "📂 Dans quelle rubrique publier cette news ?";
const SITE_CAPTION_QUESTION =
  "Écris le titre de l’illustration, en un message : ce qu’elle montre, et le crédit si tu l’as.\n/cancel pour annuler.";

/** Un bouton par rubrique du site ; le choix revient toujours à l'éditeur. */
function categoryKeyboard() {
  const buttons = ARTICLE_CATEGORIES.map((key) => ({
    text: CATEGORY_META[key].label,
    callback_data: `cat:${key}`,
  }));
  return {
    inline_keyboard: [
      buttons.slice(0, 3),
      buttons.slice(3),
      [{ text: "🤖 Claude choisit", callback_data: "cat:auto" }],
    ],
  };
}

/** Après publication : la rubrique retenue par Claude, cochée, et un bouton par rubrique pour la changer. */
function articleCategoryKeyboard(publicId: number, current: string) {
  const buttons = ARTICLE_CATEGORIES.map((key) => ({
    text: `${key === current ? "✅ " : ""}${CATEGORY_META[key].label}`,
    callback_data: `artcat:${publicId}:${key}`,
  }));
  return { inline_keyboard: [buttons.slice(0, 3), buttons.slice(3)] };
}

/** Enregistre l'illustration (hébergée sur le site) et signale si elle est trop petite pour Discover. */
async function saveCoverAndAskSubject(
  chatId: number,
  image: { buffer: Buffer; mime: string },
  caption?: string,
): Promise<void> {
  const width = await preparedIllustrationWidth(image.buffer);
  const saved = await setPublishDraftCoverFile(chatId, image, caption);
  if (!saved) throw new Error("Illustration non enregistrée");
  const sizeNote =
    width && width < DISCOVER_MIN_WIDTH
      ? `\n⚠️ Elle ne fait que ${width} px de large : Google Discover demande au moins ${DISCOVER_MIN_WIDTH} px. Renvoie-en une plus grande (en fichier) si tu en as une, sinon continue.`
      : "";
  if (isSiteOnlyDraft(saved) && !saved.coverCaption) {
    await telegramSendMessage(
      chatId,
      `Illustration enregistrée${width ? ` (${width} px de large)` : ""}.${sizeNote}\n\n${SITE_CAPTION_QUESTION}`,
    );
    return;
  }
  await telegramSendMessage(
    chatId,
    `Illustration enregistrée${width ? ` (${width} px de large)` : ""}.${caption?.trim() ? `\nLégende : « ${caption.trim().slice(0, 200)} »` : ""}${sizeNote}\n\n${CATEGORY_QUESTION}`,
    { reply_markup: categoryKeyboard() },
  );
}

const SUBJECT_QUESTION = [
  "🧭 Sur quel sujet doit porter ce flash ?",
  "",
  "Donne-moi l’événement, le lieu, la date, l’angle à prendre, des noms ou des sources si tu en as. Claude cherche, rédige et publie depuis le VPS.",
  "",
  "/cancel pour annuler.",
].join("\n");


/** Rapport du compteur d'audience interne (sans cookie), pour /audience. */
async function audienceReport(): Promise<string> {
  const fmt = (n: number) => n.toLocaleString("fr-FR");
  const [today, yesterday, week] = await Promise.all([
    audienceSummary(lastDays(1, 0)),
    audienceSummary(lastDays(1, 1)),
    audienceSummary(lastDays(7, 1), 10),
  ]);
  if (week.pageViews + today.pageViews === 0) {
    return "Compteur d’audience : pas encore de données (il compte depuis sa mise en ligne).";
  }
  const titles = new Map(
    (
      await prisma.article.findMany({
        where: { publicId: { in: week.topArticles.map((a) => a.publicId) } },
        select: { publicId: true, title: true },
      })
    ).map((a) => [a.publicId, a.title]),
  );
  const short = (t: string) => (t.length > 70 ? `${t.slice(0, 69)}…` : t);
  return [
    "📊 Audience du site (compteur interne, sans cookie)",
    "",
    `Aujourd’hui : ${fmt(today.visits)} visites, ${fmt(today.pageViews)} pages vues`,
    `Hier : ${fmt(yesterday.visits)} visites, ${fmt(yesterday.pageViews)} pages vues`,
    `7 derniers jours (hors aujourd’hui) : ${fmt(week.visits)} visites, ${fmt(week.pageViews)} pages vues`,
    "",
    "Provenance des visites sur 7 jours :",
    ...week.bySource.map(
      (s) => `• ${s.label} : ${fmt(s.visits)} (${Math.round((100 * s.visits) / Math.max(1, week.visits))} %)`,
    ),
    "",
    "Articles les plus lus sur 7 jours :",
    ...week.topArticles.map(
      (a, i) => `${i + 1}. #${a.publicId} ${short(titles.get(a.publicId) ?? "")} — ${fmt(a.reads)}`,
    ),
  ].join("\n");
}

function commandsHelpText(): string {
  return [
    "📘 COMMANDES LE REMPART",
    "",
    "── Manuel (toujours dispo) ──",
    "1) Envoie une créative PNG/JPG",
    "2) Envoie l’illustration du site en fichier (JPG, PNG, WebP), 1 200 px de large minimum",
    "3) Choisis la rubrique avec les boutons",
    "4) Décris le sujet en texte libre (angle, noms, liens si tu en as)",
    "→ Claude cherche, rédige et publie (site + Facebook) depuis le VPS",
    "VPS indisponible : renvoie le sujet quand la session est relancée",
    "Texte déjà prêt : envoie le fichier .txt à la place du sujet",
    "/cancel — annuler la créative ou l’article en cours",
    "seo … — écrire à l’agent SEO (ex. « seo annule le titre de l’article 512 »)",
    "",
    "── Site seul, rien sur Facebook ──",
    "/site — illustration en fichier, son titre, rubrique, puis sujet",
    "→ Claude cherche, rédige et publie sur le site uniquement",
    "",
    "── Facebook seul, rien sur le site ──",
    "/facebook — créative, puis sujet",
    "→ Claude rédige le flash et publie le post et la story, sans lien",
    "",
    "── Veille auto ──",
    "/veille_on — active l’agent (1 créneau/jour ~8h Paris, limite Hobby Vercel)",
    "/veille_off — coupe l’agent (manuel seul)",
    "/veille — statut (+ créative en attente si besoin)",
    "",
    "── Validation d’une créative auto ──",
    "/veille_ok — publier la proposition en attente",
    "/veille_non — refuser (nouvelle proposition, max 3/créneau)",
    "Boutons ✅ / ❌ sous la photo = même effet",
    "",
    "── Autres ──",
    "/fb — tester la connexion Facebook",
    "/fb_retry — republier le dernier article sur Facebook (dans les 24 h)",
    "/fb_retry 69 — republier l’article #69 sur Facebook",
    "/repost 69 — republier l’article #69 sur Facebook et X avec une nouvelle créative, puis le flash collé tel quel",
    "/audience — lecteurs du site (aujourd’hui, hier, 7 jours) et provenance",
    "/id — afficher ton user id Telegram",
    "/help ou /commandes — cette liste",
    "",
    "── Enquête Rempart+ (mercredi / samedi) ──",
    "/enquete — démarre une enquête",
    "1) Transmets le sujet et tout ce qu’il faut (message ou fichier .txt)",
    "2) Claude enquête et rédige sur le VPS, puis t’envoie son bilan et des titres",
    "3) « ok » pour continuer, « texte » pour tout lire, ou dis ce qu’il faut changer",
    "4) Envoie la créative, l’illustration du site et sa légende",
    "→ dossier payant + post FB (flash) + lien en commentaire épinglé",
    "/enquete_refaire — réécrire entièrement la dernière enquête (même lien, pas de FB)",
    "/enquete_cancel — abandonner",
    "",
    "Veille auto : 1×/jour vers 8h (heure FR) — plan Vercel Hobby.",
    "Rien n’est publié en auto sans ton OK.",
  ].join("\n");
}

/** Ce que les deux chaînes de publication reprennent du brouillon. */
function draftMedia(chatId: number, draft: PublishDraftRecord) {
  return {
    headline: draft.headline,
    coverImageUrl: draft.coverImageUrl || undefined,
    coverCaption: draft.coverCaption || undefined,
    category: draft.category || undefined,
    coverImage:
      draft.coverImageData && draft.coverImageData.length > 0
        ? {
            buffer: draft.coverImageData,
            mime: draft.coverImageMime || "image/jpeg",
          }
        : undefined,
    image: { buffer: draft.imageData, mime: draft.imageMime },
    notify: telegramNotifier(chatId),
  };
}

/** VPS disponible : le sujet part dans la file. Sinon le bot le garde jusqu’au prochain envoi. */
async function routeSubject(
  chatId: number,
  draft: PublishDraftRecord,
  subject: string,
): Promise<void> {
  const siteOnly = isSiteOnlyDraft(draft);
  // La consigne se suffit : le sujet tient lieu de titre.
  await setPublishDraftHeadline(chatId, subject);
  const fields = {
    chatId,
    headline: subject,
    subject,
    category: draft.category,
    autoCategory: draft.autoCategory,
  };
  if (await isMacOnline(chatId)) {
    const job = newClaudeJob({ ...fields, state: "writing" });
    const label = draft.category ? CATEGORY_META[draft.category].label : "non choisie";
    await startClaudeJob(job, newArticleMessage(job, label, siteOnly));
    await telegramSendMessage(
      chatId,
      "Sujet reçu. Claude cherche et rédige sur le VPS, puis publie directement.\n\n/cancel pour abandonner.",
    );
    return;
  }
  await saveClaudeJob(newClaudeJob({ ...fields, state: "kimi-offer" }));
  await telegramSendMessage(
    chatId,
    "La session Claude du VPS ne répond pas : Claude ne peut pas rédiger pour l’instant.\n\nRenvoie le sujet quand la session est relancée. /cancel pour abandonner.",
  );
}

/** Post Facebook seul : Claude uniquement, le flash passe par la même file que les articles. */
async function routeFlashSubject(
  chatId: number,
  draft: PublishDraftRecord,
  subject: string,
): Promise<void> {
  if (!(await isMacOnline(chatId))) {
    await telegramSendMessage(
      chatId,
      "Le VPS n’est pas disponible : Claude ne peut pas rédiger le flash pour l’instant. Renvoie le sujet quand il est revenu, ou /cancel pour abandonner.",
    );
    return;
  }
  const job = newClaudeJob({
    chatId,
    state: "writing",
    headline: subject,
    subject,
    category: null,
    kind: "flash",
  });
  await startClaudeJob(job, newFlashMessage(job));
  await telegramSendMessage(
    chatId,
    "Sujet reçu. Claude cherche et rédige le flash, puis le publie sur Facebook.\n\n/cancel pour abandonner.",
  );
}

const CLAUDE_JOB_STATUS = {
  "kimi-offer":
    "Sujet en attente, la session Claude du VPS ne répondait pas. Renvoie le sujet pour réessayer, ou /cancel.",
  writing:
    "Claude rédige. Le texte arrivera ici. /cancel pour abandonner.",
  ready:
    "Un texte attend ta réponse : « ok » pour continuer, « texte » pour le lire en entier, ou dis ce qu’il faut changer. /cancel pour abandonner.",
  "awaiting-media": "",
};

const ENQUETE_MEDIA_QUESTIONS = {
  creative: "Envoie la créative Facebook (PNG/JPG), avec le titre de ton choix.\n/cancel pour abandonner.",
  cover:
    "Créative reçue. Envoie l’illustration de l’enquête pour le site, en FICHIER (JPG, PNG ou WebP), 1 200 px de large minimum.\nTu peux écrire la légende et le crédit dans la légende du fichier (ex. « Le siège de l’association à Massy. Photo : AFP »).\n/cancel pour abandonner.",
  alt: "Illustration reçue. Écris la légende de la photo : ce qu’elle montre, en une phrase, et le crédit si besoin. Elle s’affichera sous l’image.\n/cancel pour abandonner.",
};

/** Traite le message si un article est en cours. Rien ne se publie ici sans le « ok ». */
async function handleClaudeJob(
  chatId: number,
  text: string,
  stored: StoredClaudeJob,
  image: { fileId: string | null; caption: string },
): Promise<void> {
  const { job } = stored;
  const online = await isMacOnline(chatId);
  const action = claudeJobAction(job.state, text, online);
  const enquete = job.kind === "enquete";

  // Kimi est retiré : la demande reçoit une réponse, rien n'est confié à un autre modèle.
  if (action === "kimi") {
    await telegramSendMessage(
      chatId,
      `${KIMI_RETIRED_MESSAGE} /cancel pour abandonner.`,
    );
    return;
  }

  if (action === "show-text") {
    for (const part of telegramChunks((job.text || "").trim())) {
      await telegramSendMessage(chatId, part);
    }
    await telegramSendMessage(chatId, CLAUDE_JOB_STATUS.ready);
    return;
  }

  if (action === "refused") {
    await telegramSendMessage(
      chatId,
      "Dis-moi ce qu’il faut changer, ou /cancel pour abandonner.",
    );
    return;
  }

  if (enquete && (action === "publish" || action === "media")) {
    let next = job;
    if (action === "media") {
      const typed = text.trim();
      const needed = missingEnqueteMedia(job);
      if (needed === "alt" && typed.length >= 5 && !typed.startsWith("/")) {
        next = { ...job, coverAlt: typed };
      } else if (needed === "creative" && image.fileId) {
        next = { ...job, fileId: image.fileId };
      } else if (needed === "cover" && image.fileId) {
        next = {
          ...job,
          coverFileId: image.fileId,
          coverAlt: image.caption.length >= 5 ? image.caption : job.coverAlt,
        };
      }
    }

    const missing = missingEnqueteMedia(next);
    if (missing) {
      if (!(await replaceClaudeJob(stored, { ...next, state: "awaiting-media" }))) {
        await telegramSendMessage(chatId, "Le texte vient de changer : relis le bilan.");
        return;
      }
      await telegramSendMessage(chatId, ENQUETE_MEDIA_QUESTIONS[missing]);
      return;
    }

    const ready = parseReadyArticle(job.text || "");
    if (!(await claimClaudeJob(stored))) {
      await telegramSendMessage(chatId, "Le texte vient de changer : relis le bilan.");
      return;
    }
    await telegramSendMessage(chatId, "C’est parti, je publie l’enquête.");
    try {
      await publishReadyInvestigation({
        ready,
        prompt: job.subject,
        dossierId: next.dossierId,
        fileId: next.fileId,
        coverFileId: next.coverFileId,
        coverAlt: next.coverAlt,
        notify: telegramNotifier(chatId),
      });
    } catch (err) {
      // Pièces gardées : un nouveau « ok » relance la publication sans tout redemander.
      await saveClaudeJob({ ...next, state: "ready" });
      throw err;
    }
    return;
  }

  const draft = enquete ? null : await getActivePublishDraft(chatId);

  if (!enquete && !draft) {
    await abandonClaudeJob(stored);
    await telegramSendMessage(
      chatId,
      "Le brouillon de cet article n’existe plus. Renvoie la créative pour recommencer.",
    );
    return;
  }

  if (action === "publish" && draft && job.kind === "flash") {
    if (!(await claimClaudeJob(stored))) {
      await telegramSendMessage(chatId, "Le texte vient de changer : relis la dernière version.");
      return;
    }
    // Le travail vient d'être retiré : un échec de Telegram ici ne doit pas le perdre.
    await notifyQuietly(chatId, "Validé. Je publie ce flash sur Facebook uniquement.");
    await deletePublishDraft(chatId);
    try {
      await publishFacebookOnlyPipeline({
        text: job.text || "",
        image: { buffer: draft.imageData, mime: draft.imageMime },
        notify: telegramNotifier(chatId),
      });
    } catch (err) {
      await restorePublishDraft(draft);
      await saveClaudeJob(job);
      throw err;
    }
    return;
  }

  if (action === "publish" && draft) {
    const ready = parseReadyArticle(job.text || "");
    if (!(await claimClaudeJob(stored))) {
      await telegramSendMessage(
        chatId,
        "Le texte vient de changer : relis la dernière version avant de répondre « ok ».",
      );
      return;
    }
    // Le travail vient d'être retiré : un échec de Telegram ici ne doit pas le perdre.
    await notifyQuietly(
      chatId,
      isSiteOnlyDraft(draft)
        ? "Validé. Je publie ce texte sur le site uniquement."
        : "Validé. Je publie ce texte sur le site et Facebook.",
    );
    await deletePublishDraft(chatId);
    // Rubrique laissée à Claude : celle qu'il a donnée, à défaut le classement automatique.
    const chosen = job.autoCategory && job.category && isArticleCategory(job.category) ? job.category : null;
    let result;
    try {
      result = await publishReadyArticlePipeline({
        ...draftMedia(chatId, draft),
        ...(chosen ? { category: chosen } : {}),
        ready,
      });
    } catch (err) {
      await restorePublishDraft(draft);
      await saveClaudeJob(job);
      throw err;
    }
    const publicId = result?.article?.publicId;
    if (job.autoCategory && publicId) {
      const category =
        chosen ??
        (await prisma.article.findUnique({ where: { publicId }, select: { category: true } }).catch(() => null))
          ?.category;
      if (category) {
        const reason = job.categoryReason?.trim();
        await notifyQuietly(
          chatId,
          `📂 Rubrique ${chosen ? "choisie par Claude" : "choisie par le site"} : ${CATEGORY_META[category].label}${reason ? ` — ${reason}` : ""}.\nTouche un bouton pour la changer.`,
          { reply_markup: articleCategoryKeyboard(publicId, category) },
        );
      }
    }
    return;
  }

  if (action === "new-subject" && draft) {
    if (text.trim().length < 10) {
      await telegramSendMessage(chatId, CLAUDE_JOB_STATUS["kimi-offer"]);
      return;
    }
    await routeSubject(chatId, draft, text.trim());
    return;
  }

  if (action === "retouch") {
    if (!(await replaceClaudeJob(stored, { ...job, state: "writing" }))) {
      await telegramSendMessage(chatId, "Le texte vient de changer : relis-le, puis renvoie ta demande.");
      return;
    }
    await sendToClaude(retouchMessage(job, text.trim()));
    await telegramSendMessage(
      chatId,
      "Retouche transmise à Claude. La nouvelle version arrivera ici, rien n’est publié entre-temps.",
    );
    return;
  }

  if (action === "complement") {
    await sendToClaude(complementMessage(job, text.trim()));
    await telegramSendMessage(chatId, "Précision transmise à Claude.");
    return;
  }

  if (action === "mac-down") {
    // Retouche jamais faite : la dernière version reste la seule à valider.
    if (job.state === "writing" && job.text) {
      await saveClaudeJob({ ...job, state: "ready" });
      await telegramSendMessage(
        chatId,
        enquete
          ? "Le VPS n’est plus disponible : la retouche n’a pas été faite.\n\n« ok » publie la dernière version reçue telle quelle, /cancel abandonne."
          : "La session Claude du VPS ne répond plus : la retouche n’a pas été faite.\n\n« ok » publie la dernière version reçue telle quelle, /cancel abandonne.",
      );
      return;
    }
    await telegramSendMessage(
      chatId,
      enquete
        ? "Le VPS n’est pas disponible : ton message n’a pas été transmis. Renvoie-le quand il est revenu. /cancel pour abandonner."
        : "La session Claude du VPS ne répond pas : ton message n’a pas été transmis. Renvoie-le quand elle est relancée. /cancel pour abandonner.",
    );
    return;
  }

  await telegramSendMessage(
    chatId,
    action === "not-ready"
      ? "Claude n’a pas encore envoyé de texte à valider : rien n’est publié."
      : enquete && job.state === "writing"
        ? "Claude enquête. Le texte arrivera ici. /cancel pour abandonner."
        : CLAUDE_JOB_STATUS[job.state],
  );
}

type ClaimResult = "claimed" | "duplicate" | "db_down";

/** Claim update_id — si déjà vu, ignore (coupe les retries Telegram). */
async function claimUpdate(updateId: number): Promise<ClaimResult> {
  try {
    await prisma.telegramUpdateLog.create({
      data: { updateId: BigInt(updateId) },
    });
    return "claimed";
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    // Prisma P2002 = unique constraint → vrai doublon Telegram
    if (code === "P2002" || /unique constraint/i.test(msg)) {
      return "duplicate";
    }
    console.error("telegram claimUpdate DB error", err);
    return "db_down";
  }
}

async function processUpdate(update: TelegramUpdate): Promise<void> {
  // Boutons inline ✅ / ❌ sur les créatives veille
  if (update.callback_query) {
    const cq = update.callback_query;
    if (cq.from?.is_bot) return;
    const userId = cq.from.id;
    const chatId = cq.message?.chat.id;
    if (!chatId) return;

    if (!isTelegramUserAllowed(userId)) {
      await telegramAnswerCallbackQuery(cq.id, "Non autorisé");
      return;
    }

    const data = cq.data || "";
    const artcat = data.match(/^artcat:(\d{1,7}):([a-z]+)$/);
    if (artcat) {
      const publicId = Number(artcat[1]);
      const key = artcat[2]!;
      if (!isArticleCategory(key)) {
        await telegramAnswerCallbackQuery(cq.id, "Rubrique inconnue");
        return;
      }
      const updated = await prisma.article
        .update({ where: { publicId }, data: { category: key } })
        .catch(() => null);
      if (!updated) {
        await telegramAnswerCallbackQuery(cq.id, "Article introuvable");
        return;
      }
      revalidateArticle(publicId);
      await telegramAnswerCallbackQuery(cq.id, `Rubrique : ${CATEGORY_META[key].label}`);
      if (cq.message?.message_id) {
        await telegramEditMessageText(
          chatId,
          cq.message.message_id,
          `📂 Rubrique : ${CATEGORY_META[key].label} (changée par toi).`,
          { reply_markup: articleCategoryKeyboard(publicId, key) },
        ).catch(() => {});
      }
      return;
    }
    if (data === "cat:auto") {
      const draft = await getActivePublishDraft(chatId);
      if (!draft) {
        await telegramAnswerCallbackQuery(cq.id, "Brouillon expiré : renvoie la créative");
        return;
      }
      await setPublishDraftCategory(chatId, "auto");
      await telegramAnswerCallbackQuery(cq.id, "Claude choisira la rubrique");
      await telegramSendMessage(
        chatId,
        `Rubrique : Claude la choisit et te la donne à la publication, avec un bouton pour la changer.\n\n${SUBJECT_QUESTION}`,
      );
      return;
    }
    if (data.startsWith("cat:")) {
      const key = data.slice(4);
      const draft = await getActivePublishDraft(chatId);
      if (!draft || !isArticleCategory(key)) {
        await telegramAnswerCallbackQuery(cq.id, "Brouillon expiré : renvoie la créative");
        return;
      }
      await setPublishDraftCategory(chatId, key);
      await telegramAnswerCallbackQuery(cq.id, `Rubrique : ${CATEGORY_META[key].label}`);
      await telegramSendMessage(
        chatId,
        `Rubrique : ${CATEGORY_META[key].label}.\n\n${SUBJECT_QUESTION}`,
      );
      return;
    }
    if (await handlePisteCallback(data, chatId, cq.id, cq.message?.message_id)) return;
    if (await handleGratuitCallback(data, chatId, cq.id, cq.message?.message_id)) return;
    const handled = await handleVeilleCallback(data, chatId, cq.id);
    if (!handled) {
      await telegramAnswerCallbackQuery(cq.id);
    }
    return;
  }

  const message = update.message;
  if (!message?.from || !message.chat) return;
  if ((message.from as { is_bot?: boolean }).is_bot) return;

  const chatId = message.chat.id;
  const userId = message.from.id;
  const text = (message.text || "").trim();
  const cmd = text ? normalizeCommand(text) : "";

  try {
    if (cmd === "/start" || cmd === "/id") {
      await telegramSendMessage(
        chatId,
        [
          "Bot Le Rempart prêt.",
          "",
          `Ton user id Telegram : ${userId}`,
          "",
          "Flux manuel :",
          "1) Envoie ta créative Canva (PNG/JPG)",
          "2) Envoie l’illustration de l’article en fichier (JPG, PNG, WebP)",
          "3) Choisis la rubrique avec les boutons",
          "4) Décris le sujet : événement, angle, noms, liens si tu en as",
          "5) Claude cherche, rédige et publie sur le site et Facebook depuis le VPS",
          "",
          "Si la session Claude du VPS ne répond pas, renvoie le sujet quand elle est relancée.",
          "Texte déjà prêt : envoie le fichier .txt à la place du sujet.",
          "",
          "/cancel pour abandonner une créative ou un article en cours.",
        ].join("\n"),
      );
      return;
    }

    if (cmd === "/help" || cmd === "/commandes" || cmd === "/cmds") {
      await telegramSendMessage(chatId, commandsHelpText());
      return;
    }

    if (cmd === "/audience" || cmd === "/stats") {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(chatId, `Accès non autorisé.\nTon id : ${userId}`);
        return;
      }
      await telegramSendMessage(chatId, await audienceReport());
      return;
    }

    // « seo … » : message pour l'agent SEO du VPS (méthode analyser-seo), quel que soit le travail en cours.
    if (/^\/?seo\b/i.test(text)) {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(chatId, `Accès non autorisé.\nTon id : ${userId}`);
        return;
      }
      const note = text.replace(/^\/?seo\b[\s:,-]*/i, "").trim();
      if (!note) {
        await telegramSendMessage(
          chatId,
          "Écris ton message à l’agent SEO après « seo », par exemple « seo annule le titre de l’article 512 ».",
        );
        return;
      }
      if (!(await isMacOnline(chatId))) {
        await telegramSendMessage(
          chatId,
          "La session Claude du VPS ne répond pas : ton message à l’agent SEO n’a pas été transmis. Renvoie-le quand elle est relancée.",
        );
        return;
      }
      const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
      await sendToClaude(
        [`[REMPART seo-message ${day}]`, "Message de l'éditeur à l'agent SEO :", note, "", "Applique la méthode analyser-seo (partie Messages de l'éditeur)."].join("\n"),
      );
      await telegramSendMessage(chatId, "Transmis à l’agent SEO.");
      return;
    }

    if (
      cmd === "/cancel" ||
      cmd === "/annuler" ||
      text.toLowerCase() === "annuler"
    ) {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(
          chatId,
          `Accès non autorisé.\nTon id : ${userId}`,
        );
        return;
      }
      const { clearInvestigationSession, getInvestigationSession } =
        await import("@/lib/investigation-draft");
      const inv = await getInvestigationSession(chatId);
      if (inv) {
        await clearInvestigationSession();
        await telegramSendMessage(chatId, "Enquête annulée.");
        return;
      }
      const { clearRepostSession } = await import("@/lib/article-repost");
      if (await clearRepostSession(chatId)) {
        await telegramSendMessage(chatId, "Republication annulée.");
        return;
      }
      const claudeJob = await loadClaudeJob(chatId);
      if (claudeJob) await abandonClaudeJob(claudeJob);
      const deleted = await deletePublishDraft(chatId);
      await telegramSendMessage(
        chatId,
        deleted || claudeJob
          ? "Brouillon annulé. Renvoie une créative quand tu veux."
          : "Aucun brouillon en attente.",
      );
      return;
    }

    if (
      cmd === "/veille_off" ||
      cmd === "/veille_on" ||
      cmd === "/veille" ||
      cmd === "/veille_status" ||
      cmd === "/veille_ok" ||
      cmd === "/veille_non"
    ) {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(
          chatId,
          `Accès non autorisé.\nTon id : ${userId}`,
        );
        return;
      }

      if (await handleVeilleApprovalCommand(cmd, chatId)) {
        return;
      }

      const {
        isVeilleEnabled,
        setVeilleEnabled,
      } = await import("@/lib/veille/settings");

      if (cmd === "/veille_off") {
        await setVeilleEnabled(false);
        await telegramSendMessage(
          chatId,
          [
            "Veille : OFF.",
            "L’agent auto est arrêté.",
            "Tu peux toujours envoyer une créative manuelle (PNG/JPG).",
          ].join("\n"),
        );
        return;
      }
      if (cmd === "/veille_on") {
        await setVeilleEnabled(true);
        await telegramSendMessage(
          chatId,
          [
            "Veille : ON.",
            "1 proposition/jour vers 8h (heure FR) — limite plan Hobby Vercel.",
            "Chaque créative attend ton OK (/veille_ok) — max 3 essais si tu refuses.",
            "Le manuel (créative, illustration, sujet) reste toujours possible.",
          ].join("\n"),
        );
        return;
      }
      const on = await isVeilleEnabled();
      const { getLatestPendingVeille } = await import("@/lib/veille/approve");
      const pending = await getLatestPendingVeille();
      const pendingLine = pending
        ? `\n\n⏳ 1 créative en attente → /veille_ok ou /veille_non`
        : "";
      await telegramSendMessage(
        chatId,
        (on
          ? "Statut veille : ON\n→ auto aux créneaux + validation\n→ manuel toujours OK"
          : "Statut veille : OFF\n→ auto coupé\n→ manuel seul") + pendingLine,
      );
      return;
    }

    if (cmd === "/site") {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(
          chatId,
          `Accès non autorisé.\nTon id : ${userId}`,
        );
        return;
      }
      if (await loadClaudeJob(chatId)) {
        await telegramSendMessage(
          chatId,
          "Claude travaille déjà sur un autre texte. Relance /site une fois celui-ci terminé, ou /cancel pour l’abandonner.",
        );
        return;
      }
      await createSiteOnlyDraft(chatId, userId);
      await telegramSendMessage(
        chatId,
        [
          "Article pour le site seul, rien sur Facebook.",
          "",
          ...illustrationPromptLines(),
          "",
          "/cancel pour annuler.",
        ].join("\n"),
      );
      return;
    }

    if (cmd === "/facebook") {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(
          chatId,
          `Accès non autorisé.\nTon id : ${userId}`,
        );
        return;
      }
      if (await loadClaudeJob(chatId)) {
        await telegramSendMessage(
          chatId,
          "Claude travaille déjà sur un autre texte. Relance /facebook une fois celui-ci terminé, ou /cancel pour l’abandonner.",
        );
        return;
      }
      await createFacebookOnlyDraft(chatId, userId);
      await telegramSendMessage(
        chatId,
        "Post pour Facebook seul, rien sur le site.\n\nEnvoie la créative (PNG/JPG).\n/cancel pour annuler.",
      );
      return;
    }

    if (cmd === "/fb") {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(
          chatId,
          `Accès non autorisé.\nTon id : ${userId}`,
        );
        return;
      }
      if (!isFacebookConfigured()) {
        await telegramSendMessage(
          chatId,
          "Facebook non configuré sur Vercel (FACEBOOK_PAGE_ID + FACEBOOK_PAGE_ACCESS_TOKEN).",
        );
        return;
      }
      try {
        const { assertFacebookPageToken } = await import("@/lib/facebook");
        const page = await assertFacebookPageToken();
        await telegramSendMessage(
          chatId,
          `Facebook OK.\nPage : ${page.name}\nID : ${page.id}`,
        );
      } catch (err) {
        await telegramSendMessage(
          chatId,
          `Facebook KO — ${err instanceof Error ? err.message : "token invalide"}`,
        );
      }
      return;
    }

    if (cmd === "/repost") {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(chatId, `Accès non autorisé.\nTon id : ${userId}`);
        return;
      }
      const publicId = Number(text.trim().split(/\s+/)[1]);
      if (!Number.isInteger(publicId) || publicId <= 0) {
        await telegramSendMessage(
          chatId,
          "Indique le numéro de l’article : /repost 460\n(c’est le nombre à la fin de son adresse, le-rempart.org/articles/460)",
        );
        return;
      }
      try {
        const { startRepost } = await import("@/lib/article-repost");
        const title = await startRepost(chatId, publicId);
        await telegramSendMessage(
          chatId,
          [
            `Republication de l’article #${publicId} sur Facebook et X :`,
            title,
            "",
            "Envoie la nouvelle créative (PNG/JPG).",
            "/cancel pour annuler.",
          ].join("\n"),
        );
      } catch (err) {
        await telegramSendMessage(
          chatId,
          `❌ /repost : ${err instanceof Error ? err.message : "échec"}`,
        );
      }
      return;
    }

    if (
      cmd === "/fb_retry" ||
      cmd === "/facebook_retry" ||
      cmd === "/fbretry"
    ) {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(
          chatId,
          `Accès non autorisé.\nTon id : ${userId}`,
        );
        return;
      }
      const parts = text.trim().split(/\s+/);
      const maybeId = parts[1] ? Number(parts[1]) : NaN;
      const publicId =
        Number.isFinite(maybeId) && maybeId > 0 ? Math.floor(maybeId) : undefined;

      try {
        const { republishArticleToFacebook } = await import(
          "@/lib/facebook-retry"
        );
        await republishArticleToFacebook({
          publicId,
          notify: telegramNotifier(chatId),
        });
      } catch (err) {
        await telegramSendMessage(
          chatId,
          `❌ /fb_retry : ${err instanceof Error ? err.message : "échec"}`,
        );
      }
      return;
    }

    if (
      cmd === "/enquete" ||
      cmd === "/enquete_ok" ||
      cmd === "/enquete_go" ||
      cmd === "/enquete_cancel" ||
      cmd === "/enquete_annuler" ||
      cmd === "/enquete_refaire" ||
      cmd === "/enquete_redo"
    ) {
      if (!isTelegramUserAllowed(userId)) {
        await telegramSendMessage(
          chatId,
          `Accès non autorisé.\nTon id : ${userId}`,
        );
        return;
      }
      const {
        clearInvestigationSession,
        getInvestigationSession,
        startInvestigationSession,
        startInvestigationRewriteSession,
      } = await import("@/lib/investigation-draft");

      if (cmd === "/enquete_cancel" || cmd === "/enquete_annuler") {
        await clearInvestigationSession();
        await telegramSendMessage(chatId, "Enquête annulée.");
        return;
      }

      if (cmd === "/enquete_ok" || cmd === "/enquete_go") {
        const session = await getInvestigationSession(chatId);
        if (!session) {
          await telegramSendMessage(
            chatId,
            "Aucune enquête en cours. Envoie /enquete, puis le sujet.",
          );
          return;
        }
        await telegramSendMessage(
          chatId,
          "Pas besoin de /enquete_ok. Envoie le sujet : un message, ou un fichier .txt.",
        );
        return;
      }

      if (cmd === "/enquete_refaire" || cmd === "/enquete_redo") {
        const latest = await prisma.specialDossier.findFirst({
          orderBy: { updatedAt: "desc" },
          select: { id: true, title: true, publicId: true },
        });
        if (!latest) {
          await telegramSendMessage(
            chatId,
            "Aucune enquête à réécrire. Lance d’abord /enquete.",
          );
          return;
        }
        await startInvestigationRewriteSession(chatId, latest.id, latest.title);
        await telegramSendMessage(
          chatId,
          [
            `Réécriture intégrale de :`,
            latest.title,
            absoluteUrl(dossierPath(latest.publicId)),
            "",
            "Même lien public. Pas de nouveau post Facebook.",
            "Envoie le prompt complet (message ou fichier .txt).",
            "/enquete_cancel pour abandonner.",
          ].join("\n"),
        );
        return;
      }

      await startInvestigationSession(chatId);
      await telegramSendMessage(
        chatId,
        [
          "Enquête : transmets-moi le sujet et tout ce qu’il faut : les faits, les noms, les liens, l’angle, ou le dossier de recherche.",
          "",
          "Un message, ou un fichier .txt si c’est trop long. Claude enquête ensuite du début à la fin, puis t’envoie son bilan.",
          "/enquete_cancel pour abandonner.",
        ].join("\n"),
      );
      return;
    }

    if (!isTelegramUserAllowed(userId)) {
      await telegramSendMessage(
        chatId,
        `Accès non autorisé.\nTon id : ${userId}`,
      );
      return;
    }

    let fileId: string | null = null;
    if (message.photo?.length) {
      fileId = pickLargestPhoto(message.photo);
    } else if (
      message.document?.mime_type?.startsWith("image/") &&
      message.document.file_id
    ) {
      fileId = message.document.file_id;
    }

    const manualCaption = (message.caption || "").trim();

    // Photo (et légende) ou créative d'une piste de la veille : en réponse au message
    // « 📝 Article prêt », ou glissée telle quelle si aucun autre envoi n'attend une image
    // (créative, /repost, article confié à Claude) : la photo légendée va alors à l'article
    // qui attend sa photo, l'image sans légende à celui qui attend sa créative (Site + FB).
    const replyToId = message.reply_to_message?.message_id;
    let allowLatestPiste = false;
    if (fileId && !replyToId) {
      const { getRepostSession } = await import("@/lib/article-repost");
      allowLatestPiste =
        !(await getActivePublishDraft(chatId)) &&
        !(await getRepostSession(chatId)) &&
        !(await loadClaudeJob(chatId));
    }
    if (
      await handlePistePhoto({
        chatId,
        replyToId,
        fileId,
        caption: manualCaption,
        allowLatest: allowLatestPiste,
      })
    ) {
      return;
    }

    // ── /repost : nouvelle créative, puis flash collé tel quel ──
    {
      const { getRepostSession, publishRepost, setRepostCreative } = await import(
        "@/lib/article-repost"
      );
      const repost = await getRepostSession(chatId);
      if (repost) {
        if (repost.step === "creative") {
          if (!fileId) {
            await telegramSendMessage(
              chatId,
              `J’attends la nouvelle créative de l’article #${repost.publicId} (PNG/JPG).\n/cancel pour annuler.`,
            );
            return;
          }
          await setRepostCreative(chatId, repost, await telegramDownloadFile(fileId));
          await telegramSendMessage(
            chatId,
            [
              "Créative remplacée.",
              "",
              "Colle maintenant le flash tel qu’il doit paraître (ou envoie le .txt de l’article) : il sera publié sans être réécrit.",
              "/cancel pour annuler.",
            ].join("\n"),
          );
          return;
        }

        let flashText = text;
        const doc = message.document;
        if (doc && isTelegramPromptDocument(doc)) {
          flashText = await telegramDownloadUtf8Text({
            fileId: doc.file_id,
            fileSize: doc.file_size,
          });
        }
        if (fileId || flashText.trim().length < 20) {
          await telegramSendMessage(
            chatId,
            "J’attends le texte du flash (message ou .txt).\n/cancel pour annuler.",
          );
          return;
        }
        try {
          await telegramSendMessage(chatId, `Republication de l’article #${repost.publicId}…`);
          await publishRepost(chatId, repost, flashText, telegramNotifier(chatId));
        } catch (err) {
          await telegramSendMessage(
            chatId,
            `❌ ${err instanceof Error ? err.message : "échec"}\nCorrige le flash et renvoie-le, ou /cancel.`,
          );
        }
        return;
      }
    }

    {
      const {
        clearInvestigationSession,
        getInvestigationSession,
      } = await import("@/lib/investigation-draft");
      const inv = await getInvestigationSession(chatId);
      if (inv) {
        if (inv.step === "awaiting_prompt") {
          let prompt = "";
          const doc = message.document;
          if (doc && isTelegramPromptDocument(doc)) {
            try {
              await telegramSendMessage(chatId, "Fichier reçu. Lecture du prompt…");
              prompt = await telegramDownloadUtf8Text({
                fileId: doc.file_id,
                fileSize: doc.file_size,
              });
            } catch (err) {
              await telegramSendMessage(
                chatId,
                `❌ Fichier : ${err instanceof Error ? err.message : "illisible"}\nEnvoie un .txt UTF-8, ou colle le texte.`,
              );
              return;
            }
          } else if (text && !text.startsWith("/")) {
            prompt = text.trim();
          } else if (doc) {
            await telegramSendMessage(
              chatId,
              "Pour le prompt, envoie un fichier .txt (ou .md), ou colle le texte.\n/enquete_cancel pour abandonner.",
            );
            return;
          }

          if (prompt) {
            if (prompt.length < 40) {
              await telegramSendMessage(
                chatId,
                "Sujet trop court. Un message, ou un .txt, avec les faits, les noms, les liens et l’angle.",
              );
              return;
            }
            if (!(await isMacOnline(chatId))) {
              await telegramSendMessage(
                chatId,
                "Le VPS n’est pas disponible : Claude ne peut pas enquêter pour l’instant. Ton enquête reste en attente, renvoie le prompt quand il est revenu.\n/enquete_cancel pour abandonner.",
              );
              return;
            }
            if (await loadClaudeJob(chatId)) {
              await telegramSendMessage(
                chatId,
                "Claude travaille déjà sur un autre texte. Renvoie ce prompt une fois celui-ci terminé, ou /cancel pour l’abandonner.",
              );
              return;
            }
            const job = newClaudeJob({
              chatId,
              state: "writing",
              headline: inv.headline || "",
              subject: prompt,
              category: null,
              kind: "enquete",
              dossierId: inv.replaceDossierId,
            });
            await startClaudeJob(job, newInvestigationMessage(job));
            await clearInvestigationSession();
            await telegramSendMessage(
              chatId,
              "Sujet reçu. Claude enquête et rédige sur le VPS, du début à la fin, cela peut prendre longtemps. Son bilan arrivera ici : rien n’est publié sans ton « ok ».\n\n/cancel pour abandonner.",
            );
            return;
          }
        }

        await telegramSendMessage(
          chatId,
          "J’attends le sujet de l’enquête : un message, ou un fichier .txt si c’est trop long.\n/enquete_cancel pour abandonner.",
        );
        return;
      }
    }

    // Un texte prêt (collé ou en fichier) continue de passer directement par le flux habituel.
    // Tout autre fichier texte (.txt, .md, .rtf) pendant un article est une précision pour Claude.
    const claudeJob = await loadClaudeJob(chatId);
    const textDoc =
      !fileId && message.document && isTelegramPromptDocument(message.document)
        ? message.document
        : null;
    let docText = "";
    if (claudeJob && textDoc) {
      try {
        docText = await telegramDownloadUtf8Text({
          fileId: textDoc.file_id,
          fileSize: textDoc.file_size,
        });
      } catch (err) {
        await telegramSendMessage(
          chatId,
          `❌ Fichier : ${err instanceof Error ? err.message : "illisible"}\nEnvoie un .txt ou un .rtf, ou colle le texte.`,
        );
        return;
      }
    }
    const readyDrop =
      !fileId &&
      (looksLikeReadyArticle(text) || (textDoc !== null && (!claudeJob || looksLikeReadyArticle(docText))));
    if (claudeJob && !readyDrop) {
      const note = textDoc
        ? [manualCaption, `Fichier joint « ${textDoc.file_name || "sans nom"} » :`, docText]
            .filter(Boolean)
            .join("\n\n")
        : text;
      await handleClaudeJob(chatId, note, claudeJob, { fileId, caption: manualCaption });
      return;
    }

    // ── Étape 1 : créative. 2e image = illustration site (si titre déjà là). ──
    if (fileId) {
      const pendingCover = await getActivePublishDraft(chatId);
      if (pendingCover && isFacebookOnlyDraft(pendingCover)) {
        await setPublishDraftCreative(chatId, await telegramDownloadFile(fileId));
        await telegramSendMessage(
          chatId,
          "Créative reçue.\n\nSur quel sujet doit porter le flash ? Donne l’angle, des noms ou des sources si tu en as.\n/cancel pour annuler.",
        );
        return;
      }
      if (
        pendingCover &&
        pendingCover.headline.trim() &&
        (!draftHasCover(pendingCover) || isSiteOnlyDraft(pendingCover))
      ) {
        try {
          await saveCoverAndAskSubject(
            chatId,
            await telegramDownloadFile(fileId),
            manualCaption,
          );
        } catch (err) {
          await telegramSendMessage(
            chatId,
            `Illustration : ${err instanceof Error ? err.message : "fichier illisible"}. Envoie un fichier JPG, PNG ou WebP.`,
          );
        }
        return;
      }

      await upsertPublishDraft({
        chatId,
        userId,
        headline: NO_HEADLINE,
        image: await telegramDownloadFile(fileId),
      });

      await telegramSendMessage(
        chatId,
        [
          "Créative reçue.",
          "",
          ...illustrationPromptLines(),
          "",
          "Ensuite je te demanderai le sujet du flash.",
          "/cancel pour annuler.",
        ].join("\n"),
      );
      return;
    }

    // ── Étapes 2–3 : titre manquant, puis URLs ──
    const draft = await getActivePublishDraft(chatId);
    const url = text ? extractHttpUrl(text) : null;

    // Un fichier texte (.txt, .md, .rtf) avec sa légende vaut un sujet tapé :
    // la légende sert de consigne, le fichier suit en entier.
    const subjectDoc =
      draft && !fileId && message.document && isTelegramPromptDocument(message.document)
        ? message.document
        : null;
    let subjectDocText = "";
    if (subjectDoc) {
      try {
        subjectDocText = await telegramDownloadUtf8Text({
          fileId: subjectDoc.file_id,
          fileSize: subjectDoc.file_size,
        });
      } catch (err) {
        await telegramSendMessage(
          chatId,
          `❌ Fichier : ${err instanceof Error ? err.message : "illisible"}\nEnvoie un .txt ou un .rtf, ou colle le texte.`,
        );
        return;
      }
    }
    const subjectText = subjectDoc
      ? [
          manualCaption,
          subjectDocText.trim()
            ? `Fichier joint « ${subjectDoc.file_name || "sans nom"} » :\n\n${subjectDocText.trim()}`
            : "",
        ]
          .filter(Boolean)
          .join("\n\n")
      : text;

    if (draft && isFacebookOnlyDraft(draft)) {
      if (!draft.imageData.length) {
        await telegramSendMessage(chatId, "J’attends la créative (PNG/JPG).\n/cancel pour annuler.");
      } else if (subjectText.length < 10 || subjectText.startsWith("/")) {
        await telegramSendMessage(chatId, "Sur quel sujet doit porter le flash ?\n/cancel pour annuler.");
      } else {
        await routeFlashSubject(chatId, draft, subjectText);
      }
      return;
    }

    if (draft && url && !draftHasCover(draft)) {
      // Un lien est téléchargé puis hébergé sur le site, comme un fichier.
      try {
        // Le texte autour du lien sert de légende.
        const linkCaption = text.replace(url, " ").replace(/\s+/g, " ").trim();
        await saveCoverAndAskSubject(chatId, await downloadIllustration(url), linkCaption);
      } catch (err) {
        await telegramSendMessage(
          chatId,
          `Illustration : ${err instanceof Error ? err.message : "lien illisible"}. Envoie plutôt l’image en fichier (JPG, PNG ou WebP).`,
        );
      }
      return;
    }

    if (draft && !draftHasCover(draft)) {
      await telegramSendMessage(
        chatId,
        [
          "J’attends encore l’illustration : un fichier JPG, PNG ou WebP.",
          "/cancel pour annuler.",
        ].join("\n"),
      );
      return;
    }

    if (draft && isSiteOnlyDraft(draft) && !draft.coverCaption) {
      const typed = text.startsWith("/") ? "" : text;
      if (typed.length < 3 || !(await setPublishDraftCaption(chatId, typed))) {
        await telegramSendMessage(chatId, SITE_CAPTION_QUESTION);
        return;
      }
      await telegramSendMessage(chatId, CATEGORY_QUESTION, {
        reply_markup: categoryKeyboard(),
      });
      return;
    }

    if (draft && !draft.category && !draft.autoCategory) {
      await telegramSendMessage(chatId, CATEGORY_QUESTION, {
        reply_markup: categoryKeyboard(),
      });
      return;
    }

    if (draft) {
      const readyText = subjectDoc ? subjectDocText : text;
      if (looksLikeReadyArticle(readyText)) {
        const ready = parseReadyArticle(readyText);
        await telegramSendMessage(chatId, "Texte prêt reçu. Je publie sans passer par Kimi.");
        if (claudeJob) await abandonClaudeJob(claudeJob);
        await deletePublishDraft(chatId);
        try {
          await publishReadyArticlePipeline({ ...draftMedia(chatId, draft), ready });
        } catch (err) {
          await restorePublishDraft(draft);
          throw err;
        }
        return;
      }

      const brief = subjectText.startsWith("/") ? "" : subjectText;
      if (brief.length < 10) {
        await telegramSendMessage(chatId, SUBJECT_QUESTION);
        return;
      }
      await routeSubject(chatId, draft, brief);
      return;
    }

    await telegramSendMessage(
      chatId,
      "Envoie d’abord une créative (PNG/JPG), puis l’illustration (en fichier), puis le sujet du flash.",
    );
  } catch (err) {
    console.error("telegram process error", err);
    try {
      const raw = err instanceof Error ? err.message : "échec publication";
      const friendly = /aborted due to timeout|AbortError|TimeoutError/i.test(
        raw,
      )
        ? "Timeout (opération trop longue). Renvoie le sujet une fois, sans spammer."
        : /high risk|content_filter|Kimi a bloqué/i.test(raw)
          ? "Kimi a bloqué ce sujet (filtre de contenu). Réessaie avec une autre source, ou reformule le titre."
          : /22021|invalid byte sequence|UTF8/i.test(raw)
            ? "La source n’est pas une page article (souvent un lien image). Envoie l’URL de l’article, pas le .jpg."
            : isKimiQuotaError(raw)
              ? KIMI_QUOTA_USER_MESSAGE
              : raw;
      await telegramSendMessage(chatId, `Erreur : ${friendly}`);
    } catch {
      // ignore
    }
  }
}

/** Message d'avancement facultatif : une coupure réseau vers Telegram n'arrête pas la publication. */
async function notifyQuietly(chatId: number, text: string, extra?: Record<string, unknown>): Promise<void> {
  await telegramSendMessage(chatId, text, extra).catch((err) =>
    console.error("message Telegram non envoyé", err),
  );
}

function sameToken(received: string | null, expected: string): boolean {
  const a = Buffer.from(received || "");
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Le canal Claude n'a pas le secret du webhook, illisible sur Vercel : il prouve qu'il
 * détient le jeton du bot, sans l'envoyer. Même calcul dans tools/claude-channel/server.mjs.
 */
function claudeChannelOk(request: NextRequest): boolean {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!botToken) return false;
  const expected = createHash("sha256").update(`rempart-channel:${botToken}`).digest("hex");
  return sameToken(request.headers.get("x-rempart-channel-token"), expected);
}

/** Sans secret configuré, le bot reste ouvert : l'activer ne doit pas le couper avant Telegram. */
function telegramSecretOk(request: NextRequest): boolean {
  const expected = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (!expected) return true;
  return (
    sameToken(request.headers.get("x-telegram-bot-api-secret-token"), expected) ||
    claudeChannelOk(request)
  );
}

export async function POST(request: NextRequest) {
  if (!telegramSecretOk(request)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const claim = await claimUpdate(update.update_id);

  if (claim === "duplicate") {
    return NextResponse.json({ ok: true });
  }

  if (claim === "db_down") {
    // Neon/DB down ≠ doublon. 503 → Telegram garde l'update et retentera.
    console.error("telegram webhook: database unavailable, returning 503");
    return NextResponse.json(
      { ok: false, error: "database_unavailable" },
      { status: 503 },
    );
  }

  after(() => processUpdate(update));
  return NextResponse.json({ ok: true });
}

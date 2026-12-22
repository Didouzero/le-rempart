/**
 * @spittinbot : on envoie une vidéo au bot, il demande le titre, puis la
 * publie : YouTube Shorts en direct (youtube.ts, connexion /youtube), Instagram en direct dès que le compte
 * est connecté avec /instagram (instagram.ts, sinon via Upload-Post), TikTok via Upload-Post.
 *
 * La vidéo en attente de titre est gardée dans AppSetting
 * (clé spittinbot:pending:<chatId>). Le message de suivi est envoyé en réponse
 * à la vidéo : le bouton « Réessayer » la retrouve via reply_to_message.
 */
import { prisma } from "@/lib/prisma";
import { igAccount, igAuthUrl, igConfigured, igConnected, igPublish } from "@/lib/spittinbot/instagram";
import { downloadBotMessageMedia } from "@/lib/spittinbot/mtproto";
import {
  ALL_MASK,
  YOUTUBE_BIT,
  type PlatformKey,
  type PlatformResult,
  collectWarnings,
  describeResults,
  maskToPlatforms,
  platformLabel,
  platformsToMask,
  uploadPostPublish,
  uploadPostStatus,
} from "@/lib/spittinbot/uploadpost";
import { ytAuthUrl, ytConfigured, ytConnected, ytDaysLeft, ytPublish } from "@/lib/spittinbot/youtube";

const TG = "https://api.telegram.org";
const BOT_API_FILE_LIMIT = 20 * 1024 * 1024;
const TITLE_PREFIX = "🎬 ";
const PLATFORMS_PREFIX = "Plateformes : ";
const ASK_TITLE = "✍️ Et maintenant, donne-moi un titre :";

type TgUser = { id: number; is_bot?: boolean };
type TgFile = { file_id: string; file_size?: number; mime_type?: string; file_name?: string };
type TgMessage = {
  message_id: number;
  chat: { id: number };
  from?: TgUser;
  text?: string;
  caption?: string;
  video?: TgFile;
  document?: TgFile;
  reply_to_message?: TgMessage;
};
export type TgUpdate = {
  update_id: number;
  message?: TgMessage;
  callback_query?: { id: string; from: TgUser; data?: string; message?: TgMessage };
};

// ------------------------------------------------------------------ API Bot
function token(): string {
  const t = process.env.SPITTIN_BOT_TOKEN;
  if (!t) throw new Error("SPITTIN_BOT_TOKEN is not set");
  return t;
}

async function tg(method: string, payload: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  let res: Response;
  try {
    res = await fetch(`${TG}/bot${token()}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    // coupure réseau passagère : on ne casse pas la publication pour un message Telegram raté
    console.error(`spittinbot ${method} network error`, e);
    return null;
  }
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; result?: Record<string, unknown> };
  if (!data.ok && !String(data.description).includes("message is not modified")) {
    console.error(`spittinbot ${method} failed`, data.description || res.status);
  }
  return data.result ?? null;
}

const send = (chatId: number, text: string, extra: Record<string, unknown> = {}) =>
  tg("sendMessage", { chat_id: chatId, text, disable_web_page_preview: true, ...extra });

export const notify = (chatId: number, text: string) => send(chatId, text);

const edit = (chatId: number, messageId: number, text: string, keyboard?: unknown[][]) =>
  tg("editMessageText", {
    chat_id: chatId,
    message_id: messageId,
    text,
    disable_web_page_preview: true,
    reply_markup: { inline_keyboard: keyboard ?? [] },
  });

const answer = (id: string, text?: string, alert = false) =>
  tg("answerCallbackQuery", { callback_query_id: id, text, show_alert: alert });

async function downloadVideo(video: TgMessage): Promise<Buffer> {
  const file = video.video ?? video.document;
  if (!file) throw new Error("Pas de vidéo dans le message d'origine");
  if ((file.file_size ?? Infinity) <= BOT_API_FILE_LIMIT) {
    const info = await tg("getFile", { file_id: file.file_id });
    const path = info?.file_path as string | undefined;
    if (path) {
      const res = await fetch(`${TG}/file/bot${token()}/${path}`);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    }
  }
  return downloadBotMessageMedia(video.message_id);
}

// ------------------------------------------------------------------ vidéo en attente
const pendingKey = (chatId: number) => `spittinbot:pending:${chatId}`;

async function setPending(video: TgMessage) {
  const key = pendingKey(video.chat.id);
  const value = JSON.stringify(video);
  await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

async function takePending(chatId: number): Promise<TgMessage | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: pendingKey(chatId) } });
  if (!row) return null;
  await prisma.appSetting.delete({ where: { key: row.key } }).catch(() => {});
  try {
    return JSON.parse(row.value) as TgMessage;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ messages
function statusText(title: string, mask: number, footer?: string): string {
  const lines = [
    TITLE_PREFIX + title,
    "",
    PLATFORMS_PREFIX + maskToPlatforms(mask).map(platformLabel).join(" · "),
  ];
  if (footer) lines.push("", footer);
  return lines.join("\n");
}

function titleFromStatus(text: string): string {
  const first = text.split("\n")[0] ?? "";
  return first.startsWith(TITLE_PREFIX) ? first.slice(TITLE_PREFIX.length).trim() : "";
}

function cleanTitle(raw: string): string {
  return raw.trim().replace(/\s*\n+\s*/g, " ");
}

function isVideo(m: TgMessage): boolean {
  if (m.video) return true;
  const d = m.document;
  // Telegram n'étiquette pas toujours un fichier comme vidéo : on se fie aussi à l'extension
  return Boolean(d && ((d.mime_type ?? "").startsWith("video/") || /\.(mp4|mov|m4v|webm|mkv)$/i.test(d.file_name ?? "")));
}

// ------------------------------------------------------------------ handlers
export function isAllowed(userId?: number): boolean {
  const ids = (process.env.SPITTIN_ALLOWED_USER_IDS || "").split(",").map((s) => Number(s.trim())).filter(Boolean);
  return Boolean(userId && ids.includes(userId));
}

/** Traite un message ; en cas d'erreur, le dit dans la conversation au lieu de rester muet. */
export async function handleUpdate(update: TgUpdate): Promise<void> {
  try {
    await processUpdate(update);
  } catch (e) {
    console.error("spittinbot update error", e);
    const from = update.callback_query?.from ?? update.message?.from;
    const chatId = (update.callback_query?.message ?? update.message)?.chat.id;
    if (chatId && isAllowed(from?.id)) {
      await send(chatId, `⚠️ Erreur du bot : ${String((e as Error)?.message || e).slice(0, 300)}`);
    }
  }
}

async function processUpdate(update: TgUpdate): Promise<void> {
  if (update.callback_query) return handleCallback(update.callback_query);
  const m = update.message;
  if (!m || !isAllowed(m.from?.id)) return;
  const chatId = m.chat.id;

  if (m.text?.startsWith("/start") || m.text?.startsWith("/aide")) {
    await send(
      chatId,
      [
        "👋 Bot spittinfakt prêt.",
        "",
        "1) Envoie-moi la vidéo (en fichier 📎 → Fichier, pour garder la qualité)",
        "2) Je te demande le titre, tu l'envoies",
        (await ytConnected())
          ? "3) Elle part sur YouTube, TikTok et Instagram"
          : "3) Elle part sur TikTok et Instagram (YouTube : à poster à la main)",
        "",
        "/annuler — oublier la vidéo en attente de titre",
        "/youtube — connecter la chaîne YouTube",
        "/instagram — connecter le compte Instagram",
      ].join("\n"),
    );
    return;
  }

  if (m.text?.startsWith("/youtube")) {
    if (!ytConfigured()) {
      await send(chatId, "⚙️ L'identifiant Google n'est pas encore installé sur le serveur.");
      return;
    }
    const days = await ytDaysLeft();
    const etat = !(await ytConnected())
      ? "YouTube n'est pas encore connecté."
      : days === null
        ? "✅ YouTube est connecté."
        : days > 0
          ? `✅ YouTube est connecté, encore ${Math.floor(days)} jour(s).`
          : "⚠️ La connexion YouTube a expiré.";
    await send(chatId, `${etat}\n\nPour (re)connecter : ouvre le lien, choisis Spittinfakt et coche toutes les cases. Il marche 30 minutes.`, {
      reply_markup: { inline_keyboard: [[{ text: "🔗 Connecter YouTube", url: ytAuthUrl(chatId) }]] },
    });
    return;
  }

  if (m.text?.startsWith("/instagram")) {
    if (!igConfigured()) {
      await send(chatId, "⚙️ L'identifiant Instagram n'est pas encore installé sur le serveur. En attendant, Instagram passe par Upload-Post.");
      return;
    }
    const compte = await igAccount();
    const etat = compte ? `✅ Instagram est connecté : @${compte}.` : "Instagram n'est pas encore connecté (il passe par Upload-Post).";
    await send(chatId, `${etat}\n\nPour (re)connecter : ouvre le lien, choisis l'entreprise Spittinfakt, uniquement le compte Instagram Spittinfakt, et accepte tout. Il marche 30 minutes.`, {
      reply_markup: { inline_keyboard: [[{ text: "🔗 Connecter Instagram", url: igAuthUrl(chatId) }]] },
    });
    return;
  }

  if (m.text?.startsWith("/annuler")) {
    const had = await takePending(chatId);
    await send(chatId, had ? "❌ Vidéo en attente annulée." : "Aucune vidéo en attente.");
    return;
  }

  if (isVideo(m)) {
    const caption = cleanTitle(m.caption ?? "");
    if (caption) return startPublish(m, caption);
    await setPending(m);
    await send(chatId, ASK_TITLE, {
      reply_to_message_id: m.message_id,
      reply_markup: { force_reply: true, input_field_placeholder: "Titre de la vidéo" },
    });
    return;
  }

  if (m.text && !m.text.startsWith("/")) {
    const video = await takePending(chatId);
    if (!video) {
      await send(chatId, "🎬 Envoie-moi d'abord une vidéo, je te demanderai le titre ensuite.");
      return;
    }
    await startPublish(video, cleanTitle(m.text));
    return;
  }

  if (m.document) {
    await send(chatId, `🤔 Je ne reconnais pas ce fichier comme une vidéo (${m.document.file_name ?? m.document.mime_type ?? "type inconnu"}). Envoie-moi un .mp4 ou un .mov.`);
  }
}

async function startPublish(video: TgMessage, title: string) {
  const mask = ALL_MASK | ((await ytConnected()) ? YOUTUBE_BIT : 0);
  const start = () =>
    send(video.chat.id, statusText(title, mask, "⏳ C'est parti…"), { reply_to_message_id: video.message_id });
  let status = await start();
  if (!status) {
    // premier message raté (coupure réseau) : on réessaie avant d'abandonner
    await new Promise((ok) => setTimeout(ok, 3000));
    status = await start();
  }
  const statusId = Number(status?.message_id);
  if (!statusId) throw new Error("impossible d'afficher le suivi, rien n'a été publié. Renvoie la vidéo.");
  await publish(video.chat.id, statusId, video, title, maskToPlatforms(mask));
}

async function handleCallback(cq: NonNullable<TgUpdate["callback_query"]>): Promise<void> {
  if (!isAllowed(cq.from.id)) return void (await answer(cq.id, "Non autorisé"));
  const msg = cq.message;
  const data = cq.data ?? "";
  const m = /^(rt2?):(\d+)$/.exec(data);
  if (!msg?.text || !m) return void (await answer(cq.id));
  // anciens boutons « rt: » (avant l'envoi direct) : jamais YouTube, ces vidéos ont été postées à la main
  const mask = m[1] === "rt" ? Number(m[2]) & ~YOUTUBE_BIT : Number(m[2]);
  if (!mask) return void (await answer(cq.id, "Cette vidéo était à poster à la main sur YouTube.", true));
  const title = titleFromStatus(msg.text);
  const video = msg.reply_to_message;
  if (!title || !video || !isVideo(video)) {
    return void (await answer(cq.id, "Vidéo d'origine introuvable, renvoie-la.", true));
  }
  await answer(cq.id, "On réessaie 🔁");
  await publish(msg.chat.id, msg.message_id, video, title, maskToPlatforms(mask));
}

// ------------------------------------------------------------------ publication
const ICON = { true: "✅", false: "❌", null: "⏳" } as const;

function resultsText(res: Partial<Record<PlatformKey, PlatformResult>>, platforms: PlatformKey[]): string {
  return platforms
    .map((p) => {
      const v = res[p] ?? { ok: null, text: "en attente…" };
      return `${ICON[String(v.ok) as keyof typeof ICON]} ${platformLabel(p)} — ${v.text}`;
    })
    .join("\n");
}

async function publish(chatId: number, statusId: number, video: TgMessage, title: string, platforms: PlatformKey[]) {
  const mask = platformsToMask(platforms);
  const status = (footer: string, kb?: unknown[][]) => edit(chatId, statusId, statusText(title, mask, footer), kb);
  const retry = (failed: PlatformKey[]) => [[{ text: "🔁 Réessayer", callback_data: `rt2:${platformsToMask(failed)}` }]];
  const requestId = `tg-${chatId}-${video.message_id}-${Date.now()}`;
  let res: Partial<Record<PlatformKey, PlatformResult>> = {};
  const fail = (e: unknown): PlatformResult => ({ ok: false, text: String((e as Error)?.message || e).slice(0, 300) });
  try {
    await status("⬇️ Récupération de la vidéo…");
    const ref = `${chatId}:${video.message_id}`;
    const igDirect = platforms.includes("instagram") && (await igConnected());
    const buf = await downloadVideo(video);
    await status(`⬆️ Envoi (${(buf.length / 1048576).toFixed(1)} Mo)…`);

    // envois directs et Upload-Post en même temps : l'échec de l'un n'arrête pas les autres
    const envois: Partial<Record<PlatformKey, () => Promise<string>>> = {};
    if (platforms.includes("youtube")) envois.youtube = () => ytPublish({ video: buf, title, ref });
    if (igDirect) envois.instagram = () => igPublish({ video: buf, title, ref });
    const viaUp = platforms.filter((p) => !envois[p]);
    const direct: Partial<Record<PlatformKey, PlatformResult>> = {};
    const jobs = (Object.keys(envois) as PlatformKey[]).map(async (p) => {
      direct[p] = { ok: null, text: "envoi en cours…" };
      try {
        direct[p] = { ok: true, text: await envois[p]!() };
      } catch (e) {
        console.error(`spittinbot ${p} error`, e);
        direct[p] = fail(e);
      }
    });
    const setUp = (r: Partial<Record<PlatformKey, PlatformResult>>) => { res = r; };
    const all = () => ({ ...res, ...direct });
    // avertissements d'Upload-Post (ex. couverture TikTok ignorée) : affichés à la fin, la publication passe quand même
    const warns = new Set<string>();

    if (viaUp.length) {
      try {
        const filename = video.document?.file_name || `spittinfakt-${video.message_id}.mp4`;
        const { httpStatus, body } = await uploadPostPublish({ video: buf, filename, title, platforms: viaUp, requestId });
        console.log("spittinbot upload", httpStatus, JSON.stringify(body).slice(0, 1000));
        if (!body.success) {
          const err = String(body.message || body.error || JSON.stringify(body)).slice(0, 300);
          throw new Error(`Upload-Post a refusé l'envoi (HTTP ${httpStatus}) : ${err}`);
        }
        if (body.results) setUp(describeResults(body.results, viaUp));
        for (const w of collectWarnings(body)) warns.add(w);
        const rid = String(body.request_id || requestId);
        const t0 = Date.now();
        const done = () => viaUp.every((p) => res[p] && res[p]!.ok !== null);
        while (!done() && Date.now() - t0 < 10 * 60 * 1000) {
          await new Promise((ok) => setTimeout(ok, 8000));
          const st = await uploadPostStatus(rid);
          if (st.results) setUp(describeResults(st.results, viaUp)); // réponse vide (coupure réseau) : on garde le dernier état connu
          for (const w of collectWarnings(st)) warns.add(w);
          await status(resultsText(all(), platforms));
          if (st.status === "completed" || st.status === "failed") {
            for (const p of viaUp) if (!res[p] || res[p]!.ok === null) res[p] = { ok: false, text: "pas de retour d'Upload-Post" };
            break;
          }
        }
      } catch (e) {
        console.error("spittinbot upload-post error", e);
        for (const p of viaUp) if (!res[p]?.ok) res[p] = fail(e);
      }
    }
    if (jobs.length) {
      await status(resultsText(all(), platforms));
      await Promise.all(jobs);
    }
    if (platforms.includes("youtube")) {
      const days = await ytDaysLeft().catch(() => null);
      if (days !== null && days < 2) warns.add("La connexion YouTube expire bientôt : tape /youtube pour la renouveler.");
    }

    const final: Partial<Record<PlatformKey, PlatformResult>> = all();
    const warnText = warns.size ? "\n\nℹ️ " + [...warns].join("\nℹ️ ") : "";
    const pasOk = platforms.filter((p) => !final[p]?.ok);
    const rates = platforms.filter((p) => final[p]?.ok === false);
    // déjà reprogrammée par Upload-Post, ou encore en cours : pas de bouton, sinon doublon
    const aRelancer = rates.filter((p) => !final[p]?.reporte);
    const footer = pasOk.length === 0
      ? "✅ Publié partout !"
      : rates.length
        ? "⚠️ Certaines plateformes ont échoué."
        : "⏳ Toujours en cours côté Upload-Post — vérifie ton tableau de bord.";
    await status(`${resultsText(final, platforms)}\n\n${footer}${warnText}`, aRelancer.length ? retry(aRelancer) : undefined);
  } catch (e) {
    console.error("spittinbot publish error", e);
    await status(`⚠️ Erreur : ${String((e as Error).message || e).slice(0, 300)}`, retry(platforms));
  }
}

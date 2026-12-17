import { looksLikeRtf, rtfToText } from "@/lib/rtf";

const TELEGRAM_API = "https://api.telegram.org";

function getToken(): string {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  return token;
}

export function getAllowedTelegramUserIds(): number[] {
  const raw = process.env.TELEGRAM_ALLOWED_USER_IDS || "";
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => Number(s))
    .filter((n) => Number.isFinite(n));
}

export function isTelegramUserAllowed(userId: number): boolean {
  const allowed = getAllowedTelegramUserIds();
  if (allowed.length === 0) return false;
  return allowed.includes(userId);
}

export function getAdminTelegramChatId(): number | null {
  const fromEnv = process.env.TELEGRAM_NOTIFY_CHAT_ID?.trim();
  if (fromEnv && Number.isFinite(Number(fromEnv))) return Number(fromEnv);
  const allowed = getAllowedTelegramUserIds();
  return allowed[0] ?? null;
}

export async function telegramSendMessage(
  chatId: number,
  text: string,
  extra?: Record<string, unknown>,
): Promise<{ messageId?: number }> {
  if (!chatId) return {};
  const token = getToken();
  const res = await fetch(`${TELEGRAM_API}/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
      ...extra,
    }),
  });
  const data = (await res.json()) as { ok?: boolean; description?: string; result?: { message_id?: number } };
  if (!res.ok || !data.ok) {
    console.error("telegramSendMessage failed", data.description || res.status);
  }
  return { messageId: data.result?.message_id };
}

export async function telegramSendPhoto(
  chatId: number,
  image: Buffer,
  caption?: string,
  extra?: {
    replyMarkup?: Record<string, unknown>;
  },
): Promise<{ messageId?: number }> {
  if (!chatId) return {};
  const token = getToken();
  const form = new FormData();
  form.append("chat_id", String(chatId));
  form.append(
    "photo",
    new Blob([new Uint8Array(image)], { type: "image/png" }),
    "creative.png",
  );
  if (caption) {
    form.append("caption", caption.slice(0, 1000));
  }
  if (extra?.replyMarkup) {
    form.append("reply_markup", JSON.stringify(extra.replyMarkup));
  }

  const res = await fetch(`${TELEGRAM_API}/bot${token}/sendPhoto`, {
    method: "POST",
    body: form,
  });
  const data = (await res.json()) as {
    ok?: boolean;
    description?: string;
    result?: { message_id?: number };
  };
  if (!res.ok || !data.ok) {
    console.error("telegramSendPhoto failed", data.description || res.status);
    return {};
  }
  return { messageId: data.result?.message_id };
}

export async function telegramAnswerCallbackQuery(
  callbackQueryId: string,
  text?: string,
): Promise<void> {
  const token = getToken();
  const res = await fetch(`${TELEGRAM_API}/bot${token}/answerCallbackQuery`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      callback_query_id: callbackQueryId,
      text: text?.slice(0, 200),
      show_alert: false,
    }),
  });
  const data = (await res.json()) as { ok?: boolean; description?: string };
  if (!res.ok || !data.ok) {
    console.error(
      "telegramAnswerCallbackQuery failed",
      data.description || res.status,
    );
  }
}

/** Supprime un message du bot (best effort : Telegram refuse au-delà de 48 h). */
export async function telegramDeleteMessage(chatId: number, messageId: number): Promise<boolean> {
  const res = await fetch(`${TELEGRAM_API}/bot${getToken()}/deleteMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, message_id: messageId }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
  if (!data.ok) console.error("telegramDeleteMessage failed", data.description || res.status);
  return Boolean(data.ok);
}

/** Retire les boutons d'un message du bot. */
export async function telegramRemoveButtons(chatId: number, messageId: number): Promise<void> {
  const res = await fetch(`${TELEGRAM_API}/bot${getToken()}/editMessageReplyMarkup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: [] } }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
  if (!data.ok) console.error("telegramRemoveButtons failed", data.description || res.status);
}

/** Réécrit le texte (et les boutons) d'un message déjà envoyé. Un texte inchangé compte comme réussi. */
export async function telegramEditMessageText(
  chatId: number,
  messageId: number,
  text: string,
  extra?: Record<string, unknown>,
): Promise<boolean> {
  const res = await fetch(`${TELEGRAM_API}/bot${getToken()}/editMessageText`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      message_id: messageId,
      text,
      disable_web_page_preview: true,
      ...extra,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
  if (data.ok || /not modified/i.test(data.description || "")) return true;
  console.error("telegramEditMessageText failed", data.description || res.status);
  return false;
}

export async function telegramGetFileUrl(fileId: string): Promise<string> {
  const token = getToken();
  const res = await fetch(
    `${TELEGRAM_API}/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`,
  );
  const data = (await res.json()) as {
    ok: boolean;
    result?: { file_path?: string };
    description?: string;
  };
  if (!data.ok || !data.result?.file_path) {
    throw new Error(data.description || "Impossible de récupérer le fichier Telegram");
  }
  return `${TELEGRAM_API}/file/bot${token}/${data.result.file_path}`;
}

async function downloadOnce(fileId: string): Promise<{ buffer: Buffer; mime: string }> {
  const url = await telegramGetFileUrl(fileId);
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error("Téléchargement image Telegram échoué");
  const mime = res.headers.get("content-type") || "image/jpeg";
  const buffer = Buffer.from(await res.arrayBuffer());
  return { buffer, mime };
}

/** Telegram renvoie parfois « Gateway Timeout » : on réessaie avant d'abandonner. */
export async function telegramDownloadFile(
  fileId: string,
): Promise<{ buffer: Buffer; mime: string }> {
  let last: unknown;
  for (let i = 0; i < 4; i++) {
    try {
      return await downloadOnce(fileId);
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 2_000 * (i + 1)));
    }
  }
  throw last instanceof Error ? last : new Error("Téléchargement image Telegram échoué");
}

const PROMPT_FILE_MAX_BYTES = 800_000;

export function isTelegramPromptDocument(doc?: {
  file_id?: string;
  mime_type?: string;
  file_name?: string;
  file_size?: number;
}): boolean {
  if (!doc?.file_id) return false;
  const name = (doc.file_name || "").toLowerCase();
  const mime = (doc.mime_type || "").toLowerCase();
  if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".rtf")) return true;
  return (
    mime === "text/plain" ||
    mime === "text/markdown" ||
    mime === "text/x-markdown" ||
    mime === "text/rtf" ||
    mime === "application/rtf"
  );
}

/** Lit un .txt / .md Telegram en UTF-8, ou le texte brut d'un .rtf (prompt d'enquête, précision). */
export async function telegramDownloadUtf8Text(input: {
  fileId: string;
  fileSize?: number;
}): Promise<string> {
  if (input.fileSize && input.fileSize > PROMPT_FILE_MAX_BYTES) {
    throw new Error(
      `Fichier trop lourd (${Math.round(input.fileSize / 1024)} Ko). Max ~800 Ko en .txt.`,
    );
  }
  const { buffer } = await telegramDownloadFile(input.fileId);
  if (buffer.length > PROMPT_FILE_MAX_BYTES) {
    throw new Error("Fichier trop lourd. Max ~800 Ko en .txt.");
  }
  if (buffer.includes(0)) {
    throw new Error("Ce fichier n’est pas du texte. Envoie un .txt (UTF-8).");
  }
  const raw = buffer.toString("utf8").replace(/^\uFEFF/, "");
  const text = (looksLikeRtf(raw) ? rtfToText(raw) : raw)
    .replace(/\r\n/g, "\n")
    .trim();
  if (!text) {
    throw new Error("Le fichier est vide.");
  }
  return text;
}

export type TelegramUpdate = {
  update_id: number;
  message?: {
    message_id: number;
    date: number;
    text?: string;
    caption?: string;
    chat: { id: number; type: string };
    reply_to_message?: { message_id: number };
    from?: {
      id: number;
      username?: string;
      first_name?: string;
      is_bot?: boolean;
    };
    photo?: Array<{
      file_id: string;
      width: number;
      height: number;
      file_size?: number;
    }>;
    document?: {
      file_id: string;
      mime_type?: string;
      file_name?: string;
      file_size?: number;
    };
    video?: {
      file_id: string;
      mime_type?: string;
      file_name?: string;
      file_size?: number;
      duration?: number;
      width?: number;
      height?: number;
    };
  };
  callback_query?: {
    id: string;
    data?: string;
    from: {
      id: number;
      username?: string;
      first_name?: string;
      is_bot?: boolean;
    };
    message?: {
      message_id: number;
      chat: { id: number; type: string };
    };
  };
};

export function pickLargestPhoto(
  photos: Array<{ file_id: string; width: number; height: number }>,
): string {
  const sorted = [...photos].sort((a, b) => b.width * b.height - a.width * a.height);
  return sorted[0].file_id;
}

export function veilleApprovalKeyboard(itemId: string) {
  return {
    inline_keyboard: [
      [
        { text: "✅ Publier", callback_data: `veille:ok:${itemId}` },
        { text: "❌ Refuser", callback_data: `veille:no:${itemId}` },
      ],
    ],
  };
}

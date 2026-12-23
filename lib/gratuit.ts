/**
 * Article gratuit tiré d'une enquête Rempart+ (décision du 22/12/2026).
 * Après la publication d'une enquête, la session Claude du VPS rédige un court article sur un
 * seul de ses faits (méthode article-gratuit). tools/gratuit/ready.mjs le contrôle, le dépose
 * dans AppSetting (`gratuit:<numéro de l'enquête>`) et l'envoie à l'éditeur avec deux boutons :
 * « Publier demain » et « Non ». Un cron du VPS (tools/gratuit/publish.mjs) appelle ensuite
 * /api/jobs/gratuit, qui publie sur le site seul, avec la photo de l'enquête,
 * ou celle que l'éditeur a choisie pour l'article.
 */
import { sendToClaude } from "@/lib/claude-job";
import { isArticleCategory } from "@/lib/categories";
import { withDossierBox } from "@/lib/gratuit-check";
import { getDossierCover, getDossierCoverAlt } from "@/lib/investigation-draft";
import { prisma } from "@/lib/prisma";
import { publishReadyArticlePipeline } from "@/lib/publish-pipeline";
import { finishReadyArticle, parseReadyArticle } from "@/lib/ready-article";
import { articlePublicUrl } from "@/lib/article-url";
import {
  getAdminTelegramChatId,
  telegramAnswerCallbackQuery,
  telegramEditMessageText,
  telegramRemoveButtons,
  telegramSendMessage,
} from "@/lib/telegram";

export type Gratuit = {
  dossier: number;
  title: string;
  text: string;
  query?: string;
  category?: string;
  /** Légende, seulement pour les anciennes enquêtes dont la photo n'en a pas. */
  caption?: string;
  status: "pending" | "scheduled" | "rejected" | "publishing" | "published";
  createdAt: string;
  publishAt?: string;
  startedAt?: string;
  url?: string;
};

const PREFIX = "gratuit:";
const PUBLISH_HOUR = 11;
/** Une publication sans nouvelle depuis ce délai a été coupée. */
const STUCK_MS = 20 * 60 * 1000;
const COPY_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

const key = (dossier: number) => `${PREFIX}${dossier}`;

/**
 * Photo choisie par l'éditeur pour cet article, à la place de celle de l'enquête : clé
 * `gratuit-photo:<enquête>`, JSON { mime, data (base64), caption }.
 */
async function getOwnPhoto(dossier: number) {
  const row = await prisma.appSetting.findUnique({ where: { key: `gratuit-photo:${dossier}` } });
  if (!row) return null;
  const { mime, data, caption } = JSON.parse(row.value) as { mime: string; data: string; caption: string };
  if (!mime || !data || !caption) throw new Error("la photo choisie pour cet article est incomplète");
  return { cover: { buffer: Buffer.from(data, "base64"), mime }, caption };
}

type Row = { item: Gratuit; raw: string };

async function load(dossier: number): Promise<Row | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: key(dossier) } });
  if (!row) return null;
  try {
    return { item: JSON.parse(row.value) as Gratuit, raw: row.value };
  } catch {
    return null;
  }
}

/** N'écrit que si rien n'a bougé entre-temps (double appui, deux crons). */
async function replace(row: Row, next: Gratuit): Promise<boolean> {
  const { count } = await prisma.appSetting.updateMany({
    where: { key: key(row.item.dossier), value: row.raw },
    data: { value: JSON.stringify(next) },
  });
  return count === 1;
}

/** Demain à 11 h, heure de Paris, été comme hiver. */
export function tomorrowAtEleven(now = new Date()): Date {
  const parisDay = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const next = new Date(`${parisDay(now)}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const day = next.toISOString().slice(0, 10);
  for (const utcHour of [PUBLISH_HOUR - 2, PUBLISH_HOUR - 1]) {
    const at = new Date(`${day}T${String(utcHour).padStart(2, "0")}:00:00Z`);
    const hour = at.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", hour12: false });
    if (parseInt(hour, 10) === PUBLISH_HOUR) return at;
  }
  return new Date(`${day}T10:00:00Z`);
}

/** Même texte et mêmes boutons que tools/gratuit/ready.mjs : changer les deux ensemble. */
export function gratuitKeyboard(dossier: number, status: "pending" | "scheduled") {
  return {
    inline_keyboard: [
      status === "pending"
        ? [
            { text: "📅 Publier demain", callback_data: `${PREFIX}go:${dossier}` },
            { text: "✖️ Non", callback_data: `${PREFIX}no:${dossier}` },
          ]
        : [{ text: "↩️ Annuler", callback_data: `${PREFIX}stop:${dossier}` }],
    ],
  };
}

export function gratuitMessage(dossier: number): string {
  return [
    `[REMPART gratuit ${dossier}]`,
    `L'enquête /dossiers/${dossier} est en ligne. Écris l'article gratuit qui en reprend un seul fait.`,
    "",
    "Lis et applique `.claude/skills/article-gratuit/SKILL.md`.",
  ].join("\n");
}

/** Demande l'article à la session Claude, une seule fois par enquête. */
export async function requestGratuit(dossier: number): Promise<void> {
  if (await load(dossier)) return;
  await sendToClaude(gratuitMessage(dossier));
}

/** Boutons `gratuit:go|no|stop:<enquête>`. Renvoie false si ce n'est pas un article gratuit. */
export async function handleGratuitCallback(
  data: string,
  chatId: number,
  callbackId: string,
  messageId?: number,
): Promise<boolean> {
  const m = data.match(/^gratuit:(go|no|stop):(\d{1,6})$/);
  if (!m) return false;
  const action = m[1]!;
  const row = await load(Number(m[2]));
  if (!row) {
    await telegramAnswerCallbackQuery(callbackId, "Article introuvable");
    return true;
  }
  const { item } = row;
  const expected = action === "stop" ? "scheduled" : "pending";
  if (item.status !== expected) {
    const done = {
      pending: "Rien n'est programmé",
      scheduled: "Déjà programmé",
      rejected: "Déjà écarté",
      publishing: "Publication en cours",
      published: "Déjà publié",
    }[item.status];
    await telegramAnswerCallbackQuery(callbackId, done);
    return true;
  }

  const next: Gratuit =
    action === "go"
      ? { ...item, status: "scheduled", publishAt: tomorrowAtEleven().toISOString() }
      : action === "no"
        ? { ...item, status: "rejected" }
        : { ...item, status: "pending", publishAt: undefined };
  if (!(await replace(row, next))) {
    await telegramAnswerCallbackQuery(callbackId, "Réessaie dans un instant");
    return true;
  }

  if (action === "no") {
    await telegramAnswerCallbackQuery(callbackId, "Article écarté");
    if (messageId) await telegramEditMessageText(chatId, messageId, `✖️ Écarté : ${item.title}`);
    return true;
  }
  const scheduled = next.status === "scheduled";
  await telegramAnswerCallbackQuery(callbackId, scheduled ? "Programmé demain à 11 h" : "Programmation annulée");
  if (messageId) {
    const text = scheduled
      ? `📅 Programmé ${formatDay(next.publishAt!)} à 11 h, sur le site seul : ${item.title}`
      : `🆓 En attente de ta décision : ${item.title}`;
    await telegramEditMessageText(chatId, messageId, text, {
      reply_markup: gratuitKeyboard(item.dossier, scheduled ? "scheduled" : "pending"),
    });
  }
  return true;
}

function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

/** Publie les articles programmés dont l'heure est passée. `dryRun` contrôle tout sans publier. */
export async function publishDueGratuits(input: { dryRun?: boolean; now?: Date } = {}): Promise<string[]> {
  const now = (input.now ?? new Date()).getTime();
  const rows = await prisma.appSetting.findMany({
    where: { key: { startsWith: PREFIX } },
    select: { value: true },
  });
  const report: string[] = [];
  for (const { value } of rows) {
    let item: Gratuit;
    try {
      item = JSON.parse(value) as Gratuit;
    } catch {
      continue;
    }
    const due = item.status === "scheduled" && Date.parse(item.publishAt || "") <= now;
    const stuck = item.status === "publishing" && now - Date.parse(item.startedAt || "") > STUCK_MS;
    // En répétition, un article programmé est contrôlé sans attendre son heure.
    const rehearsal = Boolean(input.dryRun) && item.status === "scheduled";
    if (due || stuck || rehearsal) report.push(await publishOne({ item, raw: value }, Boolean(input.dryRun)));
  }
  return report;
}

/**
 * Prévient l'éditeur, en réessayant si Telegram ne répond pas. N'échoue jamais : un message
 * perdu ne dit rien de la publication (faux échec du 23/12/2026).
 */
async function tellEditor(text: string, extra?: Record<string, unknown>): Promise<void> {
  const chat = getAdminTelegramChatId();
  if (!chat) return;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await telegramSendMessage(chat, text, extra);
      return;
    } catch (err) {
      console.error(`article gratuit, message Telegram, essai ${attempt}`, err);
      if (attempt < 3) await new Promise((r) => setTimeout(r, attempt * 2000));
    }
  }
}

/** Article déjà enregistré sous ce titre ces derniers jours. */
async function findCopy(title: string): Promise<number | null> {
  const copy = await prisma.article.findFirst({
    where: { title, publishedAt: { gte: new Date(Date.now() - COPY_WINDOW_MS) } },
    select: { publicId: true },
  });
  return copy?.publicId ?? null;
}

async function publishOne(row: Row, dryRun: boolean): Promise<string> {
  const { item } = row;
  const started: Gratuit = { ...item, status: "publishing", startedAt: new Date().toISOString() };
  const claimed: Row = { item: started, raw: JSON.stringify(started) };
  if (!dryRun && !(await replace(row, started))) return `${item.dossier} : déjà pris en charge`;

  let url: string;
  let title = item.title;
  try {
    const dossier = await prisma.specialDossier.findFirst({
      where: { publicId: item.dossier, publishedAt: { not: null } },
      select: { id: true, publicId: true, title: true, coverImageUrl: true },
    });
    if (!dossier) throw new Error("l'enquête n'est plus en ligne");
    const ready = withDossierBox(parseReadyArticle(item.text), dossier);
    const { finished, issues } = finishReadyArticle(ready);
    if (issues.length) throw new Error(issues.join(" ; "));

    title = finished.title;

    // Reprise après une coupure : l'article a pu être enregistré juste avant.
    const copy = await findCopy(title);
    const own = await getOwnPhoto(item.dossier);
    const cover = own?.cover ?? (await getDossierCover(dossier.id));
    const coverCaption = own?.caption ?? ((await getDossierCoverAlt(dossier.id)) || item.caption);
    if (!cover && !dossier.coverImageUrl) throw new Error("l'enquête n'a pas de photo");
    if (dryRun) return `${item.dossier} : prêt, « ${finished.title} », photo ${cover ? "enregistrée" : "par adresse"}, légende « ${coverCaption ?? ""} »`;

    url = copy
      ? articlePublicUrl(copy)
      : (
          await publishReadyArticlePipeline({
            ready,
            headline: ready.title,
            // Image Facebook vide : la chaîne publie sur le site seulement.
            image: { buffer: Buffer.alloc(0), mime: "image/jpeg" },
            coverImage: cover ?? undefined,
            coverImageUrl: cover ? undefined : dossier.coverImageUrl!,
            coverCaption,
            category: item.category && isArticleCategory(item.category) ? item.category : undefined,
          })
        ).article.url;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    if (dryRun) return `${item.dossier} : refusé, ${reason}`;
    console.error("article gratuit", item.dossier, err);
    // Panne survenue après l'enregistrement : l'article est en ligne, ce n'est pas un échec.
    const saved = await findCopy(title);
    if (!saved) {
      await replace(claimed, { ...started, status: "pending", publishAt: undefined, startedAt: undefined });
      await tellEditor(`❌ Article gratuit non publié : ${item.title}\n${reason}\n\nTu peux le reprogrammer.`, {
        reply_markup: gratuitKeyboard(item.dossier, "pending"),
      });
      return `${item.dossier} : échec, ${reason}`;
    }
    url = articlePublicUrl(saved);
  }

  await replace(claimed, { ...started, status: "published", url });
  await tellEditor(`✅ Article gratuit publié sur le site : ${title}\n${url}`);
  return `${item.dossier} : publié, ${url}`;
}

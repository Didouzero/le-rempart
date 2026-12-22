/** Récupère une vidéo reçue par @spittinbot, quelle que soit sa taille. */
import { downloadBotMessageMedia } from "@/lib/spittinbot/mtproto";

const TG = "https://api.telegram.org";
const BOT_API_FILE_LIMIT = 20 * 1024 * 1024;

export type VideoRef = { messageId: number; fileId: string; fileSize?: number };

export async function downloadTelegramVideo(v: VideoRef): Promise<Buffer> {
  if ((v.fileSize ?? Infinity) <= BOT_API_FILE_LIMIT) {
    const bot = `bot${process.env.SPITTIN_BOT_TOKEN}`;
    try {
      const info = (await (await fetch(`${TG}/${bot}/getFile?file_id=${encodeURIComponent(v.fileId)}`, { cache: "no-store" })).json()) as {
        result?: { file_path?: string };
      };
      if (info.result?.file_path) {
        const res = await fetch(`${TG}/file/${bot}/${info.result.file_path}`, { cache: "no-store" });
        if (res.ok) return Buffer.from(await res.arrayBuffer());
      }
    } catch {
      console.error("spittinbot getFile error"); // sans le détail : l'adresse contient la clé du bot
    }
  }
  return downloadBotMessageMedia(v.messageId);
}

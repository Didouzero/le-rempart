import { NextRequest, NextResponse } from "next/server";
import { notify } from "@/lib/spittinbot/bot";
import { ytCheckState, ytConfigured, ytConnect } from "@/lib/spittinbot/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const page = (text: string, status = 200) =>
  new NextResponse(
    `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Spittinbot</title><body style="font:18px system-ui;padding:2rem">${text}</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" } },
  );

/** Retour de Google après « /youtube » dans Telegram. Le détail s'affiche dans la conversation, pas ici. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const chatId = ytConfigured() ? ytCheckState(q.get("state") ?? "") : null;
  if (!chatId) return page("Lien expiré ou invalide. Retape /youtube dans Telegram.", 400);
  const code = q.get("code");
  if (!code) {
    await notify(chatId, "❌ Connexion YouTube annulée. Retape /youtube pour recommencer.");
    return page("Connexion annulée.");
  }
  try {
    const name = await ytConnect(code);
    await notify(chatId, `✅ YouTube connecté : ${name}. Tes prochaines vidéos partiront aussi sur YouTube, sans passer par Upload-Post.`);
    return page("✅ C'est connecté, tu peux revenir sur Telegram.");
  } catch (e) {
    console.error("spittinbot youtube connect error", e);
    await notify(chatId, `❌ YouTube pas connecté : ${String((e as Error).message || e).slice(0, 300)}. Retape /youtube pour recommencer.`);
    return page("La connexion a échoué, regarde le message dans Telegram.", 400);
  }
}

import { NextRequest, NextResponse } from "next/server";
import { notify } from "@/lib/spittinbot/bot";
import { igCheckState, igConfigured, igConnect } from "@/lib/spittinbot/instagram";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const page = (text: string, status = 200) =>
  new NextResponse(
    `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Spittinbot</title><body style="font:18px system-ui;padding:2rem">${text}</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" } },
  );

/** Retour d'Instagram après « /instagram » dans Telegram. Le détail s'affiche dans la conversation, pas ici. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const chatId = igConfigured() ? igCheckState(q.get("state") ?? "") : null;
  if (!chatId) return page("Lien expiré ou invalide. Retape /instagram dans Telegram.", 400);
  const code = q.get("code");
  if (!code) {
    await notify(chatId, "❌ Connexion Instagram annulée. Retape /instagram pour recommencer.");
    return page("Connexion annulée.");
  }
  try {
    const name = await igConnect(code);
    await notify(chatId, `✅ Instagram connecté : @${name}. Tes prochaines vidéos partiront sur ce compte sans passer par Upload-Post.\n\nCe n'est pas le bon compte ? Retape /instagram avant d'envoyer une vidéo.`);
    return page("✅ C'est connecté, tu peux revenir sur Telegram.");
  } catch (e) {
    const msg = String((e as Error).message || e).slice(0, 300);
    console.error("spittinbot instagram connect error", msg);
    await notify(chatId, `❌ Instagram pas connecté : ${msg}. Retape /instagram pour recommencer.`);
    return page("La connexion a échoué, regarde le message dans Telegram.", 400);
  }
}

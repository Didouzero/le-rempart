import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CANCEL_COMMENT_MAX,
  CANCEL_REASONS,
  type CancelReason,
} from "@/lib/cancel-reasons";
import { getPlusEmail, verifyPlusCancelToken } from "@/lib/membership";
import { getAdminTelegramChatId, telegramSendMessage } from "@/lib/telegram";

export const runtime = "nodejs";

const bodySchema = z.object({
  token: z.string().max(1000).optional(),
  reason: z.enum(Object.keys(CANCEL_REASONS) as [CancelReason, ...CancelReason[]]),
  comment: z.string().trim().max(CANCEL_COMMENT_MAX).optional(),
});

/** Motif de départ, facultatif. L'adresse de l'abonné n'est jamais transmise à Telegram. */
export async function POST(req: Request) {
  const json: unknown = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const { token, reason, comment } = parsed.data;
  const email = token ? verifyPlusCancelToken(token) : await getPlusEmail();
  if (!email) {
    return NextResponse.json({ error: "Lien expiré." }, { status: 401 });
  }

  try {
    const chatId = getAdminTelegramChatId();
    if (!chatId) throw new Error("chat Telegram absent");
    const { messageId } = await telegramSendMessage(
      chatId,
      `💬 Rempart+ : un abonné explique son départ\n\n${CANCEL_REASONS[reason]}${comment ? `\n« ${comment} »` : ""}`,
    );
    if (!messageId) throw new Error("message non remis");
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("plus cancel reason", err);
    return NextResponse.json(
      { error: "Envoi impossible pour le moment. Votre résiliation, elle, est bien enregistrée." },
      { status: 503 },
    );
  }
}

import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { isArticleCategory } from "@/lib/categories";
import { publishReadyArticlePipeline, telegramNotifier } from "@/lib/publish-pipeline";
import { finishReadyArticle, parseReadyArticle } from "@/lib/ready-article";
import { getAdminTelegramChatId } from "@/lib/telegram";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Publication « site seul » depuis le Mac de l'éditeur (scripts/publish-site.ts) : un article
 * rédigé en séance avec Claude, sa photo et sa légende. Même chaîne que le bot Telegram en
 * mode site seul : rien ne part sur Facebook ni sur X.
 */
function tokenOk(header: string | null): boolean {
  const bot = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!bot || !header) return false;
  const expected = createHash("sha256").update(`rempart-mac-publish:${bot}`).digest("hex");
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Body = {
  text?: string;
  caption?: string;
  category?: string;
  image?: { base64?: string; mime?: string };
  dryRun?: boolean;
};

export async function POST(req: Request) {
  if (!tokenOk(req.headers.get("x-rempart-mac-token"))) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as Body | null;
  const text = body?.text?.trim() || "";
  if (!text) return NextResponse.json({ error: "Texte manquant" }, { status: 400 });

  const ready = parseReadyArticle(text);
  const { issues } = finishReadyArticle(ready);
  if (issues.length) {
    return NextResponse.json({ error: `Texte à corriger : ${issues.join(" ; ")}` }, { status: 422 });
  }
  const caption = body?.caption?.trim() || "";
  if (!caption) return NextResponse.json({ error: "Légende de la photo manquante" }, { status: 400 });
  const image = body?.image?.base64 ? Buffer.from(body.image.base64, "base64") : null;
  if (!image || image.length < 1000) {
    return NextResponse.json({ error: "Photo manquante ou illisible" }, { status: 400 });
  }
  const mime = body?.image?.mime || "image/jpeg";
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) {
    return NextResponse.json({ error: "Photo attendue en JPEG, PNG ou WebP" }, { status: 400 });
  }
  const category = body?.category && isArticleCategory(body.category) ? body.category : undefined;
  if (body?.dryRun) {
    return NextResponse.json({ ok: true, dryRun: true, title: ready.title, category: category ?? "automatique" });
  }

  const chat = getAdminTelegramChatId();
  try {
    const result = await publishReadyArticlePipeline({
      ready,
      headline: ready.title,
      // Image Facebook vide : la chaîne publie sur le site seulement.
      image: { buffer: Buffer.alloc(0), mime: "image/jpeg" },
      coverImage: { buffer: image, mime },
      coverCaption: caption,
      category,
      notify: chat ? telegramNotifier(chat) : undefined,
    });
    return NextResponse.json({ ok: true, url: result.article.url, title: result.article.title });
  } catch (err) {
    console.error("publication site seul (Mac)", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}

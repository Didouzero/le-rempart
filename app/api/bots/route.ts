import { NextResponse } from "next/server";
import { isAiBot } from "@/lib/ai-bots";
import { landingKey, recordBotHit } from "@/lib/audience";

/**
 * Appelé par le middleware, en tâche de fond, quand un robot de moteur ou d'IA demande une page.
 * Une seule ligne de compteur par robot et par jour ; rien n'est gardé sur la requête.
 */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!secret || req.headers.get("x-bot-key") !== secret) {
    return new NextResponse(null, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { b?: unknown; p?: unknown } | null;
  if (!isAiBot(body?.b)) return new NextResponse(null, { status: 400 });
  const page =
    body.b.endsWith("-User") && typeof body.p === "string" && body.p.length < 300 ? landingKey(body.p) : null;
  try {
    await recordBotHit(body.b, page);
  } catch (err) {
    console.error("bots", err);
  }
  return new NextResponse(null, { status: 204 });
}

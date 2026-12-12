import { NextResponse } from "next/server";
import { AUDIENCE_EVENTS, classifySource, landingKey, recordEvent, recordPageView, type AudienceEvent } from "@/lib/audience";

const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|python|curl|wget/i;

/**
 * Une page vue, envoyée par le navigateur. Rien n'est gardé sur le visiteur :
 * le référent sert seulement à classer la visite (Google, Facebook…), puis il est jeté.
 */
export async function POST(req: Request) {
  if (BOT.test(req.headers.get("user-agent") || "")) {
    return new NextResponse(null, { status: 204 });
  }
  const body = (await req.json().catch(() => null)) as
    | { n?: unknown; r?: unknown; u?: unknown; e?: unknown; p?: unknown }
    | null;
  if (typeof body?.e === "string") {
    if ((AUDIENCE_EVENTS as readonly string[]).includes(body.e)) {
      await recordEvent(body.e as AudienceEvent).catch((err) => console.error("audience event", err));
    }
    return new NextResponse(null, { status: 204 });
  }
  const isNewVisit = body?.n === 1;
  const referrer = typeof body?.r === "string" ? body.r.slice(0, 300) : "";
  const utm = typeof body?.u === "string" ? body.u.slice(0, 50) : "";
  const landing = isNewVisit && typeof body?.p === "string" ? landingKey(body.p.slice(0, 200)) : null;
  try {
    await recordPageView(isNewVisit ? classifySource(referrer, utm) : null, landing);
  } catch (err) {
    console.error("audience", err);
  }
  return new NextResponse(null, { status: 204 });
}

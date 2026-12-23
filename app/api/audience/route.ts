import { NextResponse } from "next/server";
import {
  AUDIENCE_EVENTS,
  NUDGE_VARIANTS,
  classifySource,
  isAudienceSource,
  landingKey,
  recordEvent,
  recordPageView,
  type AudienceEvent,
} from "@/lib/audience";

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
    | { n?: unknown; r?: unknown; u?: unknown; e?: unknown; p?: unknown; s?: unknown; d?: unknown; i?: unknown; v?: unknown }
    | null;
  if (typeof body?.e === "string") {
    if ((AUDIENCE_EVENTS as readonly string[]).includes(body.e)) {
      const dossierId = Number.isInteger(body.i) && Number(body.i) > 0 && Number(body.i) < 10_000 ? Number(body.i) : undefined;
      const variant = NUDGE_VARIANTS.find((v) => v === body.v);
      await recordEvent(body.e as AudienceEvent, dossierId, variant).catch((err) => console.error("audience event", err));
    }
    return new NextResponse(null, { status: 204 });
  }
  const isNewVisit = body?.n === 1;
  const referrer = typeof body?.r === "string" ? body.r.slice(0, 300) : "";
  const utm = typeof body?.u === "string" ? body.u.slice(0, 50) : "";
  const landing = isNewVisit && typeof body?.p === "string" ? landingKey(body.p.slice(0, 200)) : null;
  const source = isNewVisit ? classifySource(referrer, utm) : null;
  try {
    await recordPageView(source, landing, {
      visitSource: isAudienceSource(body?.s) ? body.s : null,
      deep: body?.d === 1,
    });
  } catch (err) {
    console.error("audience", err);
  }
  // La provenance est renvoyée au navigateur, qui la rappelle aux pages suivantes de la visite.
  return source ? NextResponse.json({ s: source }) : new NextResponse(null, { status: 204 });
}

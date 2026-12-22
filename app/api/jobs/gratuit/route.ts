import { NextResponse } from "next/server";
import { isChannelRequest } from "@/lib/channel-auth";
import { publishDueGratuits } from "@/lib/gratuit";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Appelé par le cron du VPS (tools/gratuit/publish.mjs) quand un article gratuit est à publier. */
export async function POST(req: Request) {
  if (!isChannelRequest(req.headers)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { dryRun?: boolean } | null;
  const report = await publishDueGratuits({ dryRun: body?.dryRun === true });
  return NextResponse.json({ ok: true, report });
}

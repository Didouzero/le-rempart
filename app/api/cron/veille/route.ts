import { NextRequest, NextResponse } from "next/server";
import { runVeilleCycle } from "@/lib/veille/run";

export const runtime = "nodejs";
export const maxDuration = 300;

function authorize(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const header = request.headers.get("authorization") || "";
  if (header === `Bearer ${secret}`) return true;
  const q = request.nextUrl.searchParams.get("secret");
  return q === secret;
}

async function handle(request: NextRequest) {
  if (!authorize(request)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  // Newsletter du matin que Claude n'aurait pas rendue : elle part avec les chapôs du site.
  try {
    const { sendLateNewsletter } = await import("@/lib/newsletter-job");
    const late = await sendLateNewsletter();
    if (late) console.info("veille cron: newsletter de repli", late);
  } catch (err) {
    console.error("veille cron: newsletter de repli", err);
  }

  // Rempart+ : statut et fin de période relus chez Stripe, même si un webhook s'est perdu.
  try {
    const { syncAllMemberships } = await import("@/lib/membership-sync");
    const sync = await syncAllMemberships();
    if (sync.changed || sync.errors) console.info("veille cron: abonnements Rempart+", sync);
  } catch (err) {
    console.error("veille cron: abonnements Rempart+", err);
  }

  try {
    const { maybeRemindInvestigation } = await import(
      "@/lib/investigation-reminder"
    );
    await maybeRemindInvestigation();
  } catch (err) {
    console.error("veille cron: rappel enquête", err);
  }

  try {
    const { resumeStuckInvestigationJobs } = await import(
      "@/lib/investigation-job"
    );
    const resumed = await resumeStuckInvestigationJobs();
    if (resumed > 0) console.info("veille cron: enquêtes relancées", resumed);
  } catch (err) {
    console.error("veille cron: reprise enquêtes", err);
  }

  // force=1 : saute seulement le check horaire (jamais la validation Telegram)
  const force =
    request.nextUrl.searchParams.get("force") === "1" ||
    request.nextUrl.searchParams.get("force") === "true";

  try {
    const result = await runVeilleCycle({ force });
    // Garde-fou : le cron ne doit JAMAIS publier directement
    if (
      result.ok &&
      result.message === "Publié" &&
      !result.pendingId
    ) {
      console.error("CRON SAFETY: unexpected direct publish blocked path", result);
      return NextResponse.json(
        {
          ok: false,
          message:
            "Sécurité : publication directe interdite. Validation Telegram obligatoire.",
        },
        { status: 500 },
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("cron veille failed", err);
    return NextResponse.json(
      {
        ok: false,
        message: err instanceof Error ? err.message : "échec",
      },
      { status: 500 },
    );
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}

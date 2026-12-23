import { NextRequest, NextResponse } from "next/server";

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

/**
 * Tâche du matin. Le nom vient de l'ancienne veille, retirée le 23/12/2026 : il reste la
 * newsletter de repli, les abonnements Rempart+ et le rappel des enquêtes.
 */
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

  return NextResponse.json({ ok: true });
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}

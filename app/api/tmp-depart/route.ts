import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe";

/** Temporaire (22/12/2026) : un mot aux abonnés Rempart+ ayant déjà résilié. À retirer après envoi. */
export const runtime = "nodejs";

const PARAGRAPHS = [
  "Bonjour,",
  "Vous avez récemment résilié votre abonnement à Rempart+, et je respecte tout à fait votre choix. Votre accès reste ouvert jusqu'à la fin de la période payée.",
  "Une seule question, pour nous améliorer : qu'est-ce qui vous a décidé à partir ? Une ligne suffit, en répondant à cet e-mail.",
  "Merci d'avoir soutenu Le Rempart.",
];

function authorized(header: string | null): boolean {
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!secret || secret.length < 24) return false;
  const a = Buffer.from((header || "").replace(/^Bearer\s+/i, ""));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!authorized(req.headers.get("authorization"))) {
    return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  }
  const { send } = (await req.json().catch(() => ({}))) as { send?: boolean };
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return NextResponse.json({ error: "RESEND_API_KEY manquant" }, { status: 503 });
  const from = process.env.NEWSLETTER_FROM?.trim() || "Le Rempart <contact@le-rempart.org>";

  const subs = (await getStripe().subscriptions.list({ status: "active", limit: 100 })).data.filter(
    (s) => s.cancel_at_period_end && s.metadata?.product === "rempart_plus" && s.metadata.email,
  );
  if (subs.length !== 2) {
    return NextResponse.json({ error: "nombre inattendu", count: subs.length }, { status: 409 });
  }
  if (!send) return NextResponse.json({ from, subscriptions: subs.map((s) => s.id) });

  const results = [];
  for (const s of subs) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `depart-${s.id}`,
      },
      body: JSON.stringify({
        from,
        to: [s.metadata.email],
        reply_to: "contact@le-rempart.org",
        subject: "Une question sur votre départ de Rempart+",
        text: PARAGRAPHS.join("\n\n"),
        html: PARAGRAPHS.map((p) => `<p>${p}</p>`).join(""),
      }),
    });
    results.push({ subscription: s.id, status: res.status, detail: await res.json().catch(() => null) });
    await new Promise((r) => setTimeout(r, 700));
  }
  return NextResponse.json({ results });
}

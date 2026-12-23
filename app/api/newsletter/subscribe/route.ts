import { NextResponse } from "next/server";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { recordNewsletterSignup } from "@/lib/audience";
import { prisma } from "@/lib/prisma";
import { welcomeEmail } from "@/lib/welcome-email";

export const runtime = "nodejs";

const bodySchema = z.object({
  email: z.string().email().max(200),
  source: z.string().max(80).optional(),
});

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Adresse e-mail invalide." },
      { status: 400 },
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const source = parsed.data.source?.trim() || "article";

  try {
    const before = await prisma.newsletterSubscriber.findUnique({
      where: { email },
      select: { unsubscribedAt: true },
    });
    await prisma.newsletterSubscriber.upsert({
      where: { email },
      create: {
        email,
        source,
        confirmedAt: new Date(),
      },
      update: {
        unsubscribedAt: null,
        source,
        confirmedAt: new Date(),
      },
    });
    // Compté seulement pour une vraie inscription (nouvelle ou réinscription).
    if (!before || before.unsubscribedAt) {
      await recordNewsletterSignup(source).catch((err) => console.error("newsletter count", err));
    }
  } catch (err) {
    console.error("newsletter subscribe", err);
    return NextResponse.json(
      { error: "Inscription temporairement indisponible." },
      { status: 503 },
    );
  }

  const mailed = await sendEmail({ to: email, ...(await welcomeEmail()) });

  if (!mailed.ok) {
    console.error("newsletter welcome mail failed", mailed.error);
  }

  return NextResponse.json({
    ok: true,
    emailed: mailed.ok,
    ...(mailed.ok ? {} : { emailError: mailed.error || "envoi impossible" }),
  });
}

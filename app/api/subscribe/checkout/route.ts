import { NextResponse } from "next/server";
import { z } from "zod";
import { absoluteUrl } from "@/lib/seo";
import { getStripe } from "@/lib/stripe";
import { REMPART_PLUS_PRICE_CENTS } from "@/lib/membership";
import { originMetadata, visitOrigin } from "@/lib/visit-origin";

export const runtime = "nodejs";

/** Page de paiement Stripe aux couleurs du site : fond noir, bouton orange, même police. */
const CHECKOUT_BRANDING = {
  display_name: "Le Rempart",
  background_color: "#0a0a0a",
  button_color: "#ffbd59",
  border_style: "rounded" as const,
  font_family: "source_sans_pro" as const,
  logo: { type: "url" as const, url: absoluteUrl("/logo-wordmark.png") },
  icon: { type: "url" as const, url: absoluteUrl("/icons/icon-512.png") },
};

const bodySchema = z.object({
  email: z.string().email().max(200),
  dossierId: z.number().int().positive().max(99999).optional(),
  visit: z
    .object({
      previousPath: z.string().max(300).nullish(),
      landing: z.string().max(300).nullish(),
      referrer: z.string().max(500).nullish(),
      utmSource: z.string().max(60).nullish(),
    })
    .nullish(),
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
    return NextResponse.json({ error: "E-mail invalide" }, { status: 400 });
  }

  const email = parsed.data.email.trim().toLowerCase();
  const priceId = process.env.STRIPE_REMPART_PLUS_PRICE_ID?.trim();
  const origin = originMetadata(visitOrigin(parsed.data.visit));

  try {
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer_email: email,
      success_url: `${absoluteUrl("/api/subscribe/activate")}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${absoluteUrl("/s-abonner")}?canceled=1${parsed.data.dossierId ? `&enquete=${parsed.data.dossierId}` : ""}`,
      allow_promotion_codes: true,
      locale: "fr",
      branding_settings: CHECKOUT_BRANDING,
      // Retirés à la demande de l'éditeur (Stripe refuse « link » dans cette liste : il se masque à part).
      excluded_payment_method_types: ["amazon_pay", "satispay"],
      wallet_options: { link: { display: "never" } },
      line_items: priceId
        ? [{ price: priceId, quantity: 1 }]
        : [
            {
              quantity: 1,
              price_data: {
                currency: "eur",
                unit_amount: REMPART_PLUS_PRICE_CENTS,
                recurring: { interval: "month" },
                product_data: {
                  name: "Rempart+",
                  description:
                    "Brief approfondi et dossiers exclusifs",
                },
              },
            },
          ],
      metadata: {
        product: "rempart_plus",
        email,
        ...origin,
      },
      subscription_data: {
        metadata: { product: "rempart_plus", email, ...origin },
      },
    });

    if (!session.url) {
      return NextResponse.json(
        { error: "Session Stripe sans URL" },
        { status: 500 },
      );
    }
    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("subscribe checkout", err);
    return NextResponse.json(
      { error: "Échec création session Stripe" },
      { status: 500 },
    );
  }
}

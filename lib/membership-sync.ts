/**
 * État des abonnements Rempart+ tenu à jour depuis Stripe : statut, client, fin de période.
 * Le webhook Stripe le fait en temps réel ; à l'échéance, `refreshLapsedMembership` relit
 * l'abonnement avant de fermer l'accès ; le cron quotidien repasse sur tous les
 * abonnements, pour qu'une résiliation ou un impayé soit pris en compte même si un
 * webhook se perd (28/11 et 2/12/2026 : aucun webhook reçu, fiches restées « actives »
 * sans fin de période).
 */
import type Stripe from "stripe";
import type { MembershipStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getStripe, isStripeConfigured, subscriptionPeriodEnd } from "@/lib/stripe";
import { originFromMetadata } from "@/lib/visit-origin";

function statusOf(sub: Stripe.Subscription): MembershipStatus {
  switch (sub.status) {
    case "active":
    case "trialing":
      return "active";
    case "past_due":
      return "past_due";
    case "canceled":
    case "unpaid":
    case "incomplete_expired":
      return "canceled";
    default:
      return "incomplete";
  }
}

/** Enregistre un abonnement Stripe ; l'origine n'est posée qu'une fois. */
export async function upsertMembershipFromSubscription(
  sub: Stripe.Subscription,
  emailHint?: string | null,
  extraMetadata?: Record<string, string> | null,
): Promise<void> {
  const email =
    emailHint?.trim().toLowerCase() ||
    (typeof sub.metadata?.email === "string" ? sub.metadata.email.trim().toLowerCase() : "");
  if (!email) return;

  const fields = {
    status: statusOf(sub),
    stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer?.id,
    stripeSubscriptionId: sub.id,
    currentPeriodEnd: subscriptionPeriodEnd(sub),
  };
  const origin = originFromMetadata({ ...(sub.metadata || {}), ...(extraMetadata || {}) });

  const existing = await prisma.membership.findUnique({
    where: { email },
    select: { originSource: true },
  });
  if (!existing) {
    await prisma.membership.create({ data: { email, ...fields, ...origin } });
    return;
  }
  await prisma.membership.update({
    where: { email },
    data: { ...fields, ...(existing.originSource ? {} : origin) },
  });
}

/**
 * Période terminée d'après le site : Stripe dit si l'abonnement a été renouvelé, au cas où
 * son webhook se serait perdu. La fiche est mise à jour dans les deux sens : un abonné
 * résilié passe en « canceled » et n'est plus relu ensuite.
 * Stripe injoignable : false, l'accès reste fermé jusqu'à la visite suivante.
 */
export async function refreshLapsedMembership(
  email: string,
  stripeSubscriptionId: string | null,
): Promise<boolean> {
  if (!stripeSubscriptionId || !isStripeConfigured()) return false;
  try {
    const sub = await getStripe().subscriptions.retrieve(
      stripeSubscriptionId,
      {},
      { timeout: 5000, maxNetworkRetries: 1 },
    );
    await upsertMembershipFromSubscription(sub, email);
    const status = statusOf(sub);
    const end = subscriptionPeriodEnd(sub);
    return (status === "active" || status === "past_due") && end !== null && end.getTime() > Date.now();
  } catch (err) {
    console.error("membership refresh", stripeSubscriptionId, err);
    return false;
  }
}

/** Repasse sur tous les abonnements connus de Stripe. */
export async function syncAllMemberships(): Promise<{ checked: number; changed: number; errors: number }> {
  if (!isStripeConfigured()) return { checked: 0, changed: 0, errors: 0 };
  const rows = await prisma.membership.findMany({
    where: { stripeSubscriptionId: { not: null } },
    select: { email: true, status: true, currentPeriodEnd: true, stripeSubscriptionId: true },
    take: 2000,
  });
  let changed = 0;
  let errors = 0;
  for (const row of rows) {
    try {
      const sub = await getStripe().subscriptions.retrieve(row.stripeSubscriptionId!);
      const end = subscriptionPeriodEnd(sub);
      if (statusOf(sub) !== row.status || end?.getTime() !== row.currentPeriodEnd?.getTime()) {
        changed++;
      }
      await upsertMembershipFromSubscription(sub, row.email);
    } catch (err) {
      errors++;
      console.error("membership sync", row.email, err);
    }
  }
  return { checked: rows.length, changed, errors };
}

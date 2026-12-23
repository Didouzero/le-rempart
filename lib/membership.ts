import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { isAdminLoggedIn } from "@/lib/auth";
import { refreshLapsedMembership } from "@/lib/membership-sync";
import { PLUS_HINT_COOKIE, plusHintCookieOptions } from "@/lib/plus-hint";
import { prisma } from "@/lib/prisma";

export const REMPART_PLUS_COOKIE = "rempart_plus";
export const REMPART_PLUS_PRICE_CENTS = 490;
const TOKEN_TTL_MS = 30 * 60 * 1000;
const CANCEL_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

export function rempartPlusPriceLabel(): string {
  return "4,90 € / mois";
}

function signingSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    "rempart-plus-dev-secret"
  );
}

export function plusCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 45,
  };
}

/** Signature du cookie de session : sans elle, n'importe qui pourrait y écrire l'e-mail d'un abonné. */
function sessionSignature(email: string): string {
  return createHmac("sha256", signingSecret())
    .update(`plus-session|${email}`)
    .digest("base64url");
}

export function applyPlusCookie(res: NextResponse, email: string) {
  const normalized = email.trim().toLowerCase();
  const value = Buffer.from(
    `${normalized}|${sessionSignature(normalized)}`,
  ).toString("base64url");
  res.cookies.set(REMPART_PLUS_COOKIE, value, plusCookieOptions());
  res.cookies.set(PLUS_HINT_COOKIE, "1", plusHintCookieOptions(plusCookieOptions().maxAge));
}

export async function getPlusEmail(): Promise<string | null> {
  const jar = await cookies();
  const raw = jar.get(REMPART_PLUS_COOKIE)?.value;
  if (!raw) return null;
  try {
    const [email, sig] = Buffer.from(raw, "base64url")
      .toString("utf8")
      .split("|");
    if (!email || !sig || !email.includes("@")) return null;
    const a = Buffer.from(sig);
    const b = Buffer.from(sessionSignature(email));
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    return email;
  } catch {
    return null;
  }
}

export async function isActiveMembership(email: string): Promise<boolean> {
  try {
    const normalized = email.trim().toLowerCase();
    const row = await prisma.membership.findUnique({
      where: { email: normalized },
      select: { status: true, currentPeriodEnd: true, stripeSubscriptionId: true },
    });
    if (!row) return false;
    if (row.status !== "active" && row.status !== "past_due") return false;
    if (row.currentPeriodEnd && row.currentPeriodEnd.getTime() < Date.now()) {
      return await refreshLapsedMembership(normalized, row.stripeSubscriptionId);
    }
    return true;
  } catch {
    return false;
  }
}

export async function hasActiveRempartPlus(): Promise<boolean> {
  if (await isAdminLoggedIn()) return true;
  const email = await getPlusEmail();
  if (!email) return false;
  return isActiveMembership(email);
}

export function signPlusLoginToken(email: string): string {
  const exp = Date.now() + TOKEN_TTL_MS;
  const payload = `${email.trim().toLowerCase()}|${exp}`;
  const sig = createHmac("sha256", signingSecret())
    .update(payload)
    .digest("hex");
  return Buffer.from(`${payload}|${sig}`).toString("base64url");
}

export function verifyPlusLoginToken(token: string): string | null {
  try {
    const raw = Buffer.from(token, "base64url").toString("utf8");
    const [email, expRaw, sig] = raw.split("|");
    if (!email || !expRaw || !sig) return null;
    const exp = Number(expRaw);
    if (!Number.isFinite(exp) || exp < Date.now()) return null;
    const payload = `${email}|${exp}`;
    const expected = createHmac("sha256", signingSecret())
      .update(payload)
      .digest("hex");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    return email;
  } catch {
    return null;
  }
}

/** Signature propre à la résiliation : un lien de connexion ne doit pas permettre de résilier. */
function cancelTokenSignature(email: string, exp: number): string {
  return createHmac("sha256", signingSecret())
    .update(`plus-cancel|${email}|${exp}`)
    .digest("hex");
}

export function signPlusCancelToken(email: string): string {
  const normalized = email.trim().toLowerCase();
  const exp = Date.now() + CANCEL_TOKEN_TTL_MS;
  const sig = cancelTokenSignature(normalized, exp);
  return Buffer.from(`${normalized}|${exp}|${sig}`).toString("base64url");
}

export function verifyPlusCancelToken(token: string): string | null {
  try {
    const raw = Buffer.from(token, "base64url").toString("utf8");
    const [email, expRaw, sig] = raw.split("|");
    if (!email || !expRaw || !sig) return null;
    const exp = Number(expRaw);
    if (!Number.isFinite(exp) || exp < Date.now()) return null;
    const a = Buffer.from(sig);
    const b = Buffer.from(cancelTokenSignature(email, exp));
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    return email;
  } catch {
    return null;
  }
}

import { timingSafeEqual } from "crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { articlePublicPath } from "@/lib/article-url";
import { ARTICLE_CATEGORIES, CATEGORY_META } from "@/lib/categories";

/**
 * Rafraîchit le cache des pages après une écriture faite hors du site (agent SEO, scripts du VPS).
 * Les pages d'articles restent en cache un jour : sans cet appel, une correction en base
 * n'apparaîtrait que le lendemain.
 *
 *   POST /api/revalidate   Authorization: Bearer REVALIDATE_SECRET
 *   { "articles": [614, 615], "paths": ["/sujets/david-guiraud"] }
 *
 * Un article rafraîchit aussi l'accueil et les premières pages des rubriques.
 */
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
  const body = (await req.json().catch(() => null)) as { articles?: unknown; paths?: unknown } | null;
  const ids = (Array.isArray(body?.articles) ? body.articles : [])
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 100);
  const paths = (Array.isArray(body?.paths) ? body.paths : [])
    .filter((p): p is string => typeof p === "string" && /^\/[\w\-/.]*$/.test(p) && p.length <= 200)
    .slice(0, 100);
  const done = new Set<string>();
  for (const id of ids) done.add(articlePublicPath(id));
  if (ids.length) {
    done.add("/");
    for (const key of ARTICLE_CATEGORIES) done.add(`/rubriques/${CATEGORY_META[key].slug}`);
  }
  for (const p of paths) done.add(p);
  for (const p of done) revalidatePath(p);
  return NextResponse.json({ revalidated: [...done] });
}

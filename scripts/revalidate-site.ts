/**
 * Rafraîchit des pages du site après une écriture directe en base (agent SEO, scripts du VPS).
 *
 *   npx tsx scripts/revalidate-site.ts 614 615            # articles (+ accueil et rubriques)
 *   npx tsx scripts/revalidate-site.ts --paths /sujets/x  # autres pages
 *
 * Lit REVALIDATE_SECRET dans .env. Voir app/api/revalidate/route.ts.
 */
import { readFileSync } from "fs";

export async function revalidateSite(articles: number[], paths: string[] = []): Promise<string> {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2];
  }
  const secret = process.env.REVALIDATE_SECRET?.trim();
  if (!secret) return "REVALIDATE_SECRET absent de .env : pages non rafraîchies";
  const res = await fetch("https://www.le-rempart.org/api/revalidate", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
    body: JSON.stringify({ articles, paths }),
  }).catch((e: Error) => ({ ok: false, status: e.message }) as const);
  if (!res.ok) return `rafraîchissement refusé (${res.status})`;
  const data = (await (res as Response).json()) as { revalidated: string[] };
  return `pages rafraîchies : ${data.revalidated.length}`;
}

if (process.argv[1]?.endsWith("revalidate-site.ts")) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--paths");
  const ids = (i === -1 ? args : args.slice(0, i)).map(Number).filter((n) => n > 0);
  const paths = i === -1 ? [] : args.slice(i + 1);
  revalidateSite(ids, paths).then((m) => console.log(m));
}

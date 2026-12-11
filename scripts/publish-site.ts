/**
 * Publie sur le site seulement (ni Facebook ni X) un article rédigé en séance avec Claude
 * sur le Mac. Le site fait la publication, avec la même chaîne que le bot en mode site seul.
 *
 *   ../tools/claude-channel/node_modules/.bin/tsx scripts/publish-site.ts \
 *     --texte "../A. veille/articles/2026-12-12-sujet.txt" \
 *     --photo ~/Desktop/photo.jpg \
 *     --legende "Ce que montre la photo. Photo : auteur / source" \
 *     [--rubrique immigration|justice|economie|politique|insolite] [--essai]
 *
 * --essai contrôle tout (texte, photo, accès au site) sans rien publier.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { finishReadyArticle, parseReadyArticle } from "@/lib/ready-article";

const ENDPOINT = process.env.REMPART_SITE_URL || "https://www.le-rempart.org";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

function envValue(key: string): string {
  if (process.env[key]) return process.env[key]!;
  for (const line of readFileSync(resolve(__dirname, "../.env"), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/);
    if (m && m[1] === key) return m[2]!;
  }
  throw new Error(`${key} absent du .env`);
}

function photoSize(path: string): string {
  try {
    const out = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", path], { encoding: "utf8" });
    const w = out.match(/pixelWidth: (\d+)/)?.[1];
    const h = out.match(/pixelHeight: (\d+)/)?.[1];
    return w && h ? `${w} × ${h}` : "inconnue";
  } catch {
    return "inconnue";
  }
}

async function main() {
  const textPath = arg("texte");
  const photoPath = arg("photo");
  const caption = arg("legende")?.trim();
  const category = arg("rubrique");
  const dryRun = process.argv.includes("--essai");
  if (!textPath || !photoPath || !caption) {
    throw new Error("Il faut --texte, --photo et --legende.");
  }

  const text = readFileSync(resolve(textPath), "utf8");
  const { issues } = finishReadyArticle(parseReadyArticle(text));
  if (issues.length) throw new Error(`Texte à corriger : ${issues.join(" ; ")}`);

  const ext = extname(photoPath).toLowerCase();
  const mime = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
  const image = readFileSync(resolve(photoPath));
  const size = photoSize(photoPath);
  if (size !== "1600 × 900") console.warn(`Attention : photo en ${size}, le site attend du 1600 × 900.`);
  if (image.length > 3_000_000) throw new Error("Photo trop lourde (plus de 3 Mo) : réduis-la avant.");

  const token = createHash("sha256").update(`rempart-mac-publish:${envValue("TELEGRAM_BOT_TOKEN").trim()}`).digest("hex");
  const res = await fetch(`${ENDPOINT}/api/editor/publish-site`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Rempart-Mac-Token": token },
    body: JSON.stringify({ text, caption, category, image: { base64: image.toString("base64"), mime }, dryRun }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; url?: string; title?: string; category?: string };
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  console.log(dryRun ? `Essai réussi, rien n'est publié : « ${data.title} » (rubrique : ${data.category}).` : `Publié : ${data.url}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

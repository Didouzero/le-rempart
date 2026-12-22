/**
 * Adresse secrète et temporaire (30 min) où Instagram vient chercher la vidéo à publier.
 * Hors de /api/, que robots.txt interdit aux robots, dont celui d'Instagram.
 */
import { faststart } from "@/lib/spittinbot/faststart";
import { igSharedVideo } from "@/lib/spittinbot/instagram";
import { downloadTelegramVideo } from "@/lib/spittinbot/telegram-video";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const CHUNK = 1024 * 1024;
// une seule vidéo gardée en mémoire : Instagram peut faire plusieurs demandes de suite
let last: { id: string; data: Promise<Buffer> } | null = null;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ref = await igSharedVideo(id);
  if (!ref) return new Response("Introuvable", { status: 404, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

  if (last?.id !== id) {
    const entry = { id, data: downloadTelegramVideo(ref).then(faststart) };
    last = entry;
    entry.data.catch(() => { if (last === entry) last = null; });
  }
  let video: Buffer;
  try {
    video = await last!.data;
  } catch (e) {
    console.error("spittinbot video error", (e as Error).message);
    return new Response("Vidéo indisponible", { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const total = video.length;
  const headers: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex",
  };
  let from = 0;
  let to = total - 1;
  let status = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m && (m[1] || m[2])) {
    from = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
    if (m[1] && m[2]) to = Math.min(Number(m[2]), total - 1);
    if (from > to) return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${total}` } });
    status = 206;
    headers["Content-Range"] = `bytes ${from}-${to}/${total}`;
  }
  headers["Content-Length"] = String(to - from + 1);

  // envoyée par morceaux : Vercel limite les réponses d'un seul bloc à 4,5 Mo
  let pos = from;
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      if (pos > to) return c.close();
      const end = Math.min(pos + CHUNK, to + 1);
      c.enqueue(new Uint8Array(video.subarray(pos, end)));
      pos = end;
    },
  });
  return new Response(body, { status, headers });
}

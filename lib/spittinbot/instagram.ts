/**
 * Envoi direct vers Instagram (API officielle, « Instagram Login »), sans Upload-Post.
 *
 * Connexion : /instagram dans Telegram -> lien Instagram -> app/api/spittinbot/instagram -> autorisation chiffrée en base.
 * L'autorisation dure 60 jours et se prolonge toute seule à chaque publication.
 * Instagram vient chercher la vidéo lui-même : elle est servie à une adresse secrète et temporaire (app/spittinbot-video).
 * Anti-doublon : le « conteneur » est enregistré AVANT la publication et ne peut être publié qu'une fois ;
 * « Réessayer » reprend ce conteneur au lieu d'en créer un deuxième.
 */
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { coffre } from "@/lib/spittinbot/coffre";
import type { VideoRef } from "@/lib/spittinbot/telegram-video";
import { DEFAULT_HASHTAGS, VIGNETTE_MS } from "@/lib/spittinbot/uploadpost";

const SITE = "https://www.le-rempart.org";
export const IG_REDIRECT = `${SITE}/api/spittinbot/instagram`;
const GRAPH = "https://graph.instagram.com";
const API = `${GRAPH}/v27.0`;
const SCOPES = ["instagram_business_basic", "instagram_business_content_publish"];
const TOKEN_KEY = "spittinbot:instagram:token";
const DAY = 86_400_000;

const appId = () => (process.env.SPITTIN_IG_APP_ID || "").trim();
const appSecret = () => (process.env.SPITTIN_IG_APP_SECRET || "").trim();
export const igConfigured = () => Boolean(appId() && appSecret());

const { save, read, makeState, checkState } = coffre(appSecret);
export const igCheckState = checkState;

type Json = Record<string, unknown>;
type SavedToken = { token: string; userId: string; username: string; at: number; expiresAt: number };

const readToken = () => read<SavedToken>(TOKEN_KEY);
export async function igAccount(): Promise<{ username: string; daysLeft: number } | null> {
  const t = igConfigured() ? await readToken() : null;
  return t && { username: t.username, daysLeft: (t.expiresAt - Date.now()) / DAY };
}
export const igConnected = async () => Boolean(await igAccount());

// ------------------------------------------------------------------ appels
class IgError extends Error {
  constructor(message: string, readonly code?: number) {
    super(message);
  }
}

/** `what` décrit l'étape. Les adresses ne sont jamais recopiées dans les erreurs : elles peuvent contenir la clé. */
async function call(what: string, url: string, init: RequestInit = {}): Promise<Json> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(60_000) });
  } catch {
    throw new Error(`${what} : Instagram ne répond pas`);
  }
  const body = ((await r.json().catch(() => ({}))) ?? {}) as Json;
  if (!r.ok || body.error || body.error_type) {
    const e = (body.error && typeof body.error === "object" ? body.error : body) as Json;
    const msg = e.error_user_msg || e.message || e.error_message || `HTTP ${r.status}`;
    if (Number(e.code) === 190) throw new IgError("connexion Instagram expirée : tape /instagram, puis Réessayer", 190);
    throw new IgError(`${what} : ${String(msg).slice(0, 200)}`, Number(e.code) || undefined);
  }
  // certaines réponses sont rangées dans « data: [ … ] »
  return Array.isArray(body.data) && body.data.length === 1 ? (body.data[0] as Json) : body;
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const get = (what: string, path: string, token: string) => call(what, `${API}/${path}`, { headers: bearer(token) });
const post = (what: string, path: string, token: string, fields: Record<string, string>) =>
  call(what, `${API}/${path}`, { method: "POST", headers: bearer(token), body: new URLSearchParams(fields) });

// ------------------------------------------------------------------ connexion
export function igAuthUrl(chatId: number): string {
  const q = new URLSearchParams({
    client_id: appId(),
    redirect_uri: IG_REDIRECT,
    response_type: "code",
    scope: SCOPES.join(","),
    state: makeState(chatId),
  });
  return `https://www.instagram.com/oauth/authorize?${q}`;
}

/** Échange le code, prend une autorisation de 60 jours et l'enregistre. Renvoie le nom du compte. */
export async function igConnect(code: string): Promise<string> {
  const first = await call("connexion refusée", "https://api.instagram.com/oauth/access_token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: appId(), client_secret: appSecret(), grant_type: "authorization_code", redirect_uri: IG_REDIRECT, code: code.replace(/#_$/, ""),
    }),
  });
  const granted = Array.isArray(first.permissions) ? first.permissions.map(String) : String(first.permissions ?? "").split(",").map((s) => s.trim());
  if (!granted.includes("instagram_business_content_publish")) throw new Error("l'autorisation de publier n'a pas été cochée : recommence et accepte tout");
  const long = await call("autorisation longue durée refusée", `${GRAPH}/access_token?${new URLSearchParams({
    grant_type: "ig_exchange_token", client_secret: appSecret(), access_token: String(first.access_token),
  })}`);
  const token = String(long.access_token ?? "");
  const me = await get("lecture du compte impossible", "me?fields=user_id,username", token);
  if (!token || !me.user_id || !me.username) throw new Error("Instagram n'a pas renvoyé le compte, recommence");
  await save(TOKEN_KEY, {
    token, userId: String(me.user_id), username: String(me.username), at: Date.now(), expiresAt: Date.now() + Number(long.expires_in || 0) * 1000,
  } satisfies SavedToken);
  return String(me.username);
}

/** Autorisation en cours, prolongée de 60 jours si elle a plus d'un jour (minimum imposé par Instagram). */
async function currentToken(): Promise<SavedToken> {
  const t = await readToken();
  if (!t) throw new Error("Instagram n'est pas connecté : tape /instagram");
  if (t.expiresAt < Date.now()) throw new IgError("connexion Instagram expirée : tape /instagram, puis Réessayer", 190);
  if (Date.now() - t.at < 1.1 * DAY) return t;
  try {
    const r = await call("prolongation", `${GRAPH}/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: t.token })}`);
    if (!r.access_token || !Number(r.expires_in)) return t;
    const next = { ...t, token: String(r.access_token), at: Date.now(), expiresAt: Date.now() + Number(r.expires_in) * 1000 };
    await save(TOKEN_KEY, next);
    return next;
  } catch (e) {
    console.error("spittinbot instagram refresh error", (e as Error).message);
    return t; // encore valable : on retentera à la prochaine vidéo
  }
}

// ------------------------------------------------------------------ adresse temporaire de la vidéo
const videoKey = (id: string) => `spittinbot:video:${id}`;
type SharedVideo = VideoRef & { exp: number };

/** Vidéo derrière une adresse temporaire, ou null si elle est inconnue ou périmée. */
export async function igSharedVideo(id: string): Promise<VideoRef | null> {
  if (!igConfigured() || !/^[A-Za-z0-9_-]{43}$/.test(id)) return null;
  const v = await read<SharedVideo>(videoKey(id));
  return v && v.exp > Date.now() ? v : null;
}

/** Vérifie que l'adresse répond avant de la donner à Instagram (et met la vidéo en mémoire côté site). */
async function warmUp(url: string) {
  for (let i = 1; ; i++) {
    const r = await fetch(url, { headers: { Range: "bytes=0-0" }, cache: "no-store", signal: AbortSignal.timeout(120_000) }).catch(() => null);
    await r?.arrayBuffer().catch(() => null);
    if (r?.status === 206) return;
    if (i >= 3) throw new Error(`la vidéo n'est pas lisible depuis le site (${r?.status ?? "coupure réseau"}), réessaie`);
    await new Promise((ok) => setTimeout(ok, 3000));
  }
}

// ------------------------------------------------------------------ envoi
type SavedPost = { container: string; link?: string };

async function waitReady(container: string, token: string): Promise<string> {
  const t0 = Date.now();
  let failures = 0;
  while (Date.now() - t0 < 8 * 60_000) {
    try {
      const s = await get("suivi", `${container}?fields=status_code,status`, token);
      failures = 0;
      const code = String(s.status_code ?? "");
      if (code === "ERROR") console.error("spittinbot instagram container", s.status);
      if (code && code !== "IN_PROGRESS") return code;
    } catch (e) {
      if ((e as IgError).code === 190 || ++failures > 5) throw e;
    }
    await new Promise((ok) => setTimeout(ok, 6000));
  }
  return "IN_PROGRESS";
}

/** Publie en Reel. `ref` identifie le message Telegram : une même vidéo ne part jamais deux fois. */
export async function igPublish(opts: { video: VideoRef; title: string; ref: string }): Promise<string> {
  const key = `spittinbot:instagram:envoi:${opts.ref}`;
  const saved = await read<SavedPost>(key);
  if (saved?.link) return saved.link;
  const { token, userId } = await currentToken();
  const id = randomBytes(32).toString("base64url");
  let shared = false;
  let container = saved?.container;
  let state = container ? await waitReady(container, token) : "";

  try {
    // deux essais : il arrive qu'Instagram rate la récupération du fichier. Rien n'est publié à ce stade.
    for (let i = 0; i < 2 && !["FINISHED", "PUBLISHED", "IN_PROGRESS"].includes(state); i++) {
      if (!shared) {
        await save(videoKey(id), { ...opts.video, exp: Date.now() + 30 * 60_000 } satisfies SharedVideo);
        shared = true;
        await warmUp(`${SITE}/spittinbot-video/${id}`);
      }
      const tags = (process.env.SPITTIN_HASHTAGS || DEFAULT_HASHTAGS).trim();
      const c = await post("Instagram refuse la vidéo", `${userId}/media`, token, {
        media_type: "REELS",
        video_url: `${SITE}/spittinbot-video/${id}`,
        caption: `${opts.title}\n\n${tags}`.slice(0, 2200),
        share_to_feed: "true",
        thumb_offset: String(VIGNETTE_MS), // couverture : l'image à 1 s, pas la toute première
      });
      if (!c.id) throw new Error("Instagram n'a pas ouvert l'envoi, réessaie");
      container = String(c.id);
      await save(key, { container } satisfies SavedPost);
      state = await waitReady(container, token);
    }
  } finally {
    if (shared && state !== "IN_PROGRESS") await prisma.appSetting.delete({ where: { key: videoKey(id) } }).catch(() => {});
  }

  if (!container || state === "IN_PROGRESS") throw new Error("Instagram prépare encore la vidéo. Appuie sur Réessayer dans quelques minutes : pas de doublon");
  if (state !== "FINISHED" && state !== "PUBLISHED") throw new Error("Instagram n'a pas réussi à lire la vidéo, réessaie");

  let link = "publié";
  if (state === "FINISHED") {
    try {
      const m = await post("publication refusée", `${userId}/media_publish`, token, { creation_id: container });
      const p = await get("lien", `${m.id}?fields=permalink`, token).catch(() => ({}) as Json);
      if (p.permalink) link = String(p.permalink);
    } catch (e) {
      // réponse perdue en route ? Instagram dit si la vidéo est en ligne
      await new Promise((ok) => setTimeout(ok, 5000));
      const s = await get("suivi", `${container}?fields=status_code`, token).catch(() => ({}) as Json);
      if (s.status_code !== "PUBLISHED") throw e;
    }
  }
  // la vidéo est en ligne : un raté d'enregistrement ne doit pas la faire passer pour un échec
  await save(key, { container, link } satisfies SavedPost).catch((e) => console.error("spittinbot instagram save error", e));
  return link;
}

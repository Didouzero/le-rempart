/**
 * Envoi direct vers Instagram (API officielle de Meta, « Unified Login »), sans Upload-Post.
 *
 * Connexion : /instagram dans Telegram -> lien Meta -> app/api/spittinbot/instagram -> autorisation chiffrée en base.
 * L'autorisation n'expire pas (réglage de l'application Meta « Spittinbot »).
 * Anti-doublon : le « conteneur » est enregistré AVANT la publication et ne peut être publié qu'une fois ;
 * « Réessayer » reprend ce conteneur au lieu d'en créer un deuxième.
 */
import { coffre } from "@/lib/spittinbot/coffre";
import { faststart } from "@/lib/spittinbot/faststart";
import { DEFAULT_HASHTAGS, VIGNETTE_MS } from "@/lib/spittinbot/uploadpost";

export const IG_REDIRECT = "https://www.le-rempart.org/api/spittinbot/instagram";
// identifiants publics de l'application Meta « Spittinbot » : seul le code secret est dans Vercel
const APP_ID = "1474376941575813";
const CONFIG_ID = "1553841279888082";
const API = "https://graph.facebook.com/v27.0";
const TOKEN_KEY = "spittinbot:instagram:token";

const appSecret = () => (process.env.SPITTIN_IG_APP_SECRET || "").trim();
export const igConfigured = () => Boolean(appSecret());

const { save, read, makeState, checkState } = coffre(appSecret);
export const igCheckState = checkState;

type Json = Record<string, unknown>;
type SavedToken = { token: string; userId: string; username: string };

/** Nom du compte connecté, ou null. */
export async function igAccount(): Promise<string | null> {
  return igConfigured() ? ((await read<SavedToken>(TOKEN_KEY))?.username ?? null) : null;
}
export const igConnected = async () => Boolean(await igAccount());

// ------------------------------------------------------------------ appels
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

class IgError extends Error {
  constructor(message: string, readonly code?: number) {
    super(message);
  }
}

/** `what` décrit l'étape. L'adresse et la clé ne sont jamais recopiées dans les erreurs. */
async function call(what: string, url: string, init: RequestInit = {}, ms = 60_000): Promise<Json> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(ms) });
  } catch {
    throw new Error(`${what} : Instagram ne répond pas`);
  }
  const body = ((await r.json().catch(() => ({}))) ?? {}) as Json;
  if (!r.ok || body.error || body.success === false) {
    // rupload répond avec « debug_info », le reste avec « error »
    const e = ((body.error && typeof body.error === "object" ? body.error : body.debug_info) ?? body) as Json;
    if (Number(e.code) === 190) throw new IgError("connexion Instagram coupée : tape /instagram, puis Réessayer", 190);
    throw new IgError(`${what} : ${String(e.error_user_msg || e.message || `HTTP ${r.status}`).slice(0, 200)}`, Number(e.code) || undefined);
  }
  return body;
}

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const get = (what: string, path: string, token: string) => call(what, `${API}/${path}`, { headers: bearer(token) });
const post = (what: string, path: string, token: string, fields: Record<string, string>) =>
  call(what, `${API}/${path}`, { method: "POST", headers: bearer(token), body: new URLSearchParams(fields) });

// ------------------------------------------------------------------ connexion
export function igAuthUrl(chatId: number): string {
  const q = new URLSearchParams({
    client_id: APP_ID,
    config_id: CONFIG_ID,
    redirect_uri: IG_REDIRECT,
    response_type: "code",
    state: makeState(chatId),
  });
  return `https://www.facebook.com/v27.0/dialog/oauth?${q}`;
}

/** Échange le code, vérifie qu'un seul compte est partagé et enregistre l'autorisation. Renvoie le nom du compte. */
export async function igConnect(code: string): Promise<string> {
  const t = await call("connexion refusée", `${API}/oauth/access_token`, {
    method: "POST",
    body: new URLSearchParams({ client_id: APP_ID, client_secret: appSecret(), redirect_uri: IG_REDIRECT, code }),
  });
  const token = String(t.access_token ?? "");
  if (!token) throw new Error("Meta n'a pas donné l'autorisation, recommence");
  const list = await get("lecture du compte impossible", "me/assigned_instagram_accounts?fields=id,username", token);
  const accounts = (Array.isArray(list.data) ? list.data : []) as { id: string; username?: string }[];
  if (!accounts.length) throw new Error("aucun compte Instagram n'a été partagé : recommence et choisis le compte Spittinfakt");
  if (accounts.length > 1) {
    throw new Error(`plusieurs comptes ont été partagés (${accounts.map((a) => `@${a.username}`).join(", ")}) : recommence en cochant seulement Spittinfakt`);
  }
  const { id, username } = accounts[0];
  // quota de publication : lisible seulement si l'autorisation de publier a été donnée
  await get("autorisation de publier absente", `${id}/content_publishing_limit`, token);
  const name = username || id;
  await save(TOKEN_KEY, { token, userId: String(id), username: name } satisfies SavedToken);
  return name;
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
    await pause(6000);
  }
  return "IN_PROGRESS";
}

/** Ouvre un conteneur et y dépose le fichier. Rien n'est publié à ce stade. */
async function upload(video: Buffer, title: string, userId: string, token: string): Promise<string> {
  const tags = (process.env.SPITTIN_HASHTAGS || DEFAULT_HASHTAGS).trim();
  const c = await post("Instagram refuse la vidéo", `${userId}/media`, token, {
    media_type: "REELS",
    upload_type: "resumable",
    caption: `${title}\n\n${tags}`.slice(0, 2200),
    share_to_feed: "true",
    thumb_offset: String(VIGNETTE_MS), // couverture : l'image à 1 s, pas la toute première
  });
  if (!c.id) throw new Error("Instagram n'a pas ouvert l'envoi, réessaie");
  await call(
    "envoi du fichier",
    `https://rupload.facebook.com/ig-api-upload/v27.0/${c.id}`,
    {
      method: "POST",
      headers: { Authorization: `OAuth ${token}`, offset: "0", file_size: String(video.length), "Content-Type": "application/octet-stream" },
      body: new Uint8Array(video),
    },
    240_000,
  );
  return String(c.id);
}

/** Publie en Reel. `ref` identifie le message Telegram : une même vidéo ne part jamais deux fois. */
export async function igPublish(opts: { video: Buffer; title: string; ref: string }): Promise<string> {
  const key = `spittinbot:instagram:envoi:${opts.ref}`;
  const saved = await read<SavedPost>(key);
  if (saved?.link) return saved.link;
  const account = await read<SavedToken>(TOKEN_KEY);
  if (!account) throw new Error("Instagram n'est pas connecté : tape /instagram");
  const { token, userId } = account;

  let container = saved?.container;
  let state = container ? await waitReady(container, token) : "";
  let problem: unknown = new Error("Instagram n'a pas réussi à lire la vidéo, réessaie");
  // deux essais : un envoi raté ne publie rien, on peut donc recommencer sans risque de doublon
  for (let i = 0; i < 2 && !["FINISHED", "PUBLISHED", "IN_PROGRESS"].includes(state); i++) {
    try {
      container = await upload(faststart(opts.video), opts.title, userId, token);
    } catch (e) {
      if ((e as IgError).code === 190) throw e;
      problem = e;
      await pause(3000);
      continue;
    }
    await save(key, { container } satisfies SavedPost);
    state = await waitReady(container, token);
  }
  if (state === "IN_PROGRESS") throw new Error("Instagram prépare encore la vidéo. Appuie sur Réessayer dans quelques minutes : pas de doublon");
  if (!container || (state !== "FINISHED" && state !== "PUBLISHED")) throw problem;

  let link = "publié";
  if (state === "FINISHED") {
    try {
      const m = await post("publication refusée", `${userId}/media_publish`, token, { creation_id: container });
      const p = await get("lien", `${m.id}?fields=permalink`, token).catch(() => ({}) as Json);
      if (p.permalink) link = String(p.permalink);
    } catch (e) {
      // réponse perdue en route ? Instagram dit si la vidéo est en ligne
      await pause(5000);
      const s = await get("suivi", `${container}?fields=status_code`, token).catch(() => ({}) as Json);
      if (s.status_code !== "PUBLISHED") throw e;
    }
  }
  // la vidéo est en ligne : un raté d'enregistrement ne doit pas la faire passer pour un échec
  await save(key, { container, link } satisfies SavedPost).catch((e) => console.error("spittinbot instagram save error", e));
  return link;
}

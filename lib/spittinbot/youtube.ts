/**
 * Envoi direct vers YouTube (API officielle), sans Upload-Post : quota propre au projet Google (100 envois/jour).
 *
 * Connexion : /youtube dans Telegram -> lien Google -> app/api/spittinbot/youtube -> autorisation chiffrée en base.
 * Anti-doublon : l'adresse de la session d'envoi est enregistrée AVANT le premier octet. « Réessayer » reprend
 * cette session (ou retrouve la vidéo déjà en ligne) au lieu d'en créer une deuxième.
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { DEFAULT_HASHTAGS } from "@/lib/spittinbot/uploadpost";

/** Chaîne Spittinfakt : toute autre chaîne est refusée. */
export const YT_CHANNEL_ID = "UCXUCoAPgXJOWNIny4CMNpvw";
export const YT_REDIRECT = "https://www.le-rempart.org/api/spittinbot/youtube";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/youtube/v3";
const UPLOAD = "https://www.googleapis.com/upload/youtube/v3/videos";
const SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly", // vérifier que c'est la bonne chaîne
];
const TOKEN_KEY = "spittinbot:youtube:token";
const CHUNK = 16 * 1024 * 1024; // multiple de 256 Ko, imposé par Google

const clientId = () => (process.env.SPITTIN_YT_CLIENT_ID || "").trim();
const clientSecret = () => (process.env.SPITTIN_YT_CLIENT_SECRET || "").trim();
export const ytConfigured = () => Boolean(clientId() && clientSecret());

// ------------------------------------------------------------------ rangement chiffré en base
function secretKey(usage: string): Buffer {
  return createHash("sha256").update(`${usage}:${clientSecret()}`).digest();
}

async function saveSecret(key: string, data: unknown) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secretKey("stockage"), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(data), "utf8"), c.final()]);
  const value = Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
  await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

async function readSecret<T>(key: string): Promise<T | null> {
  const row = await prisma.appSetting.findUnique({ where: { key } });
  if (!row) return null;
  try {
    const raw = Buffer.from(row.value, "base64");
    const d = createDecipheriv("aes-256-gcm", secretKey("stockage"), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8")) as T;
  } catch {
    return null; // identifiant Google changé : il faut reconnecter
  }
}

type SavedToken = { refresh: string; expiresAt: number | null };

export async function ytConnected(): Promise<boolean> {
  return ytConfigured() && Boolean(await readSecret<SavedToken>(TOKEN_KEY));
}

/** Jours restants avant expiration (application Google en mode « test »), null si l'autorisation est durable. */
export async function ytDaysLeft(): Promise<number | null> {
  const t = await readSecret<SavedToken>(TOKEN_KEY);
  return t?.expiresAt ? (t.expiresAt - Date.now()) / 86_400_000 : null;
}

// ------------------------------------------------------------------ connexion
const sign = (payload: string) => createHmac("sha256", secretKey("etat")).update(payload).digest("base64url");

export function ytAuthUrl(chatId: number): string {
  const payload = `${chatId}.${Date.now() + 30 * 60_000}`;
  const q = new URLSearchParams({
    client_id: clientId(),
    redirect_uri: YT_REDIRECT,
    response_type: "code",
    scope: SCOPES.join(" "),
    state: `${payload}.${sign(payload)}`,
    access_type: "offline",
    prompt: "consent select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** Vérifie que la réponse vient d'un lien donné par le bot il y a moins de 30 minutes. Renvoie la conversation. */
export function ytCheckState(state: string): number | null {
  const [chat, exp, sig, ...rest] = state.split(".");
  if (!chat || !exp || !sig || rest.length) return null;
  const good = Buffer.from(sign(`${chat}.${exp}`));
  const got = Buffer.from(sig);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  return Number(exp) > Date.now() ? Number(chat) : null;
}

type Json = Record<string, unknown>;
const json = async (r: Response): Promise<Json> => ((await r.json().catch(() => ({}))) ?? {}) as Json;

async function errorText(r: Response): Promise<string> {
  const e = (await json(r)).error;
  const msg = e && typeof e === "object" ? (e as Json).message : e;
  // les messages de Google contiennent parfois du HTML
  return String(msg || `HTTP ${r.status}`).replace(/<[^>]+>/g, "").slice(0, 200);
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const short = (ms = 60_000) => AbortSignal.timeout(ms);

async function checkChannel(token: string): Promise<string> {
  const r = await fetch(`${API}/channels?part=snippet&mine=true`, { headers: auth(token), cache: "no-store", signal: short() });
  if (!r.ok) throw new Error(`lecture de la chaîne impossible : ${await errorText(r)}`);
  const items = ((await json(r)).items ?? []) as { id: string; snippet: { title: string } }[];
  if (items.length !== 1 || items[0].id !== YT_CHANNEL_ID) {
    const names = items.map((i) => i.snippet.title).join(", ") || "aucune";
    throw new Error(`mauvaise chaîne choisie (${names}) : il faut choisir Spittinfakt`);
  }
  return items[0].snippet.title;
}

/** Échange le code Google, vérifie la chaîne, puis enregistre l'autorisation. Renvoie le nom de la chaîne. */
export async function ytConnect(code: string): Promise<string> {
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      client_id: clientId(), client_secret: clientSecret(), code, redirect_uri: YT_REDIRECT, grant_type: "authorization_code",
    }),
    signal: short(),
  });
  const body = await json(r);
  if (!r.ok || !body.refresh_token) throw new Error(`Google a refusé la connexion (${body.error ?? r.status})`);
  const granted = String(body.scope ?? "").split(" ");
  if (SCOPES.some((s) => !granted.includes(s))) throw new Error("une case d'autorisation n'a pas été cochée : recommence et coche tout");
  const name = await checkChannel(String(body.access_token));
  const life = Number(body.refresh_token_expires_in);
  await saveSecret(TOKEN_KEY, { refresh: body.refresh_token, expiresAt: life > 0 ? Date.now() + life * 1000 : null });
  return name;
}

async function accessToken(): Promise<string> {
  const saved = await readSecret<SavedToken>(TOKEN_KEY);
  if (!saved) throw new Error("YouTube n'est pas connecté : tape /youtube");
  const r = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      client_id: clientId(), client_secret: clientSecret(), refresh_token: saved.refresh, grant_type: "refresh_token",
    }),
    signal: short(),
  });
  const body = await json(r);
  if (body.error === "invalid_grant") throw new Error("connexion YouTube expirée : tape /youtube, puis Réessayer");
  if (!r.ok || !body.access_token) throw new Error(`connexion YouTube refusée (${body.error ?? r.status})`);
  return String(body.access_token);
}

// ------------------------------------------------------------------ envoi
type SavedUpload = { session?: string; size: number; id?: string };
const link = (id: string) => `https://youtube.com/shorts/${id}`;

async function openSession(size: number, title: string, token: string): Promise<string> {
  const tags = (process.env.SPITTIN_HASHTAGS || DEFAULT_HASHTAGS).trim();
  const r = await fetch(`${UPLOAD}?uploadType=resumable&part=snippet,status,paidProductPlacementDetails`, {
    method: "POST",
    headers: {
      ...auth(token),
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": "video/mp4",
      "X-Upload-Content-Length": String(size),
    },
    body: JSON.stringify({
      snippet: {
        title: [...title.replace(/[<>]/g, "")].slice(0, 100).join(""), // YouTube refuse < et >
        description: `${title}\n\n${tags}`.replace(/[<>]/g, ""),
        tags: tags.split(/\s+/).filter(Boolean).map((t) => t.replace(/^#/, "")),
        categoryId: "25", // actualités et politique
        defaultLanguage: "fr",
        defaultAudioLanguage: "fr",
      },
      status: { privacyStatus: "public", selfDeclaredMadeForKids: false, containsSyntheticMedia: false },
      paidProductPlacementDetails: { hasPaidProductPlacement: false },
    }),
    signal: short(),
  });
  if (!r.ok) throw new Error(`YouTube refuse l'envoi : ${await errorText(r)}`);
  const session = r.headers.get("location");
  if (!session) throw new Error("YouTube n'a pas ouvert l'envoi, réessaie");
  return session;
}

/** Envoie ou reprend le fichier. Renvoie l'identifiant de la vidéo. */
async function sendFile(video: Buffer, session: string, resume: boolean, token: string, pause: number): Promise<string> {
  const total = video.length;
  let offset: number | null = resume ? null : 0; // null : demander à YouTube où il en est
  let failures = 0;
  for (;;) {
    let reason = "";
    try {
      const end: number = offset === null ? 0 : Math.min(offset + CHUNK, total);
      const r: Response = await fetch(session, {
        method: "PUT",
        headers: { ...auth(token), "Content-Range": offset === null ? `bytes */${total}` : `bytes ${offset}-${end - 1}/${total}` },
        body: offset === null ? undefined : new Uint8Array(video.subarray(offset, end)),
        signal: short(offset === null ? 60_000 : 240_000),
      });
      if (r.status === 200 || r.status === 201) {
        const id = String(((await r.json()) as Json).id ?? "");
        if (id) return id;
        reason = "réponse sans identifiant";
      } else if (r.status === 308) {
        const range = r.headers.get("range");
        const next = range ? Number(range.split("-")[1]) + 1 : 0;
        const avance = next > (offset ?? 0);
        const reprise = offset === null;
        offset = next;
        if (avance) failures = 0;
        if (avance || reprise) continue;
        reason = "l'envoi n'avance plus";
      } else if (r.status === 401) {
        token = await accessToken();
        reason = "connexion à renouveler";
      } else if (r.status === 408 || r.status === 429 || r.status >= 500) {
        reason = `erreur ${r.status}`;
      } else {
        throw Object.assign(new Error(`envoi refusé (${await errorText(r)}). Regarde dans YouTube Studio si la vidéo y est ; sinon renvoie-la au bot`), { fatal: true });
      }
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal || /\/youtube/.test(String((e as Error).message))) throw e;
      reason = "coupure réseau";
    }
    if (++failures > 6) throw new Error(`envoi interrompu (${reason}). Appuie sur Réessayer : il reprendra au même endroit, sans doublon`);
    await new Promise((ok) => setTimeout(ok, Math.min(pause * 2 ** (failures - 1), 30_000)));
    offset = null;
  }
}

/** Publie sur Spittinfakt. `ref` identifie le message Telegram : une même vidéo ne part jamais deux fois. */
export async function ytPublish(opts: { video: Buffer; title: string; ref: string; pause?: number }): Promise<string> {
  const key = `spittinbot:youtube:envoi:${opts.ref}`;
  const size = opts.video.length;
  const saved = await readSecret<SavedUpload>(key);
  if (saved?.id) return link(saved.id);
  const token = await accessToken();
  let session = saved?.size === size ? saved.session : undefined;
  if (saved && !session) throw new Error("le fichier a changé depuis l'envoi interrompu : regarde dans YouTube Studio, puis renvoie la vidéo");
  const resume = Boolean(session);
  if (!session) {
    await checkChannel(token);
    session = await openSession(size, opts.title, token);
    await saveSecret(key, { session, size });
  }
  const id = await sendFile(opts.video, session, resume, token, opts.pause ?? 2000);
  // la vidéo est en ligne : un raté d'enregistrement ne doit pas la faire passer pour un échec
  await saveSecret(key, { id, size }).catch((e) => console.error("spittinbot youtube save error", e));
  return link(id);
}

import { prisma } from "@/lib/prisma";

const KEY = "investigation:draft";
export const INVESTIGATION_DRAFT_TTL_MS = 3 * 60 * 60 * 1000;

export type InvestigationStep = "awaiting_prompt";

export type InvestigationSession = {
  chatId: number;
  step: InvestigationStep;
  urls: string[];
  fileId?: string;
  imageMime?: string;
  headline?: string;
  prompt?: string;
  /** Si défini : réécriture de cette enquête (même URL, pas de post Facebook). */
  replaceDossierId?: string;
  startedAt: number;
};

function parse(raw: string | null): InvestigationSession | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as InvestigationSession;
    if (!v?.chatId) return null;
    if (v.step !== "awaiting_prompt") return null;
    if (Date.now() - (v.startedAt || 0) > INVESTIGATION_DRAFT_TTL_MS) {
      return null;
    }
    return v;
  } catch {
    return null;
  }
}

async function save(session: InvestigationSession): Promise<void> {
  await prisma.appSetting.upsert({
    where: { key: KEY },
    create: { key: KEY, value: JSON.stringify(session) },
    update: { value: JSON.stringify(session) },
  });
}

export async function getInvestigationSession(
  chatId: number,
): Promise<InvestigationSession | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: KEY } });
  const session = parse(row?.value || null);
  if (!session || session.chatId !== chatId) return null;
  return session;
}

export async function startInvestigationSession(
  chatId: number,
): Promise<InvestigationSession> {
  const session: InvestigationSession = {
    chatId,
    step: "awaiting_prompt",
    urls: [],
    startedAt: Date.now(),
  };
  await save(session);
  return session;
}

export async function startInvestigationRewriteSession(
  chatId: number,
  dossierId: string,
  headline?: string,
): Promise<InvestigationSession> {
  const session: InvestigationSession = {
    chatId,
    step: "awaiting_prompt",
    urls: [],
    replaceDossierId: dossierId,
    headline,
    startedAt: Date.now(),
  };
  await save(session);
  return session;
}

function briefKey(dossierId: string): string {
  return `dossier:brief:${dossierId}`;
}

export async function saveDossierBrief(
  dossierId: string,
  prompt: string,
): Promise<void> {
  const key = briefKey(dossierId);
  const value = prompt.trim().slice(0, 60000);
  await prisma.appSetting.upsert({
    where: { key },
    create: { key, value },
    update: { value },
  });
}

export async function getDossierBrief(
  dossierId: string,
): Promise<string | null> {
  const row = await prisma.appSetting.findUnique({
    where: { key: briefKey(dossierId) },
  });
  const value = row?.value?.trim() || "";
  return value.length >= 40 ? value : null;
}

/** Illustration d'une enquête : gardée ici pour ne pas changer la table des dossiers. */
export async function saveDossierCover(
  dossierId: string,
  image: { buffer: Buffer; mime: string },
  alt: string,
): Promise<void> {
  const cover = JSON.stringify({ mime: image.mime, data: image.buffer.toString("base64") });
  const coverKey = `dossier:cover:${dossierId}`;
  const altKey = `dossier:alt:${dossierId}`;
  await prisma.appSetting.upsert({
    where: { key: coverKey },
    create: { key: coverKey, value: cover },
    update: { value: cover },
  });
  await prisma.appSetting.upsert({
    where: { key: altKey },
    create: { key: altKey, value: alt },
    update: { value: alt },
  });
}

export async function getDossierCover(
  dossierId: string,
): Promise<{ buffer: Buffer; mime: string } | null> {
  const row = await prisma.appSetting.findUnique({
    where: { key: `dossier:cover:${dossierId}` },
  });
  if (!row) return null;
  const { mime, data } = JSON.parse(row.value) as { mime: string; data: string };
  return { buffer: Buffer.from(data, "base64"), mime };
}

export async function getDossierCoverAlt(dossierId: string): Promise<string | null> {
  const row = await prisma.appSetting.findUnique({
    where: { key: `dossier:alt:${dossierId}` },
  });
  return row?.value || null;
}

/** Question d'accroche de l'encadré d'abonnement, propre à chaque enquête (ligne « RELANCE : »). */
export async function saveDossierHook(dossierId: string, hook: string): Promise<void> {
  const key = `dossier:hook:${dossierId}`;
  await prisma.appSetting.upsert({ where: { key }, create: { key, value: hook }, update: { value: hook } });
}

export async function getDossierHook(dossierId: string): Promise<string | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: `dossier:hook:${dossierId}` } });
  return row?.value?.trim() || null;
}

export async function clearInvestigationSession(): Promise<void> {
  await prisma.appSetting.delete({ where: { key: KEY } }).catch(() => {});
}

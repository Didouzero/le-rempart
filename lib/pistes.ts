/**
 * Pistes de la veille continue (tools/pistes sur le VPS) : sujets pensés pour Google,
 * publiés sur le site seul. Le VPS dépose chaque piste dans AppSetting (`piste:<id>`)
 * et l'envoie à l'éditeur avec deux boutons. « Rédige » confie la piste à la session
 * Claude du VPS ; rien ne part tant que l'éditeur n'a pas appuyé.
 */
import { prisma } from "@/lib/prisma";
import { isMacOnline, sendToClaude } from "@/lib/claude-job";
import { telegramAnswerCallbackQuery, telegramSendMessage } from "@/lib/telegram";

export type Piste = {
  id: string;
  title: string;
  subject: string;
  query?: string;
  why?: string;
  competition?: string;
  sourceUrl?: string;
  sourceName?: string;
  category?: string;
  createdAt: string;
  status: "pending" | "writing" | "rejected";
  decidedAt?: string;
};

const key = (id: string) => `piste:${id}`;

async function loadPiste(id: string): Promise<{ piste: Piste; raw: string } | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: key(id) } });
  if (!row) return null;
  try {
    return { piste: JSON.parse(row.value) as Piste, raw: row.value };
  } catch {
    return null;
  }
}

/** Ne change le statut que si personne ne l'a changé entre-temps (double appui). */
async function setStatus(id: string, raw: string, piste: Piste, status: Piste["status"]): Promise<boolean> {
  const next = JSON.stringify({ ...piste, status, decidedAt: new Date().toISOString() });
  const { count } = await prisma.appSetting.updateMany({
    where: { key: key(id), value: raw },
    data: { value: next },
  });
  return count === 1;
}

export function pisteMessage(p: Piste): string {
  return [
    `[REMPART piste-redige ${p.id}]`,
    "Piste de la veille choisie par l'éditeur : article pour le site seul, sans Facebook.",
    `Titre provisoire : ${p.title}`,
    p.query ? `Recherche Google visée : ${p.query}` : "",
    p.category ? `Rubrique suggérée : ${p.category}` : "",
    p.sourceUrl ? `Source repérée : ${p.sourceName ? `${p.sourceName}, ` : ""}${p.sourceUrl}` : "",
    "Sujet :",
    p.subject,
    "",
    "Applique la section « Piste de la veille » de la méthode rediger-article.",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

/** Boutons `piste:go:<id>` et `piste:no:<id>`. Renvoie false si ce n'est pas une piste. */
export async function handlePisteCallback(
  data: string,
  chatId: number,
  callbackId: string,
): Promise<boolean> {
  const m = data.match(/^piste:(go|no):([A-Za-z0-9_-]{4,40})$/);
  if (!m) return false;
  const [, action, id] = m;
  const loaded = await loadPiste(id);
  if (!loaded) {
    await telegramAnswerCallbackQuery(callbackId, "Piste introuvable ou expirée");
    return true;
  }
  const { piste, raw } = loaded;
  if (piste.status !== "pending") {
    await telegramAnswerCallbackQuery(
      callbackId,
      piste.status === "writing" ? "Déjà confiée à Claude" : "Piste déjà écartée",
    );
    return true;
  }

  if (action === "no") {
    await setStatus(id, raw, piste, "rejected");
    await telegramAnswerCallbackQuery(callbackId, "Piste écartée");
    return true;
  }

  if (!(await isMacOnline(chatId))) {
    await telegramAnswerCallbackQuery(callbackId, "La session Claude du VPS ne répond pas");
    await telegramSendMessage(
      chatId,
      "La session Claude du VPS ne répond pas : la piste reste en attente. Réappuie sur « Rédige » quand elle est relancée.",
    );
    return true;
  }
  if (!(await setStatus(id, raw, piste, "writing"))) {
    await telegramAnswerCallbackQuery(callbackId, "Déjà confiée à Claude");
    return true;
  }
  await sendToClaude(pisteMessage(piste));
  await telegramAnswerCallbackQuery(callbackId, "Claude rédige");
  await telegramSendMessage(
    chatId,
    `✍️ Claude rédige « ${piste.title} ». Tu recevras le texte prêt ici ; la photo, c’est toi qui la choisis.`,
  );
  return true;
}

/** Rangement chiffré en base (AppSetting) et liens signés, à partir d'un code secret d'application (Google, Meta). */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

export function coffre(secret: () => string) {
  const secretKey = (usage: string) => createHash("sha256").update(`${usage}:${secret()}`).digest();
  const sign = (payload: string) => createHmac("sha256", secretKey("etat")).update(payload).digest("base64url");

  return {
    async save(key: string, data: unknown) {
      const iv = randomBytes(12);
      const c = createCipheriv("aes-256-gcm", secretKey("stockage"), iv);
      const enc = Buffer.concat([c.update(JSON.stringify(data), "utf8"), c.final()]);
      const value = Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
      await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
    },

    async read<T>(key: string): Promise<T | null> {
      const row = await prisma.appSetting.findUnique({ where: { key } });
      if (!row) return null;
      try {
        const raw = Buffer.from(row.value, "base64");
        const d = createDecipheriv("aes-256-gcm", secretKey("stockage"), raw.subarray(0, 12));
        d.setAuthTag(raw.subarray(12, 28));
        return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8")) as T;
      } catch {
        return null; // code secret changé : il faut reconnecter
      }
    },

    /** Jeton de connexion pour cette conversation, valable 30 minutes. */
    makeState(chatId: number): string {
      const payload = `${chatId}.${Date.now() + 30 * 60_000}`;
      return `${payload}.${sign(payload)}`;
    },

    /** Vérifie que la réponse vient d'un lien donné par le bot il y a moins de 30 minutes. Renvoie la conversation. */
    checkState(state: string): number | null {
      const [chat, exp, sig, ...rest] = state.split(".");
      if (!chat || !exp || !sig || rest.length) return null;
      const good = Buffer.from(sign(`${chat}.${exp}`));
      const got = Buffer.from(sig);
      if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
      return Number(exp) > Date.now() ? Number(chat) : null;
    },
  };
}

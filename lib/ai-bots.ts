/**
 * Robots des moteurs et des IA comptés côté serveur (totaux par jour, sans IP ni URL).
 * Sans dépendance : importé par le middleware (edge). Un robot en « -User » vient lire
 * une page pour répondre à quelqu'un : c'est le meilleur signe d'une citation par une IA.
 * Garder la liste alignée sur le motif `has` du matcher de `middleware.ts`.
 */
export const AI_BOTS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "bingbot",
  "Applebot",
  "meta-externalagent",
  "MistralAI-User",
] as const;

export type AiBot = (typeof AI_BOTS)[number];

/** Nom du robot reconnu dans l'agent utilisateur, ou null. */
export function matchAiBot(userAgent: string | null | undefined): AiBot | null {
  if (!userAgent) return null;
  const ua = userAgent.toLowerCase();
  // Les plus précis d'abord (ClaudeBot avant Claude-User n'a pas d'ambiguïté, mais Applebot-Extended contient Applebot).
  for (const bot of AI_BOTS) if (ua.includes(bot.toLowerCase())) return bot;
  return null;
}

export function isAiBot(s: unknown): s is AiBot {
  return typeof s === "string" && (AI_BOTS as readonly string[]).includes(s);
}

/**
 * Appel direct à l'API Claude depuis le site : sujets et « À lire aussi » laissés vides.
 * Actif seulement si ANTHROPIC_API_KEY est définie sur Vercel. Ce n'est pas le cas : Claude
 * rédige sur le VPS et donne lui-même ces éléments.
 */

import Anthropic from "@anthropic-ai/sdk";

export const CLAUDE_FALLBACK_MODEL = "claude-opus-5-5";

export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export function isClaudeConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

let client: Anthropic | null = null;
export function anthropic(): Anthropic {
  return (client ??= new Anthropic());
}

/** Message au format OpenAI. */
export type OpenAiStyleMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: unknown;
  tool_calls?: Array<{ id: string; function: { name: string; arguments?: string } }>;
  tool_call_id?: string;
  /** Contenu Claude d'origine (réflexion comprise), renvoyé tel quel au tour suivant. */
  claudeContent?: unknown;
};

/** Un identifiant d'outil ne peut pas contenir « : » pour l'API Claude. */
function toolId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function userBlocks(content: unknown): Anthropic.Beta.BetaContentBlockParam[] | string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return String(content ?? "");
  const blocks: Anthropic.Beta.BetaContentBlockParam[] = [];
  for (const part of content as Array<Record<string, unknown>>) {
    if (part.type === "text" && typeof part.text === "string") {
      blocks.push({ type: "text", text: part.text });
    } else if (part.type === "image_url") {
      const url = String((part.image_url as { url?: string } | undefined)?.url || "");
      const m = url.match(/^data:(image\/(?:jpeg|png|gif|webp));base64,(.+)$/);
      if (m) {
        blocks.push({
          type: "image",
          source: {
            type: "base64",
            media_type: m[1] as "image/jpeg" | "image/png" | "image/gif" | "image/webp",
            data: m[2]!,
          },
        });
      } else if (url) {
        blocks.push({ type: "image", source: { type: "url", url } });
      }
    }
  }
  return blocks;
}

/** Convertit les messages en requête Claude (système à part, résultats d'outil en tour « user »). */
function toClaude(messages: OpenAiStyleMessage[]): {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
} {
  const system: string[] = [];
  const out: Anthropic.Beta.BetaMessageParam[] = [];

  for (const m of messages) {
    if (m.role === "system") {
      system.push(String(m.content ?? ""));
      continue;
    }
    if (m.role === "tool") {
      const result: Anthropic.Beta.BetaToolResultBlockParam = {
        type: "tool_result",
        tool_use_id: toolId(m.tool_call_id || ""),
        content: String(m.content ?? ""),
      };
      const last = out[out.length - 1];
      // Tous les résultats d'un même tour vont dans un seul message.
      if (last?.role === "user" && Array.isArray(last.content)) {
        (last.content as Anthropic.Beta.BetaContentBlockParam[]).push(result);
      } else {
        out.push({ role: "user", content: [result] });
      }
      continue;
    }
    if (m.role === "assistant") {
      if (m.claudeContent) {
        out.push({
          role: "assistant",
          content: m.claudeContent as Anthropic.Beta.BetaContentBlockParam[],
        });
        continue;
      }
      const blocks: Anthropic.Beta.BetaContentBlockParam[] = [];
      const text = typeof m.content === "string" ? m.content.trim() : "";
      if (text) blocks.push({ type: "text", text });
      for (const call of m.tool_calls || []) {
        let input: Record<string, unknown> = {};
        try {
          input = JSON.parse(call.function.arguments || "{}");
        } catch {
          input = {};
        }
        blocks.push({
          type: "tool_use",
          id: toolId(call.id),
          name: call.function.name,
          input,
        });
      }
      if (blocks.length) out.push({ role: "assistant", content: blocks });
      continue;
    }
    out.push({ role: "user", content: userBlocks(m.content) });
  }

  return { system: system.join("\n\n"), messages: out };
}

function refusalError(response: Anthropic.Beta.BetaMessage): Error {
  return new Error(
    `Claude a aussi refusé ce sujet${
      response.stop_details?.explanation ? ` (${response.stop_details.explanation})` : ""
    }.`,
  );
}

/** Réponse texte simple. */
export async function claudeText(input: {
  messages: OpenAiStyleMessage[];
  maxTokens?: number;
  timeoutMs?: number;
  effort?: "low" | "medium";
}): Promise<string> {
  const { system, messages } = toClaude(input.messages);
  const response = await anthropic().beta.messages.create(
    {
      model: CLAUDE_FALLBACK_MODEL,
      // La réflexion compte dans max_tokens : marge au-dessus de la longueur attendue.
      max_tokens: Math.max((input.maxTokens ?? 1200) * 3, 4000),
      system,
      messages,
      output_config: { effort: input.effort ?? "low" },
      betas: [FALLBACK_BETA],
      fallbacks: "default",
    },
    { timeout: Math.max(input.timeoutMs ?? 0, 120_000) },
  );
  if (response.stop_reason === "refusal") throw refusalError(response);
  const text = response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("")
    .trim();
  if (!text) throw new Error(`Réponse Claude vide (${response.stop_reason})`);
  return text;
}

import type { ChatMessage } from "./types";

const CHAT_URL = process.env.PFEL_OLLAMA_URL?.trim() || "http://127.0.0.1:11434/api/chat";
export const OLLAMA_MODEL = process.env.PFEL_OLLAMA_MODEL?.trim() || "qwen2.5:0.5b";

export class AssistantError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function trimHistoryForBudget(history: ChatMessage[], maxChars: number): ChatMessage[] {
  const kept: ChatMessage[] = [];
  let used = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    const content = history[i].content.slice(0, 700);
    if (used + content.length > maxChars && kept.length > 0) break;
    kept.unshift({ role: history[i].role, content });
    used += content.length;
  }
  return kept;
}

export async function askOllama(input: {
  systemPrompt: string;
  userPrompt: string;
  history: ChatMessage[];
  maxTokens?: number;
  jsonMode?: boolean;
  signal: AbortSignal;
}) {
  let response: Response;
  const timeout = AbortSignal.timeout(45_000);
  const signal = AbortSignal.any([input.signal, timeout]);
  const safeHistory = trimHistoryForBudget(input.history, 2_000);

  try {
    response = await fetch(CHAT_URL, {
      method: "POST",
      signal,
      redirect: "error",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        ...(input.jsonMode ? { format: "json" } : {}),
        keep_alive: "5m",
        messages: [
          { role: "system", content: input.systemPrompt },
          ...safeHistory,
          { role: "user", content: input.userPrompt },
        ],
        options: {
          temperature: input.jsonMode ? 0.1 : 0.2,
          num_ctx: 4096,
          num_predict: input.maxTokens ?? 320,
        },
      }),
    });
  } catch (error) {
    if (input.signal.aborted) throw error;
    if (timeout.aborted) {
      throw new AssistantError("Qwen local met trop de temps à répondre. Réessaie avec une question plus courte.", 504);
    }
    throw new AssistantError(
      "Aucun moteur IA n’est joignable (ajoute DEEPSEEK_API_KEY dans .env.local ou lance Ollama en local).",
      503,
    );
  }

  if (response.status === 404) {
    await response.body?.cancel().catch(() => {});
    throw new AssistantError("Le modèle " + OLLAMA_MODEL + " est introuvable dans Ollama.", 503);
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new AssistantError("Ollama n’a pas pu générer la réponse. Réessaie dans un instant.", 502);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (error) {
    if (input.signal.aborted) throw error;
    if (timeout.aborted) {
      throw new AssistantError("Qwen local a dépassé le délai de réponse.", 504);
    }
    throw new AssistantError("Réponse illisible renvoyée par Ollama.", 502);
  }

  const message = (payload as { message?: { content?: unknown } } | null)?.message?.content;
  if (typeof message !== "string" || !message.trim()) {
    throw new AssistantError("Qwen a renvoyé une réponse vide. Essaie de reformuler ta question.", 502);
  }
  return message.trim().slice(0, 4500);
}

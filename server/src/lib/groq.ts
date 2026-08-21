import { HttpError } from "./errors.js";

/**
 * One door to Groq, shared by the help assistant and the phase-2 AI features.
 *
 * Every model this project uses lives here so the account's rate ceiling is
 * visible in one place: the free tier allows 8000 tokens a minute across the
 * whole site, which is what forces the tight prompts and low reply caps at each
 * call site.
 */

const GROQ_URL = "https://api.groq.com/openai/v1";

export const MODELS = {
  /** Writes prose: assistant replies, risk narratives. */
  CHAT: "openai/gpt-oss-120b",
  /** Cheaper and faster; used where the output is a small fixed JSON shape. */
  FAST: "openai/gpt-oss-20b",
  /** A classifier, not a chat model: returns a prompt-injection probability. */
  GUARD: "meta-llama/llama-prompt-guard-2-86m",
  /** Speech to text, including Kannada. */
  STT: "whisper-large-v3-turbo",
} as const;

export function groqConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

export function groqKey(): string {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) {
    throw new HttpError("This feature needs GROQ_API_KEY to be configured", 503);
  }
  return key;
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatResult = {
  content: string;
  finishReason: string | null;
};

export async function chat(options: {
  model: string;
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  /** Asks the model for a JSON object rather than prose. */
  json?: boolean;
}): Promise<ChatResult> {
  const response = await fetch(`${GROQ_URL}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${groqKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model,
      messages: options.messages,
      ...(options.maxTokens ? { max_completion_tokens: options.maxTokens } : {}),
      ...(options.temperature === undefined ? {} : { temperature: options.temperature }),
      ...(options.json ? { response_format: { type: "json_object" } } : {}),
    }),
  });

  if (response.status === 429) {
    throw new HttpError("The AI service is busy right now. Try again in a moment.", 429);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`[groq] ${options.model} ${response.status}: ${detail.slice(0, 300)}`);
    throw new HttpError("The AI service could not answer just now", 502);
  }

  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  };
  const choice = body.choices?.[0];

  return {
    content: choice?.message?.content ?? "",
    finishReason: choice?.finish_reason ?? null,
  };
}

/**
 * Parses a model's JSON reply without letting a malformed one throw.
 *
 * Every AI feature here is advisory — a suggestion an officer confirms — so a
 * parse failure must degrade to "no suggestion" rather than breaking the write
 * that carried it.
 */
export function parseJson<T>(text: string): T | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // Models occasionally wrap JSON in prose or a code fence.
    const match = /\{[\s\S]*\}/.exec(trimmed);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      return null;
    }
  }
}

export async function transcribeAudio(bytes: Buffer, mime: string): Promise<string> {
  const extension = mime.includes("webm") ? "webm" : mime.includes("ogg") ? "ogg" : "wav";
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(bytes)], { type: mime }), `speech.${extension}`);
  form.append("model", MODELS.STT);
  form.append("response_format", "json");

  const response = await fetch(`${GROQ_URL}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${groqKey()}` },
    body: form,
  });

  if (response.status === 429) {
    throw new HttpError("Voice input is busy right now. Try again in a moment.", 429);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`[groq] transcribe ${response.status}: ${detail.slice(0, 300)}`);
    throw new HttpError("Could not understand that recording", 502);
  }

  const result = (await response.json()) as { text?: string };
  return (result.text ?? "").trim();
}

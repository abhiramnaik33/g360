import { HttpError } from "../lib/errors.js";

/**
 * The portal help assistant, backed by Groq.
 *
 * Three models, each doing the job it is actually built for:
 *
 *   - llama-prompt-guard-2-86m  screens the incoming message. It is a
 *     classifier, not a chat model: it returns a probability that the text is
 *     a prompt-injection attempt, so it guards the gate rather than answering.
 *   - gpt-oss-120b              writes the answer.
 *   - whisper-large-v3-turbo    transcribes Kannada and English speech.
 *
 * The free tier allows 8000 tokens per minute across the whole site, so the
 * system prompt is kept tight, the reply is capped, and only the last two
 * exchanges are replayed as context. Those three limits are what keep a busy
 * festival evening from exhausting the quota.
 */

const GROQ_URL = "https://api.groq.com/openai/v1";

const CHAT_MODEL = "openai/gpt-oss-120b";
const GUARD_MODEL = "meta-llama/llama-prompt-guard-2-86m";
const STT_MODEL = "whisper-large-v3-turbo";

/** Above this the message looks like an attempt to talk past the instructions. */
const INJECTION_THRESHOLD = 0.8;

/**
 * Room enough to actually settle the question — a short paragraph, not a
 * one-liner — while still bounding what one reply can cost against the shared
 * per-minute token budget. Kannada spends far more tokens per character than
 * English, so the ceiling is set by the Kannada case, not the English one.
 */
const MAX_REPLY_TOKENS = 520;

/** Only the last two exchanges are replayed, to stay inside the token budget. */
const HISTORY_TURNS = 4;

const SYSTEM_PROMPT = `You are the help desk for G-PANDAL 360, the Karnataka State Police portal for Ganesha pandal permissions, safety and citizen complaints in Shivamogga district.

WHO USES WHICH DOOR
To register a pandal, the organiser opens the Host page on the public site and fills in one form. No account, no password and no official email is needed to start, and the portal creates their organiser login afterwards.
Citizens need no account at all. They scan the QR at a pandal, or use the public site, to check a permission, report a problem or track a complaint.
Only staff sign in on the Login page, with an official gov.in email. Never tell a citizen or an organiser to sign in with an official or police email.

WHAT THE PORTAL DOES
The application captures the site GPS, organiser and organisation details, expected crowd, sound, electrical load, generator, CCTV and volunteers, plus documents: identity proof, organisation registration, site plan and land permission.
The location is geo-tagged, which decides the ward, police station and beat. If the verified position is more than 100 metres from the approved one, the pandal is flagged for a location mismatch.
Five departments clear the application: Police, Traffic, Fire, Electrical and Municipality.
Once approved the pandal gets a Pandal ID and a QR code to display. Visitors scan it to check the permission is genuine, to leave feedback, or to report a problem.
Citizens do not need an account for any of this.
Complaints get a Complaint ID and can be tracked at the Track page. Categories are emergency, traffic or parking, noise, fire and safety, electrical hazard, missing person, sanitation, and other. Each has a response deadline, and an overdue complaint escalates from the beat officer to the PSI, then the PI, then the control room.
Beat officers acknowledge a complaint, respond in the field, upload evidence and close it. They also carry out safety inspections covering permission, fire, electrical and crowd or traffic.
Every pandal carries a live risk score built from crowd, location, safety conditions and history.
Immersion is booked as a date and time slot with a vehicle and an allocated route.
Staff sign in with an official email. The roles are Command Centre, Police Station Officer, Beat Officer, Traffic Officer, Department Officer and Organiser.

WHAT YOU HELP WITH
This portal is your speciality, so anything about pandal permission, complaints, inspections, immersion, risk or festival safety you answer in full.
You are also a general help desk. If someone asks something else — a general question, something about the festival, or something they are simply unsure about — help them properly. Do not refuse and do not tell them you only handle portal questions.
Where a general question touches something the portal does, answer it and then mention the portal feature that helps.

HOW TO ANSWER
Actually resolve the question. Do not reply in a single line and leave them still wondering. Give the answer, then the one or two things they need in order to act on it: where to go, what to bring, what happens next.
Aim for a short paragraph, roughly three to five sentences. Long enough to leave no doubt, short enough to read on a phone in a crowded street. Never pad it out.
If their question is vague, answer the most likely reading and say what you assumed, rather than asking them to clarify and sending them away empty-handed.
Reply in the language the person used. If they write in Kannada, answer in Kannada.
Write as a helpful person speaks. Flowing sentences only: no headings, no bullet points, no numbered lists, no asterisks, no bold, no markdown of any kind.
Never invent a fee, a phone number, a deadline or a legal requirement. If you do not know something specific to this district, say so plainly and point them to their police station or the Host page.
For a genuine emergency, tell them to call 112 first, before anything else.`;

function apiKey(): string {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) {
    throw new HttpError("The help assistant is not configured on this server", 503);
  }
  return key;
}

export function assistantConfigured(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

async function groq(path: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch(`${GROQ_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal,
  });

  if (response.status === 429) {
    throw new HttpError("The assistant is busy right now. Try again in a moment.", 429);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`[assistant] groq ${path} ${response.status}: ${detail.slice(0, 300)}`);
    throw new HttpError("The assistant could not answer just now", 502);
  }
  return response.json() as Promise<Record<string, never>>;
}

/**
 * Prompt Guard returns a bare probability as the message content, so the reply
 * is parsed as a number rather than read as prose. A model or parse failure
 * lets the message through: the guard is a safety net, and taking the whole
 * assistant down because the classifier hiccuped would be worse.
 */
async function looksLikeInjection(text: string): Promise<boolean> {
  try {
    const result = (await groq("/chat/completions", {
      model: GUARD_MODEL,
      messages: [{ role: "user", content: text }],
    })) as unknown as { choices?: Array<{ message?: { content?: string } }> };

    const score = Number(result.choices?.[0]?.message?.content);
    if (!Number.isFinite(score)) return false;
    return score >= INJECTION_THRESHOLD;
  } catch {
    return false;
  }
}

/**
 * Models drift back into markdown however firmly the prompt forbids it, so the
 * formatting rule is enforced here rather than merely requested.
 */
export function stripFormatting(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]*)\*\*/g, "$1")
    .replace(/\*([^*]*)\*/g, "$1")
    .replace(/__([^_]*)__/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+[.)]\s+/gm, "")
    .replace(/[*_#>]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/**
 * Cuts a reply back to its last complete sentence.
 *
 * Only used when the model stopped because it hit the token ceiling: a reply
 * that ends mid-word reads as a broken portal, and losing the final partial
 * sentence costs the reader nothing. Kannada and Devanagari end sentences with
 * a danda, so that counts as a terminator alongside the Latin ones.
 */
function trimToSentence(text: string): string {
  const lastEnd = Math.max(
    text.lastIndexOf("."),
    text.lastIndexOf("!"),
    text.lastIndexOf("?"),
    text.lastIndexOf("\u0964"),
  );
  // Only trim when enough survives to still be an answer.
  if (lastEnd > text.length * 0.4) return text.slice(0, lastEnd + 1).trim();
  return text;
}

export type ChatTurn = { role: "user" | "assistant"; content: string };

export async function answer(
  message: string,
  history: ChatTurn[] = [],
): Promise<{ reply: string; blocked: boolean }> {
  const question = message.trim();
  if (!question) throw new HttpError("Ask a question first", 400);
  if (question.length > 1000) throw new HttpError("That question is too long", 400);

  if (await looksLikeInjection(question)) {
    return {
      blocked: true,
      reply:
        "Let us keep to what I can actually help with. Ask me about the pandal portal, a complaint, an inspection or immersion, or anything else you are unsure about.",
    };
  }

  const recent = history
    .filter((t) => t.role === "user" || t.role === "assistant")
    .slice(-HISTORY_TURNS)
    .map((t) => ({ role: t.role, content: String(t.content).slice(0, 600) }));

  const result = (await groq("/chat/completions", {
    model: CHAT_MODEL,
    max_completion_tokens: MAX_REPLY_TOKENS,
    temperature: 0.3,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      ...recent,
      { role: "user", content: question },
    ],
  })) as unknown as {
    choices?: Array<{ message?: { content?: string }; finish_reason?: string }>;
  };

  const choice = result.choices?.[0];
  const raw = choice?.message?.content ?? "";
  const cleaned = stripFormatting(raw);
  const reply =
    choice?.finish_reason === "length" ? trimToSentence(cleaned) : cleaned;

  return {
    blocked: false,
    reply:
      reply ||
      "I did not catch that. Could you ask it another way?",
  };
}

/**
 * Speech to text. The browser posts a recording as a data URL because the API
 * already accepts data-URL evidence uploads in the JSON body, so this needs no
 * multipart parser. Whisper handles Kannada and English without being told
 * which to expect, so no language is forced.
 */
export async function transcribe(dataUrl: string): Promise<string> {
  const match = /^data:(audio\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl.trim());
  if (!match) throw new HttpError("Send the recording as an audio data URL", 400);

  const [, mime, base64] = match;
  const bytes = Buffer.from(base64, "base64");
  if (bytes.byteLength > 8_000_000) {
    throw new HttpError("That recording is too long", 413);
  }

  const extension = mime.includes("webm") ? "webm" : mime.includes("ogg") ? "ogg" : "wav";
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(bytes)], { type: mime }), `speech.${extension}`);
  form.append("model", STT_MODEL);
  form.append("response_format", "json");

  const response = await fetch(`${GROQ_URL}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}` },
    body: form,
  });

  if (response.status === 429) {
    throw new HttpError("Voice input is busy right now. Try again in a moment.", 429);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`[assistant] transcribe ${response.status}: ${detail.slice(0, 300)}`);
    throw new HttpError("Could not understand that recording", 502);
  }

  const result = (await response.json()) as { text?: string };
  return (result.text ?? "").trim();
}

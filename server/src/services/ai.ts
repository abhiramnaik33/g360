import { chat, groqConfigured, MODELS, parseJson } from "../lib/groq.js";
import {
  COMPLAINT_CATEGORIES,
  PRIORITIES,
  type ComplaintCategory,
  type Priority,
} from "../lib/constants.js";

/**
 * Phase-2 AI, section 18 of the framework.
 *
 * Everything here is advisory. A suggestion is written alongside the citizen's
 * own choice, never over it, and an officer remains the one who decides. That
 * is deliberate: a classifier that silently rewrote a citizen's "emergency"
 * into "sanitation" would be a safety problem, not a feature.
 *
 * Every function degrades to null rather than throwing. Classification runs
 * inside the complaint write path, and a citizen standing in a street must not
 * lose their report because an upstream model was rate limited.
 */

const CATEGORY_VALUES = Object.values(COMPLAINT_CATEGORIES);
const PRIORITY_VALUES = Object.values(PRIORITIES);

export type Classification = {
  category: ComplaintCategory;
  priority: Priority;
  confidence: number;
  rationale: string;
};

const CLASSIFY_SYSTEM = `You triage incoming citizen complaints for a Ganesha festival safety portal run by the Karnataka police.

Read the complaint and decide its category and priority.

Categories: ${CATEGORY_VALUES.join(", ")}
Priorities: ${PRIORITY_VALUES.join(", ")}

Guidance. EMERGENCY priority is for danger to life: fire, collapse, stampede, electrocution, a missing child. MISSING_PERSON is always EMERGENCY. Structural, fire and electrical hazards are HIGH. Noise, parking and sanitation are usually MEDIUM or LOW unless someone is at risk.

The text may be in Kannada, English or a mix of both. Judge the meaning, not the language.

Reply with a JSON object and nothing else, exactly these keys:
{"category": one of the categories, "priority": one of the priorities, "confidence": a number from 0 to 1, "rationale": a plain sentence under 15 words saying why}`;

/**
 * Suggests a category and priority for a complaint.
 *
 * Returns null when the feature is unconfigured, the model is unreachable, or
 * the reply does not parse into the known vocabulary.
 */
export async function classifyComplaint(
  description: string,
  context?: { pandalName?: string | null; citizenCategory?: string },
): Promise<Classification | null> {
  if (!groqConfigured()) return null;
  const text = description.trim();
  if (text.length < 8) return null;

  try {
    const where = context?.pandalName ? `Pandal: ${context.pandalName}\n` : "";
    const result = await chat({
      model: MODELS.FAST,
      // Kannada spends several tokens per character, and the reply must close
      // its JSON to be usable at all. A cap tuned to English silently failed
      // every Kannada complaint, so it is set by the expensive language.
      maxTokens: 500,
      temperature: 0,
      json: true,
      messages: [
        { role: "system", content: CLASSIFY_SYSTEM },
        { role: "user", content: `${where}Complaint: ${text.slice(0, 1200)}` },
      ],
    });

    const parsed = parseJson<{
      category?: string;
      priority?: string;
      confidence?: number;
      rationale?: string;
    }>(result.content);
    if (!parsed) return null;

    const category = String(parsed.category ?? "").toUpperCase();
    const priority = String(parsed.priority ?? "").toUpperCase();
    if (!CATEGORY_VALUES.includes(category as ComplaintCategory)) return null;
    if (!PRIORITY_VALUES.includes(priority as Priority)) return null;

    const confidence = Number(parsed.confidence);

    return {
      category: category as ComplaintCategory,
      priority: priority as Priority,
      confidence: Number.isFinite(confidence) ? Math.min(Math.max(confidence, 0), 1) : 0.5,
      rationale: String(parsed.rationale ?? "").slice(0, 200),
    };
  } catch (cause) {
    console.error("[ai] classify failed:", cause instanceof Error ? cause.message : cause);
    return null;
  }
}

export type RiskInsight = {
  headline: string;
  narrative: string;
  watchList: string[];
};

const RISK_SYSTEM = `You are a police analyst for a Ganesha festival safety command centre in Shivamogga.

You are given aggregate figures for the district. Identify what is actually emerging: where risk is building, what pattern the numbers show, and what deserves attention tonight. Base every statement on the figures given. Do not invent incidents, places or numbers that are not in the data.

Reply with a JSON object and nothing else:
{"headline": "under 12 words, the single most important thing", "narrative": "two or three plain sentences on what the data shows and what it implies", "watchList": ["up to three short items, each under 10 words"]}

Write plainly. No markdown, no asterisks, no bullet characters.`;

/**
 * Turns the analytics aggregates into a short read of what is emerging.
 *
 * Advisory only, and clearly labelled as such in the console: it explains the
 * numbers already on screen rather than producing any new figure of its own.
 */
export async function summariseRisk(
  facts: Record<string, unknown>,
): Promise<RiskInsight | null> {
  if (!groqConfigured()) return null;

  try {
    const result = await chat({
      model: MODELS.CHAT,
      // Same reasoning as the classifier: the JSON has to close to be usable,
      // and this reply carries three fields rather than four short ones.
      maxTokens: 700,
      temperature: 0.2,
      json: true,
      messages: [
        { role: "system", content: RISK_SYSTEM },
        { role: "user", content: JSON.stringify(facts).slice(0, 4000) },
      ],
    });

    const parsed = parseJson<{
      headline?: string;
      narrative?: string;
      watchList?: unknown;
    }>(result.content);
    if (!parsed?.headline || !parsed?.narrative) return null;

    const watchList = Array.isArray(parsed.watchList)
      ? parsed.watchList.map((w) => String(w).slice(0, 120)).slice(0, 3)
      : [];

    return {
      headline: String(parsed.headline).slice(0, 160),
      narrative: String(parsed.narrative).slice(0, 700),
      watchList,
    };
  } catch (cause) {
    console.error("[ai] risk summary failed:", cause instanceof Error ? cause.message : cause);
    return null;
  }
}

/**
 * PHASE 2 — AI INTEGRATION SEAMS
 *
 * The MVP ships **no AI**. What it ships is the boundary an AI service will sit
 * behind, so adding one later is a provider swap rather than a rewrite.
 *
 * Three rules hold for every provider implemented against these interfaces:
 *
 *  1. HUMAN IN THE LOOP. Every method returns a *suggestion* carrying a
 *     confidence and a reason. Nothing here may write to the database, change a
 *     status, or close a complaint. An officer accepts or rejects the
 *     suggestion, and their decision is what gets recorded.
 *  2. DEGRADE SILENTLY. Callers treat AI as optional. If a provider is absent,
 *     slow, or throws, the workflow proceeds exactly as it does today — the
 *     rule-based path is the system of record, not a fallback.
 *  3. AUDIT THE ACCEPTANCE, NOT THE INFERENCE. When an officer accepts a
 *     suggestion, the audit entry records that a human accepted it, with the
 *     model and confidence in the metadata.
 */

export type Suggestion<T> = {
  value: T;
  /** 0–1. Callers should surface anything below ~0.7 as "low confidence". */
  confidence: number;
  /** Plain-language justification, shown to the officer beside the suggestion. */
  reason: string;
  model?: string;
};

// ---------------------------------------------------------------------------
// Complaint classification
// ---------------------------------------------------------------------------

export type ClassificationInput = {
  description: string;
  photoPaths?: string[];
  pandalName?: string | null;
  reportedAt: Date;
};

export type ClassificationOutput = {
  category: string;
  priority: string;
};

export interface ComplaintClassifier {
  /**
   * Suggests a category and priority for a free-text citizen report. The
   * deterministic CATEGORY_DEFAULT_PRIORITY mapping remains the fallback and
   * the default the officer sees.
   */
  classify(input: ClassificationInput): Promise<Suggestion<ClassificationOutput>>;
}

// ---------------------------------------------------------------------------
// Duplicate detection
// ---------------------------------------------------------------------------

export type DuplicateCandidate = {
  complaintId: string;
  complaintCode: string;
  similarity: number;
  reason: string;
};

export interface DuplicateDetector {
  /**
   * Finds complaints likely to describe the same incident — same pandal, close
   * in time, similar text or location. Returns candidates for an officer to
   * merge; it never merges anything itself.
   */
  findDuplicates(complaintId: string): Promise<DuplicateCandidate[]>;
}

// ---------------------------------------------------------------------------
// Risk prediction
// ---------------------------------------------------------------------------

export type RiskPredictionInput = {
  pandalId: string;
  /** The score the rule engine produced, for comparison. */
  ruleBasedScore: number;
  horizonHours: number;
};

export type RiskPrediction = {
  predictedScore: number;
  drivers: Array<{ label: string; contribution: number }>;
};

export interface RiskPredictor {
  /**
   * Forecasts where a pandal's risk is heading. This is *advisory only*: the
   * rule-based score in src/lib/services/risk.ts remains the number of record,
   * because an officer must be able to see exactly why a score exists.
   */
  predict(input: RiskPredictionInput): Promise<Suggestion<RiskPrediction>>;
}

// ---------------------------------------------------------------------------
// Photo assistance
// ---------------------------------------------------------------------------

export type PhotoFinding = {
  code: string;
  label: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
};

export interface PhotoAssistant {
  /**
   * Reads an inspection or evidence photograph and proposes checklist findings
   * (blocked exit, exposed wiring, missing extinguisher). The officer's own
   * checklist answer is always what gets stored.
   */
  analyse(filePath: string): Promise<Suggestion<PhotoFinding[]>>;
}

// ---------------------------------------------------------------------------
// Operational analytics
// ---------------------------------------------------------------------------

export type OperationalInsight = {
  title: string;
  detail: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  entityType?: string;
  entityId?: string;
};

export interface InsightEngine {
  /** Surfaces patterns across the district for the command centre to review. */
  summarise(scope: {
    policeStationId?: string | null;
    since: Date;
  }): Promise<OperationalInsight[]>;
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

export type AiProviders = {
  classifier?: ComplaintClassifier;
  duplicates?: DuplicateDetector;
  risk?: RiskPredictor;
  photo?: PhotoAssistant;
  insights?: InsightEngine;
};

/**
 * Empty by design. A deployment wires providers in here; until then every
 * caller sees `undefined` and follows the deterministic path.
 */
export const aiProviders: AiProviders = {};

/**
 * Runs an AI call defensively. Any failure or absence yields null, and the
 * caller carries on with the rule-based result.
 */
export async function suggest<T>(
  operation: (() => Promise<Suggestion<T>>) | undefined,
): Promise<Suggestion<T> | null> {
  if (!operation) return null;
  try {
    return await operation();
  } catch (error) {
    console.warn("[ai] suggestion unavailable", error);
    return null;
  }
}

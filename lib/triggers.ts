import { agentNameVariants } from "./agent-name";
import type { AgentMode } from "./types";

const ACTION_RE = /help|solve|explain|what is this/i;
const EXPLAIN_RE = /explain|what is this/i;
const EQUALS_TAIL = /(?:is equal to|equals to|equal to|equals)\s*[.!?]*$/i;
const MATH_WORD =
  /\d|plus|minus|times|multiplied|divided|over|half|squared|\bx\b|\by\b|\badd\b|subtract|sum|product|power|fraction/;

const FILLER =
  /^(?:hey|hi|hello|ok|okay|um|uh|uhh|please|thanks|thank you|can you|could you|would you|a|the|me|this|that|yo|hiya)+$/i;

function namePattern(): RegExp {
  const parts = agentNameVariants().map((name) =>
    name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  return new RegExp(`\\b(${parts.join("|")})\\b`, "i");
}

export type TriggerDecision =
  | { action: "ignore" }
  | { action: "note" }
  | { action: "agent"; mode: AgentMode };

/** An expression that stops at the equals sign, spoken or typed. */
export function isEqualsCompletion(raw: string): boolean {
  const transcript = raw.trim().toLowerCase();
  if (!transcript) return false;
  if (/=\s*$/.test(transcript)) {
    const before = transcript.replace(/=\s*$/, "").trim();
    return before.length > 0 && MATH_WORD.test(before);
  }
  if (!EQUALS_TAIL.test(transcript)) return false;
  const before = transcript.replace(EQUALS_TAIL, "").trim();
  return before.length > 0 && MATH_WORD.test(before);
}

export function modeFromTranscript(transcript: string): AgentMode {
  if (isEqualsCompletion(transcript)) return "complete";
  return EXPLAIN_RE.test(transcript) ? "explain" : "solve";
}

/**
 * Trigger rules from the v1 spec.
 * Enter in the text box bypasses this and always calls the agent.
 */
export function analyzeTranscript(
  raw: string,
  hasSelection: boolean,
): TriggerDecision {
  const transcript = raw.trim().toLowerCase();
  if (!transcript) return { action: "ignore" };
  if (isEqualsCompletion(transcript)) {
    return { action: "agent", mode: "complete" };
  }

  const nameRe = namePattern();
  const hasName = nameRe.test(transcript);
  const hasAction = ACTION_RE.test(transcript);

  if (hasName) {
    const rest = transcript
      .replace(nameRe, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const actionable = rest.length > 0 && !FILLER.test(rest);
    if (!actionable && !hasAction) return { action: "note" };
    return { action: "agent", mode: modeFromTranscript(transcript) };
  }

  if (hasSelection && hasAction) {
    return { action: "agent", mode: modeFromTranscript(transcript) };
  }

  return { action: "ignore" };
}

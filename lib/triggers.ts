import { agentNameVariants } from "./agent-name";
import type { AgentMode } from "./types";

const EXPLAIN_RE = /explain|what is this/i;
const HINT_RE = /\bhint\b/i;
const CHECK_RE = /\bcheck\b/i;
/** A selected shape plus one of these is a request, even without the wake name. */
const REQUEST_RE =
  /\?|\b(?:help|solve|explain|hint|check|finish|answer|question|why|how|what|simplify|factor|expand|calculate|compute|find|show|stuck|confused|continue|next|integrate|derivative|differentiate|graph|plot|evaluate|prove|sketch|convert|limit|equation)\b|\bdo (?:this|it|that|the|question)\b/i;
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
  if (HINT_RE.test(transcript)) return "hint";
  if (CHECK_RE.test(transcript)) return "check";
  return EXPLAIN_RE.test(transcript) ? "explain" : "solve";
}

function restAfterName(transcript: string): string {
  return transcript
    .replace(namePattern(), " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Enough of a question to run the agent when shapes are already selected. */
function isRequest(text: string): boolean {
  if (!text || FILLER.test(text)) return false;
  if (REQUEST_RE.test(text) || MATH_WORD.test(text)) return true;
  return text.split(/\s+/).filter(Boolean).length >= 4;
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

  const hasName = namePattern().test(transcript);
  const rest = restAfterName(transcript);
  const meaningful = rest.length > 0 && !FILLER.test(rest);

  if (hasName) {
    if (!meaningful) return { action: "note" };
    return { action: "agent", mode: modeFromTranscript(transcript) };
  }

  if (hasSelection && isRequest(rest)) {
    return { action: "agent", mode: modeFromTranscript(transcript) };
  }

  return { action: "ignore" };
}

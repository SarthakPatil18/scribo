/** Change this to rename the voice agent everywhere. */
export const AGENT_NAME = "Scribo";

/** Marks shapes the assistant placed, so they are not treated as the student's ink. */
export const CREATED_BY = AGENT_NAME.toLowerCase();

/** Spoken forms that count as addressing the agent. */
export function agentNameVariants(): string[] {
  return [AGENT_NAME.toLowerCase()];
}

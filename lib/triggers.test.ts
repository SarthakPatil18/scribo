import assert from "node:assert/strict";
import { analyzeTranscript, modeFromTranscript } from "./triggers.ts";

assert.deepEqual(analyzeTranscript("scribo", false), { action: "note" });
assert.deepEqual(analyzeTranscript("Hey Scribo", false), { action: "note" });
assert.deepEqual(analyzeTranscript("noora", true), { action: "ignore" });
assert.deepEqual(analyzeTranscript("navar?", false), { action: "ignore" });

assert.deepEqual(analyzeTranscript("Scribo, help me solve this question", false), {
  action: "agent",
  mode: "solve",
});
assert.deepEqual(analyzeTranscript("scribo explain this", false), {
  action: "agent",
  mode: "explain",
});
assert.deepEqual(analyzeTranscript("what is this", true), {
  action: "agent",
  mode: "explain",
});
assert.deepEqual(analyzeTranscript("help me solve this", true), {
  action: "agent",
  mode: "solve",
});
assert.deepEqual(analyzeTranscript("help me solve this", false), {
  action: "ignore",
});
assert.deepEqual(analyzeTranscript("just some notes", true), {
  action: "ignore",
});
assert.deepEqual(analyzeTranscript("two plus three is equal to", false), {
  action: "agent",
  mode: "complete",
});
assert.deepEqual(analyzeTranscript("Scribo, 2 plus 2 equals", false), {
  action: "agent",
  mode: "complete",
});
assert.deepEqual(analyzeTranscript("this is equal to", false), {
  action: "ignore",
});
assert.equal(modeFromTranscript("please explain this"), "explain");
assert.equal(modeFromTranscript("solve for x"), "solve");
assert.equal(modeFromTranscript("2 + 3 ="), "complete");
assert.equal(modeFromTranscript("give me a hint"), "hint");
assert.equal(modeFromTranscript("check my work"), "check");
assert.equal(modeFromTranscript("check 2 + 3 ="), "complete");

assert.deepEqual(analyzeTranscript("scribo", true), { action: "note" });
assert.deepEqual(analyzeTranscript("um okay", true), { action: "ignore" });
assert.deepEqual(analyzeTranscript("hint", false), { action: "ignore" });
assert.deepEqual(analyzeTranscript("check this", false), { action: "ignore" });
assert.deepEqual(analyzeTranscript("how do I do this", true), {
  action: "agent",
  mode: "solve",
});
assert.deepEqual(analyzeTranscript("can you do this", true), {
  action: "agent",
  mode: "solve",
});
assert.deepEqual(analyzeTranscript("tell me the derivative", true), {
  action: "agent",
  mode: "solve",
});
assert.deepEqual(analyzeTranscript("give me a hint", true), {
  action: "agent",
  mode: "hint",
});
assert.deepEqual(analyzeTranscript("hint", true), {
  action: "agent",
  mode: "hint",
});
assert.deepEqual(analyzeTranscript("check my work", true), {
  action: "agent",
  mode: "check",
});
assert.deepEqual(analyzeTranscript("Scribo, hint", false), {
  action: "agent",
  mode: "hint",
});
assert.deepEqual(analyzeTranscript("Scribo, check this", false), {
  action: "agent",
  mode: "check",
});
assert.deepEqual(analyzeTranscript("check 2 plus 3 is equal to", false), {
  action: "agent",
  mode: "complete",
});

console.log("triggers ok");

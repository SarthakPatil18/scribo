import { GoogleGenAI, Type, type Schema } from "@google/genai";
import { AGENT_NAME } from "@/lib/agent-name";
import { solveBlank } from "@/lib/solve-blank";
import type { AgentMode, AgentRequest, AgentResponse, AgentSource, AgentStep } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_STEPS = 6;

// gemini-2.5-flash is closed to new API keys. Google's current replacement is this model.
const MODEL = "gemini-3.5-flash-lite";

const responseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    ok: { type: Type.BOOLEAN },
    reason: { type: Type.STRING },
    problem: { type: Type.STRING },
    steps: {
      type: Type.ARRAY,
      maxItems: "6",
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          latex: {
            type: Type.STRING,
            description: "Raw LaTeX with no $ delimiters and no markdown.",
          },
          note: { type: Type.STRING, nullable: true },
        },
        required: ["title", "latex", "note"],
      },
    },
    answer: { type: Type.STRING },
    answerLatex: { type: Type.STRING },
    speech: { type: Type.STRING },
    uncertain: { type: Type.BOOLEAN },
  },
  required: [
    "ok",
    "reason",
    "problem",
    "steps",
    "answer",
    "answerLatex",
    "speech",
    "uncertain",
  ],
};

function systemPrompt(): string {
  return [
    `You are ${AGENT_NAME}, a maths tutor on a whiteboard.`,
    "You receive an image of a maths question (printed or handwritten) and the student's spoken request.",
    "Solve step by step. Use LaTeX for all math. Keep each step small (one transformation per step).",
    "End with the final answer clearly.",
    "If the mode is hint or check, follow that mode instead of a full solution.",
    "If the image is unclear or contains no maths question, return ok:false with a short reason in words.",
    "Latex fields are raw LaTeX only: no dollar signs, no \\( \\), no markdown fences.",
    "note is a short plain-language remark, or an empty string when you have nothing to add.",
    "speech is exactly one short spoken sentence. Say the answer in plain words first. No LaTeX, no symbols.",
    "Never return more than 6 steps.",
  ].join(" ");
}

function modeInstructions(mode: AgentMode): string {
  switch (mode) {
    case "explain":
      return "Mode is explain. Return exactly one step that explains the question in plain language. Put the explanation in note and any key formula in latex. Still fill answer and answerLatex when a result exists. Do not return a multi-step solution.";
    case "hint":
      return "Mode is hint. Give only the single next step, then stop. Do not finish the problem and do not reveal the final answer. Return exactly one step. Put that next move in latex and a short plain-language nudge in note. Leave answer and answerLatex empty. speech is one short sentence about that next step only, with no final result.";
    case "check":
      return "Mode is check. The student has written their own work. Say whether it is right and what to fix. Do not rewrite a full solution. Return exactly one step. Put the verdict in note, in plain language. latex may hold a small correction, or be empty when the work is right. answer is Correct, or a few words naming the fix, not a derivation. answerLatex is empty unless a tiny correction is clearer as math. speech is one short spoken sentence with the verdict.";
    case "solve":
      return "Mode is solve. Return the worked solution, one transformation per step.";
    case "complete":
      return "Mode is complete. The student just finished an equals sign and wants the missing value immediately. Read every digit carefully. problem must be the equation in plain algebra and nothing else, for example 3x+2=8 or 2+3. A finished line can sit above a blank one, such as 3x+2=8 above x=. answer and answerLatex are only the value that makes that equation true, such as 2, with no variable and no equals sign. Check the arithmetic before you answer. speech is just that value in words, for example Two. steps must be an empty array. Return ok false only when there is no equation to evaluate.";
    default: {
      const _exhaustive: never = mode;
      return _exhaustive;
    }
  }
}

function configured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export async function GET() {
  return Response.json({ configured: configured() });
}

function bad(reason: string, status = 400): Response {
  const body: AgentResponse = { ok: false, reason };
  return Response.json(body, { status });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([a-z0-9+/=\s]+)$/i.exec(
    dataUrl.trim(),
  );
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), data: match[2].replace(/\s/g, "") };
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalize(raw: unknown, mode: AgentMode): AgentResponse {
  if (!raw || typeof raw !== "object") {
    return { ok: false, reason: `${AGENT_NAME} sent an unreadable response.` };
  }
  const record = raw as Record<string, unknown>;
  if (record.ok !== true) {
    return {
      ok: false,
      reason: asString(record.reason) || `${AGENT_NAME} could not read that.`,
    };
  }

  const stepsIn = Array.isArray(record.steps) ? record.steps : [];
  const steps: AgentStep[] = [];
  for (const item of stepsIn) {
    if (!item || typeof item !== "object") continue;
    const step = item as Record<string, unknown>;
    const note = asString(step.note);
    steps.push({
      title: asString(step.title) || "Step",
      latex: asString(step.latex),
      note: note ? note : null,
    });
  }

  if (mode === "complete") {
    const problem = asString(record.problem);
    const checked = solveBlank(problem);
    const answer = checked || asString(record.answer);
    const answerLatex = checked || asString(record.answerLatex) || answer;
    if (!answer && !answerLatex) {
      return {
        ok: false,
        reason: asString(record.reason) || `${AGENT_NAME} could not read that.`,
      };
    }
    return {
      ok: true,
      problem,
      steps: [],
      answer: answer || answerLatex,
      answerLatex,
      speech: checked || asString(record.speech) || answer || answerLatex,
      uncertain: false,
    };
  }

  const limit = mode === "explain" || mode === "hint" || mode === "check" ? 1 : MAX_STEPS;
  let limited = steps.slice(0, limit);
  const speech = asString(record.speech);
  if ((mode === "hint" || mode === "check") && limited.length === 0 && speech) {
    limited = [
      {
        title: mode === "hint" ? "Hint" : "Check",
        latex: "",
        note: speech,
      },
    ];
  }
  return {
    ok: true,
    problem: asString(record.problem),
    steps: limited,
    answer: mode === "hint" ? "" : asString(record.answer),
    answerLatex: mode === "hint" ? "" : asString(record.answerLatex),
    speech,
    uncertain: Boolean(record.uncertain),
  };
}

function parseModelJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/, "")
    .replace(/```$/, "")
    .trim();
  return JSON.parse(trimmed);
}

async function callGemini(body: AgentRequest, image: { mimeType: string; data: string }) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const userText = [
    `Student said: ${body.transcript}`,
    `Image source: ${body.source}`,
    modeInstructions(body.mode),
  ].join("\n");

  return ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          { text: userText },
          { inlineData: { mimeType: image.mimeType, data: image.data } },
        ],
      },
    ],
    config: {
      systemInstruction: systemPrompt(),
      temperature: body.mode === "complete" ? 0 : 0.2,
      maxOutputTokens: body.mode === "complete" ? 256 : 1024,
      responseMimeType: "application/json",
      responseSchema,
      abortSignal: AbortSignal.timeout(28_000),
    },
  });
}

export async function POST(request: Request) {
  if (!configured()) {
    return bad(`${AGENT_NAME} is offline (no API key)`, 503);
  }

  let body: AgentRequest;
  try {
    body = (await request.json()) as AgentRequest;
  } catch {
    return bad(`${AGENT_NAME} could not read that request.`);
  }

  const sources: AgentSource[] = ["pdf", "ink", "viewport"];
  const modes: AgentMode[] = ["solve", "explain", "complete", "hint", "check"];
  if (!body || typeof body.transcript !== "string" || !body.transcript.trim()) {
    return bad(`Tell ${AGENT_NAME} what you want solved.`);
  }
  if (!sources.includes(body.source) || !modes.includes(body.mode)) {
    return bad(`${AGENT_NAME} could not read that request.`);
  }
  if (typeof body.imageBase64 !== "string" || !body.imageBase64) {
    return bad(`${AGENT_NAME} needs a picture of the question.`);
  }

  const image = parseDataUrl(body.imageBase64);
  if (!image) return bad(`${AGENT_NAME} could not read that picture.`);
  const bytes = Buffer.from(image.data, "base64").length;
  if (!bytes || bytes > MAX_IMAGE_BYTES) {
    return bad("That picture is too large. Select a smaller region.");
  }

  try {
    const request = { ...body, transcript: body.transcript.trim() };
    let response;
    try {
      response = await callGemini(request, image);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const busy = /UNAVAILABLE|high demand|503/.test(message);
      if (!busy) throw error;
      await new Promise((resolve) => setTimeout(resolve, 700));
      response = await callGemini(request, image);
    }
    const text = response.text;
    if (!text) return bad(`${AGENT_NAME} sent an empty response.`);
    const parsed = normalize(parseModelJson(text), body.mode);
    return Response.json(parsed);
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    console.error("agent route failed", timedOut ? "timeout" : error);
    return bad(
      timedOut
        ? `${AGENT_NAME} took too long. Try again.`
        : `${AGENT_NAME} couldn't reach the model. Try again.`,
      502,
    );
  }
}

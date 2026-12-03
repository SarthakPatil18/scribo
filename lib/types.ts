export type AgentSource = "pdf" | "ink" | "viewport";

/** Add `hint` or `check` here later without changing the request shape. */
export type AgentMode = "solve" | "explain" | "complete";

export type AgentRequest = {
  transcript: string;
  imageBase64: string;
  source: AgentSource;
  mode: AgentMode;
};

export type AgentStep = {
  title: string;
  latex: string;
  note: string | null;
};

export type AgentSuccess = {
  ok: true;
  problem: string;
  steps: AgentStep[];
  answer: string;
  answerLatex: string;
  speech: string;
  uncertain: boolean;
};

export type AgentFailure = {
  ok: false;
  reason: string;
};

export type AgentResponse = AgentSuccess | AgentFailure;

export type PageBox = {
  x: number;
  y: number;
  w: number;
  h: number;
  maxX: number;
  maxY: number;
};

export type CaptureResult = {
  imageBase64: string;
  source: AgentSource;
  bounds: PageBox;
  placement: "right" | "below";
};

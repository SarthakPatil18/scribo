"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Tldraw, createShapeId, toRichText, type Editor, type TLShapeId } from "tldraw";
import "tldraw/tldraw.css";
import "katex/dist/katex.min.css";
import { AGENT_NAME, CREATED_BY } from "@/lib/agent-name";
import { placeImage } from "@/lib/canvas-images";
import { captureForAgent, captureShapeImage } from "@/lib/capture";
import {
  findCompletionTarget,
  inkOnScreen,
  type CompletionTarget,
} from "@/lib/complete-equals";
import { insertCompletion, insertNote, insertSolution } from "@/lib/insert-solution";
import { applyNovaTheme } from "@/lib/nova-theme";
import { renderPdfFile } from "@/lib/pdf-pages";
import { analyzeTranscript, modeFromTranscript } from "@/lib/triggers";
import type { AgentResponse } from "@/lib/types";
import { useNovaVoice } from "./useNovaVoice";
import styles from "./canvas-board.module.css";

type Pill =
  | "listening"
  | "thinking"
  | "writing"
  | "muted"
  | "error"
  | "unsupported";

const TIP_KEY = "thinkcanvas-mic-tip";

let speechTail: Promise<void> = Promise.resolve();
const clipCache = new Map<string, Blob>();
const clipRequests = new Map<string, Promise<Blob | null>>();

function spokenLine(result: { speech: string; answer: string }): string {
  const spoken = result.speech.trim();
  if (spoken) return spoken;
  const answer = result.answer.trim();
  return answer ? `The answer is ${answer}.` : "";
}

function fetchClip(line: string): Promise<Blob | null> {
  const cached = clipCache.get(line);
  if (cached) return Promise.resolve(cached);
  const pending = clipRequests.get(line);
  if (pending) return pending;
  const request = (async () => {
    try {
      const response = await fetch("/api/speak", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: line }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!response.ok) return null;
      const blob = await response.blob();
      if (blob.size < 44) return null;
      clipCache.set(line, blob);
      return blob;
    } catch {
      return null;
    } finally {
      clipRequests.delete(line);
    }
  })();
  clipRequests.set(line, request);
  return request;
}

let audioCtx: AudioContext | null = null;

function audioContext(): AudioContext {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

function playClip(blob: Blob): Promise<boolean> {
  const ctx = audioContext();
  return new Promise((resolve) => {
    let settled = false;
    let started = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    void (async () => {
      try {
        if (ctx.state === "suspended") await ctx.resume();
        const copy = (await blob.arrayBuffer()).slice(0);
        const buffer = await ctx.decodeAudioData(copy);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => finish(true);
        source.start();
        started = true;
      } catch {
        finish(false);
      }
    })();
    window.setTimeout(() => finish(started), 20000);
  });
}

async function sayOnce(line: string): Promise<boolean> {
  const blob = await fetchClip(line);
  if (!blob) return false;
  return playClip(blob);
}

/** Queue spoken lines so the microphone stays quiet until she finishes. */
function speakNova(text: string): Promise<boolean> {
  const line = text.trim();
  if (!line || typeof window === "undefined") return Promise.resolve(false);
  const job = speechTail.then(() => sayOnce(line));
  speechTail = job.then(
    () => undefined,
    () => undefined,
  );
  return job.catch(() => false);
}

function idlePill(supported: boolean, micOn: boolean): Pill {
  if (!supported) return "unsupported";
  return micOn ? "listening" : "muted";
}

function pillLabel(status: Pill): string {
  switch (status) {
    case "listening":
      return `${AGENT_NAME} listening…`;
    case "thinking":
      return `${AGENT_NAME} thinking…`;
    case "writing":
      return `${AGENT_NAME} writing…`;
    case "muted":
      return `${AGENT_NAME} muted`;
    case "error":
      return `${AGENT_NAME} error`;
    case "unsupported":
      return "Voice needs Chrome/Edge — typing still works";
  }
}

export default function CanvasBoard({ licenseKey }: { licenseKey?: string }) {
  const editorRef = useRef<Editor | null>(null);
  const markRef = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const micOnRef = useRef(true);
  const errorToken = useRef(0);
  const lastHeard = useRef("");
  const pendingVoice = useRef("");
  const voiceTimer = useRef<number | null>(null);
  const runRef = useRef<(text: string, force: boolean) => void>(() => {});
  const completeRef = useRef<(editor: Editor) => void>(() => {});
  const completedKeys = useRef(new Set<string>());
  const pendingComplete = useRef(false);

  const [micOn, setMicOn] = useState(true);
  const [paused, setPaused] = useState(false);
  const [speakOn, setSpeakOn] = useState(true);
  const [status, setStatus] = useState<Pill>("listening");
  const [toast, setToast] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [configured, setConfigured] = useState(true);
  const [showKeyBanner, setShowKeyBanner] = useState(false);
  const [tip, setTip] = useState(false);
  const [draft, setDraft] = useState("");
  const [uploading, setUploading] = useState(false);

  micOnRef.current = micOn;

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((current) => (current === message ? null : current));
    }, 6000);
  }, []);

  const fail = useCallback(
    (message: string) => {
      setLastError(message);
      setStatus("error");
      showToast(message);
      const token = ++errorToken.current;
      window.setTimeout(() => {
        if (errorToken.current !== token) return;
        setStatus(idlePill(speechOkRef.current, micOnRef.current));
      }, 6000);
    },
    [showToast],
  );

  const speechOkRef = useRef(true);

  const { supported, interim } = useNovaVoice({
    micOn,
    paused,
    onFinal: (transcript) => {
      pendingVoice.current = `${pendingVoice.current} ${transcript}`.trim();
      if (voiceTimer.current) window.clearTimeout(voiceTimer.current);
      voiceTimer.current = window.setTimeout(() => {
        const text = pendingVoice.current;
        pendingVoice.current = "";
        runRef.current(text, false);
      }, 200);
    },
    onPermissionDenied: () => {
      setMicOn(false);
      setStatus("muted");
      showToast(`Microphone permission was blocked. You can still type to ${AGENT_NAME}.`);
    },
    onStarted: () => {
      setTip(false);
      try {
        window.localStorage.setItem(TIP_KEY, "1");
      } catch {
        /* private mode */
      }
    },
  });

  speechOkRef.current = supported;

  useEffect(() => {
    if (!supported) setStatus("unsupported");
  }, [supported]);

  useEffect(() => {
    const prime = () => {
      const ctx = audioContext();
      void ctx.resume();
    };
    window.addEventListener("pointerdown", prime);
    window.addEventListener("keydown", prime);
    return () => {
      window.removeEventListener("pointerdown", prime);
      window.removeEventListener("keydown", prime);
    };
  }, []);

  useEffect(() => {
    if (!speakOn) return;
    void fetchClip("Okay.");
  }, [speakOn]);

  useEffect(() => {
    try {
      if (!window.localStorage.getItem(TIP_KEY)) setTip(true);
    } catch {
      setTip(true);
    }
    return () => {
      if (voiceTimer.current) window.clearTimeout(voiceTimer.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/agent")
      .then((response) => response.json())
      .then((data: { configured?: boolean }) => {
        if (cancelled) return;
        const ok = data.configured !== false;
        setConfigured(ok);
        setShowKeyBanner(!ok);
      })
      .catch(() => {
        /* A failed status check is not the same as a missing key. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onMount = useCallback((editor: Editor) => {
    editorRef.current = editor;
    applyNovaTheme(editor);
    editor.updateInstanceState({ isGridMode: false });
    editor.user.updateUserPreferences({ colorScheme: "light" });

    let brushActive = false;
    let selectionKey = editor.getSelectedShapeIds().join("|");
    let completeTimer: number | null = null;
    const unlisten = editor.store.listen((entry) => {
      const brush = editor.getInstanceState().brush;
      const key = editor.getSelectedShapeIds().join("|");
      if (brush && brush.w > 6 && brush.h > 6) {
        markRef.current = { x: brush.x, y: brush.y, w: brush.w, h: brush.h };
        brushActive = true;
        selectionKey = key;
      } else if (brushActive && !brush) {
        brushActive = false;
        selectionKey = key;
      } else if (key !== selectionKey) {
        markRef.current = null;
        selectionKey = key;
      }
      const added = Object.values(entry.changes.added);
      const updated = Object.values(entry.changes.updated).map((pair) => pair[1]);
      const shapes = [...added, ...updated].filter(
        (record): record is typeof record & { typeName: "shape"; type: string; props: { isComplete?: boolean } } =>
          record.typeName === "shape" && record.meta?.createdBy !== CREATED_BY,
      );
      const stillDrawing = shapes.some(
        (record) => record.type === "draw" && record.props.isComplete === false,
      );
      if (stillDrawing) {
        if (completeTimer) window.clearTimeout(completeTimer);
        completeTimer = null;
        return;
      }
      const finished = shapes.some(
        (record) =>
          record.type === "text" ||
          (record.type === "draw" && record.props.isComplete !== false),
      );
      if (!finished) return;
      if (completeTimer) window.clearTimeout(completeTimer);
      completeTimer = window.setTimeout(() => {
        completeTimer = null;
        const current = editorRef.current;
        if (current) completeRef.current(current);
      }, 220);
    });
    return () => {
      if (completeTimer) window.clearTimeout(completeTimer);
      unlisten();
    };
  }, []);

  const runTranscript = useCallback(
    async (raw: string, force: boolean, autoTarget?: CompletionTarget) => {
      const editor = editorRef.current;
      const transcript = raw.trim();
      if (!editor || !transcript || busyRef.current) return;

      if (!autoTarget) {
        const stamp = transcript.toLowerCase();
        if (!force && stamp === lastHeard.current) return;
        lastHeard.current = stamp;
        window.setTimeout(() => {
          if (lastHeard.current === stamp) lastHeard.current = "";
        }, 1500);
      }

      const hasSelection = editor.getSelectedShapeIds().length > 0;
      let mode = modeFromTranscript(transcript);
      if (autoTarget) mode = "complete";
      if (!force && !autoTarget) {
        const decision = analyzeTranscript(transcript, hasSelection);
        if (decision.action === "ignore") return;
        if (decision.action === "note") {
          const line = `I'm listening. Select a question and say, ${AGENT_NAME}, help me solve this.`;
          if (speakOn) {
            setPaused(true);
            await new Promise((resolve) => window.setTimeout(resolve, 160));
          }
          await insertNote(
            editor,
            `I'm listening — select a question and say '${AGENT_NAME}, help me solve this'.`,
          );
          if (speakOn) {
            const heard = await speakNova(line);
            if (!heard) showToast("Voice is unavailable.");
          }
          setPaused(false);
          return;
        }
        mode = decision.mode;
      }

      if (!configured) {
        if (!autoTarget) await insertNote(editor, `${AGENT_NAME} is offline (no API key)`);
        return;
      }

      const completing = mode === "complete";
      const found = completing ? (autoTarget ?? findCompletionTarget(editor)) : null;
      const target = found && !completedKeys.current.has(found.key) ? found : null;
      if (autoTarget && !target) return;
      if (target) completedKeys.current.add(target.key);
      const dropKey = () => {
        if (target) completedKeys.current.delete(target.key);
      };

      busyRef.current = true;
      errorToken.current += 1;
      setPaused(true);
      setStatus("thinking");
      try {
        if (speakOn && !completing) {
          await new Promise((resolve) => window.setTimeout(resolve, 160));
          void speakNova("Okay.");
        }
        const captured = target
          ? {
              imageBase64: await captureShapeImage(editor, target.ids),
              source: "ink" as const,
              bounds: target.bounds,
              placement: "right" as const,
            }
          : await captureForAgent(editor, markRef.current);
        const response = await fetch("/api/agent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript,
            imageBase64: captured.imageBase64,
            source: captured.source,
            mode,
          }),
          signal: AbortSignal.timeout(30_000),
        });
        let payload: AgentResponse | null = null;
        try {
          payload = (await response.json()) as AgentResponse;
        } catch {
          payload = null;
        }
        if (!payload || !response.ok) {
          if (payload && payload.ok === false && /no API key/i.test(payload.reason)) {
            setConfigured(false);
            setShowKeyBanner(true);
            if (!autoTarget) {
              await insertNote(editor, `${AGENT_NAME} is offline (no API key)`);
            }
            setStatus(idlePill(speechOkRef.current, micOnRef.current));
            return;
          }
          if (autoTarget && response.ok && payload && payload.ok === false) {
            setStatus(idlePill(speechOkRef.current, micOnRef.current));
            return;
          }
          dropKey();
          if (payload && payload.ok === false) {
            if (speakOn) void speakNova(payload.reason);
            fail(payload.reason);
            return;
          }
          fail(`${AGENT_NAME} couldn't reach the server — try again`);
          if (speakOn) void speakNova("I couldn't reach the server. Try again.");
          return;
        }
        if (!payload.ok) {
          if (autoTarget) {
            setStatus(idlePill(speechOkRef.current, micOnRef.current));
            return;
          }
          dropKey();
          if (speakOn) void speakNova(payload.reason);
          fail(payload.reason);
          return;
        }
        setStatus("writing");
        if (completing) {
          await insertCompletion(
            editor,
            payload,
            target?.bounds ?? inkOnScreen(editor) ?? captured.bounds,
            target?.pen,
          );
        } else {
          await insertSolution(editor, payload, captured.bounds, captured.placement);
        }
        setStatus(idlePill(speechOkRef.current, micOnRef.current));
        if (speakOn) {
          const line = spokenLine(payload);
          if (line) {
            const heard = await speakNova(line);
            if (!heard) showToast("Voice is unavailable.");
          }
        }
      } catch {
        dropKey();
        if (autoTarget) {
          setStatus(idlePill(speechOkRef.current, micOnRef.current));
          return;
        }
        fail(`${AGENT_NAME} couldn't reach the server — try again`);
        if (speakOn) void speakNova("I couldn't reach the server. Try again.");
      } finally {
        await speechTail;
        busyRef.current = false;
        setPaused(false);
        if (pendingComplete.current) {
          pendingComplete.current = false;
          const current = editorRef.current;
          if (current) completeRef.current(current);
        }
      }
    },
    [configured, fail, showToast, speakOn],
  );
  runRef.current = runTranscript;

  const completeEquation = useCallback(
    (editor: Editor) => {
      if (busyRef.current) {
        pendingComplete.current = true;
        return;
      }
      if (!configured) return;
      const target = findCompletionTarget(editor);
      if (!target || completedKeys.current.has(target.key)) return;
      void runTranscript(target.transcript, true, target);
    },
    [configured, runTranscript],
  );
  completeRef.current = completeEquation;

  async function onUpload(file: File | undefined) {
    const editor = editorRef.current;
    if (!editor || !file) return;
    if (file.type && file.type !== "application/pdf") {
      showToast("Couldn't read that PDF — try another file");
      return;
    }
    setUploading(true);
    try {
      const pages = await renderPdfFile(file);
      if (pages.length === 0) {
        showToast("Couldn't read that PDF — try another file");
        return;
      }
      const viewport = editor.getViewportPageBounds();
      let x = viewport.x + 48;
      const top = viewport.y + 64;
      const ids: TLShapeId[] = [];
      editor.run(() => {
        pages.forEach((page, index) => {
          const labelId = createShapeId();
          editor.createShape({
            id: labelId,
            type: "text",
            x,
            y: top,
            props: {
              richText: toRichText(`Page ${index + 1}`),
              color: "black",
              size: "s",
              font: "sans",
              autoSize: true,
              scale: 1,
              textAlign: "start",
              w: 120,
            },
          });
          ids.push(labelId);
          const imageId = placeImage(editor, {
            src: page.png,
            x,
            y: top + 28,
            displayW: page.displayWidth,
            displayH: page.displayHeight,
            pixelW: page.pixelWidth,
            pixelH: page.pixelHeight,
            name: `Page ${index + 1}.png`,
            altText: `Page ${index + 1}`,
            meta: { source: "pdf", page: index + 1 },
          });
          ids.push(imageId);
          x += page.displayWidth + 24;
        });
      });
      const first = editor.getShapePageBounds(ids[0]);
      const last = editor.getShapePageBounds(ids[ids.length - 1]);
      if (first && last) {
        editor.zoomToBounds(
          {
            x: first.x,
            y: Math.min(first.y, last.y),
            w: last.maxX - first.x,
            h: Math.max(first.maxY, last.maxY) - Math.min(first.y, last.y),
          },
          { animation: { duration: 300 }, inset: 80 },
        );
      }
      editor.selectNone();
      markRef.current = null;
    } catch {
      showToast("Couldn't read that PDF — try another file");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function toggleMic() {
    if (!supported) return;
    setMicOn((on) => {
      const next = !on;
      if (status !== "thinking" && status !== "writing") {
        setStatus(next ? "listening" : "muted");
      }
      return next;
    });
  }

  return (
    <div
      className={`${styles.board} ${showKeyBanner ? styles.withBanner : ""} ${tip && supported ? styles.withTip : ""}`}
    >
      <div className={styles.stage}>
        <Tldraw
          licenseKey={licenseKey || undefined}
          persistenceKey="scribo-board"
          onMount={onMount}
          colorScheme="light"
          autoFocus
        />
      </div>

      <header className={styles.topbar}>
        <div className={styles.brandBlock}>
          <span className={styles.wordmark}>Scribo</span>
          <button
            type="button"
            className={`${styles.pill} ${styles[status]}`}
            onClick={() => {
              if (lastError) showToast(lastError);
            }}
            aria-live="polite"
          >
            <span className={styles.dot} aria-hidden />
            {pillLabel(status)}
          </button>
          {interim ? <span className={styles.heard}>{interim}</span> : null}
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.button}
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
          >
            <DocIcon />
            {uploading ? "Reading…" : "Upload PDF"}
          </button>
          <button
            type="button"
            className={`${styles.button} ${micOn && supported ? styles.buttonOn : ""}`}
            onClick={toggleMic}
            disabled={!supported}
            aria-pressed={micOn && supported}
          >
            <MicIcon />
            {supported ? (micOn ? "Mic on" : "Mic off") : "Mic unavailable"}
          </button>
          <button
            type="button"
            className={`${styles.button} ${speakOn ? styles.buttonOn : ""}`}
            onClick={() => setSpeakOn((on) => !on)}
            aria-pressed={speakOn}
            title={`Speak the final answer after ${AGENT_NAME} writes it`}
          >
            Read aloud
          </button>
        </div>
      </header>

      {tip && supported ? (
        <div className={styles.tip} role="status">
          <span>Allow microphone so {AGENT_NAME} can hear you</span>
          <button
            type="button"
            onClick={() => {
              setTip(false);
              try {
                window.localStorage.setItem(TIP_KEY, "1");
              } catch {
                /* ignore */
              }
            }}
          >
            Got it
          </button>
        </div>
      ) : null}

      {showKeyBanner ? (
        <div className={styles.banner} role="status">
          {AGENT_NAME} is offline: add GEMINI_API_KEY
        </div>
      ) : null}

      {toast ? (
        <div className={styles.toast} role="alert">
          {toast}
        </div>
      ) : null}

      <form
        className={styles.fallback}
        onSubmit={(event) => {
          event.preventDefault();
          const text = draft;
          setDraft("");
          void runTranscript(text, true);
        }}
      >
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          placeholder={`Type for ${AGENT_NAME} instead of talking…`}
          aria-label={`Type for ${AGENT_NAME} instead of talking`}
        />
      </form>

      <input
        ref={fileRef}
        className={styles.file}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(event) => {
          void onUpload(event.target.files?.[0]);
        }}
      />
    </div>
  );
}

function DocIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <path
        d="M4 1.5h5.2L13 5.3V14.5H4v-13z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path d="M9 1.8V5.4h3.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}

function MicIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
      <rect x="6" y="1.5" width="4" height="8" rx="2" fill="none" stroke="currentColor" strokeWidth="1.2" />
      <path d="M4 7.5a4 4 0 0 0 8 0M8 11.5V14.5M5.5 14.5h5" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

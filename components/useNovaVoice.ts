"use client";

import { useEffect, useRef, useState } from "react";

type RecEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

type Rec = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: RecEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onstart: (() => void) | null;
};

function recognitionCtor(): (new () => Rec) | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & {
    SpeechRecognition?: new () => Rec;
    webkitSpeechRecognition?: new () => Rec;
  };
  return host.SpeechRecognition || host.webkitSpeechRecognition || null;
}

export function speechRecognitionSupported(): boolean {
  return recognitionCtor() !== null;
}

export function useNovaVoice(options: {
  micOn: boolean;
  paused: boolean;
  onFinal: (transcript: string) => void;
  onPermissionDenied: () => void;
  onStarted: () => void;
}) {
  const [supported] = useState(speechRecognitionSupported);
  const [interim, setInterim] = useState("");
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || !options.micOn || options.paused) {
      setInterim("");
      return;
    }

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    let stopped = false;

    rec.onresult = (event) => {
      let finalText = "";
      let live = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript ?? "";
        if (event.results[i].isFinal) finalText += piece;
        else live += piece;
      }
      setInterim((live || finalText).trim());
      const text = finalText.trim();
      if (text) optionsRef.current.onFinal(text);
    };
    rec.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        optionsRef.current.onPermissionDenied();
      }
    };
    rec.onstart = () => {
      optionsRef.current.onStarted();
    };
    rec.onend = () => {
      if (stopped) return;
      window.setTimeout(() => {
        if (stopped) return;
        if (!optionsRef.current.micOn || optionsRef.current.paused) return;
        try {
          rec.start();
        } catch {
          /* Chrome throws if start() races an existing session. */
        }
      }, 250);
    };

    try {
      rec.start();
    } catch {
      /* start can throw if a previous session has not released the mic. */
    }

    return () => {
      stopped = true;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        /* already stopped */
      }
    };
  }, [options.micOn, options.paused, supported]);

  return { supported, interim };
}

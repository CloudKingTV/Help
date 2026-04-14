"use client";

/**
 * Thin wrapper over the browser's SpeechRecognition API.
 * Callers should handle the unsupported case by falling back to MediaRecorder
 * + /api/transcribe.
 */

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
};

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return !!(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export type VoiceSession = {
  stop: () => void;
};

export function startVoiceSession(handlers: {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError?: (reason: string) => void;
  onEnd?: () => void;
  lang?: string;
}): VoiceSession {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) throw new Error("SpeechRecognition not supported");
  const rec = new Ctor();
  rec.lang = handlers.lang ?? "en-US";
  rec.continuous = false;
  rec.interimResults = true;

  let finalText = "";
  rec.onresult = (ev) => {
    let interim = "";
    for (let i = 0; i < ev.results.length; i++) {
      const r = ev.results[i];
      const text = r[0].transcript;
      if (r.isFinal) finalText += text;
      else interim += text;
    }
    if (interim && handlers.onInterim) handlers.onInterim(interim);
  };
  rec.onerror = (ev) => handlers.onError?.(ev.error);
  rec.onend = () => {
    if (finalText.trim()) handlers.onFinal(finalText.trim());
    handlers.onEnd?.();
  };
  rec.start();

  return { stop: () => rec.stop() };
}

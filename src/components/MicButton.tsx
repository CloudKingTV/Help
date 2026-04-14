"use client";

import { useCallback, useRef, useState } from "react";
import { isSpeechRecognitionSupported, startVoiceSession, type VoiceSession } from "@/lib/speech/webspeech";

type Status = "idle" | "listening" | "scheduling" | "error";

export function MicButton() {
  const [status, setStatus] = useState<Status>("idle");
  const [interim, setInterim] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const sessionRef = useRef<VoiceSession | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const scheduleTask = useCallback(async (rawText: string) => {
    setStatus("scheduling");
    setInterim("");
    try {
      const createRes = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: rawText }),
      });
      if (!createRes.ok) throw new Error(`create failed: ${createRes.status}`);
      const { task } = (await createRes.json()) as { task: { id: string } };

      const scheduleRes = await fetch("/api/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task_id: task.id }),
      });
      if (!scheduleRes.ok) {
        const { error } = await scheduleRes.json().catch(() => ({ error: "unknown" }));
        throw new Error(error ?? "scheduling failed");
      }
      // Reload so the server component re-renders with the new task.
      window.location.reload();
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      setErrorMsg(message);
      setStatus("error");
    }
  }, []);

  const onFinal = useCallback(
    (text: string) => {
      setStatus("idle");
      void scheduleTask(text);
    },
    [scheduleTask],
  );

  const startWebSpeech = useCallback(() => {
    setErrorMsg(null);
    setInterim("");
    setStatus("listening");
    sessionRef.current = startVoiceSession({
      onInterim: setInterim,
      onFinal,
      onError: (reason) => {
        setErrorMsg(reason);
        setStatus("error");
      },
    });
  }, [onFinal]);

  const startFallbackRecorder = useCallback(async () => {
    setErrorMsg(null);
    setStatus("listening");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => chunks.push(ev.data);
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/webm" });
        const form = new FormData();
        form.append("audio", blob);
        const res = await fetch("/api/transcribe", { method: "POST", body: form });
        if (!res.ok) {
          setErrorMsg("transcription failed");
          setStatus("error");
          return;
        }
        const { text } = (await res.json()) as { text: string };
        if (text) void scheduleTask(text);
        else {
          setErrorMsg("empty transcript");
          setStatus("error");
        }
      };
      recorder.start();
      recorderRef.current = recorder;
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e));
      setStatus("error");
    }
  }, [scheduleTask]);

  const start = useCallback(() => {
    if (isSpeechRecognitionSupported()) startWebSpeech();
    else void startFallbackRecorder();
  }, [startWebSpeech, startFallbackRecorder]);

  const stop = useCallback(() => {
    sessionRef.current?.stop();
    recorderRef.current?.stop();
    sessionRef.current = null;
    recorderRef.current = null;
  }, []);

  return (
    <div className="rounded-xl border border-white/10 bg-panel p-5 flex flex-col items-center gap-4">
      <button
        type="button"
        onClick={status === "listening" ? stop : start}
        disabled={status === "scheduling"}
        className={
          "h-24 w-24 rounded-full flex items-center justify-center text-lg font-semibold transition " +
          (status === "listening"
            ? "bg-red-500 text-white"
            : status === "scheduling"
              ? "bg-white/20 text-white/80"
              : "bg-accent text-black hover:bg-white")
        }
      >
        {status === "listening" ? "Stop" : status === "scheduling" ? "…" : "Speak"}
      </button>
      <div className="text-sm text-white/70 text-center min-h-[1.25rem]">
        {status === "listening" && (interim ? `“${interim}”` : "Listening…")}
        {status === "scheduling" && "Claude is scheduling…"}
        {status === "idle" && "Tap and say something like: \"write the Q2 report this week\""}
        {status === "error" && errorMsg && <span className="text-red-400">{errorMsg}</span>}
      </div>
    </div>
  );
}

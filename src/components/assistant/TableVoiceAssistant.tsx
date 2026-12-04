"use client";

import { useRef, useState } from "react";
import { Mic, MicOff, Sparkles, Loader2 } from "lucide-react";

interface ToolCall {
  name: string;
  args: Record<string, unknown>;
  result: string;
}
interface Message {
  role: "user" | "assistant";
  content: string;
}
type Status = "idle" | "recording" | "transcribing" | "thinking" | "speaking" | "error";

const TOOL_LABELS: Record<string, string> = {
  get_weather: "Météo",
  get_route: "Itinéraire",
  play_music: "Musique",
  control_device: "Domotique",
  order_ride: "Covoiturage (Yango)",
  order_groceries: "Courses (Glovo)",
};

export default function TableVoiceAssistant({ tableId }: { tableId: string }) {
  const [status, setStatus] = useState<Status>("idle");
  const [messages, setMessages] = useState<Message[]>([]);
  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [error, setError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const busy = status === "transcribing" || status === "thinking" || status === "speaking";

  async function startRecording() {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        void handleRecordingStop(rec.mimeType || "audio/webm");
      };
      rec.start();
      recorderRef.current = rec;
      setStatus("recording");
    } catch {
      setError("Micro inaccessible. Autorisez l'accès au micro (HTTPS requis).");
      setStatus("error");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
    recorderRef.current = null;
  }

  async function handleRecordingStop(mimeType: string) {
    const blob = new Blob(chunksRef.current, { type: mimeType });
    chunksRef.current = [];
    setStatus("transcribing");
    try {
      const fd = new FormData();
      fd.append("audio", blob, "voice.webm");
      const r = await fetch(`/api/tables/${tableId}/assistant/transcribe`, { method: "POST", body: fd });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Transcription impossible");
      const userText: string = (d.text || "").trim();
      if (!userText) {
        setStatus("idle");
        return;
      }

      const withUser: Message[] = [...messages, { role: "user", content: userText }];
      setMessages(withUser);
      setStatus("thinking");

      const rr = await fetch(`/api/tables/${tableId}/assistant/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: withUser }),
      });
      const dd = await rr.json();
      if (!rr.ok) throw new Error(dd.error || "Assistant indisponible");

      const withAssistant: Message[] = [...withUser, { role: "assistant", content: dd.reply }];
      setMessages(withAssistant);
      setToolCalls(dd.toolCalls || []);
      setStatus("speaking");

      const sr = await fetch(`/api/tables/${tableId}/assistant/speak`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: dd.reply }),
      });
      if (sr.ok) {
        const audioBlob = await sr.blob();
        const url = URL.createObjectURL(audioBlob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setStatus("idle");
        };
        await audio.play().catch(() => setStatus("idle"));
      } else {
        setStatus("idle");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
      setStatus("error");
    }
  }

  const statusLabel: Record<Status, string> = {
    idle: "",
    recording: "Je vous écoute…",
    transcribing: "Transcription…",
    thinking: "Je réfléchis…",
    speaking: "Je réponds…",
    error: "",
  };

  return (
    <div className="mt-6">
      <div className="flex items-center gap-2 mb-3">
        <Sparkles className="w-5 h-5 text-[var(--color-accent-amber)]" />
        <h2 className="font-semibold text-[var(--color-text-primary)]">Parler à votre table</h2>
      </div>

      {/* Conversation */}
      <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-surface-card)] p-4 space-y-3 min-h-[120px]">
        {messages.length === 0 && !statusLabel[status] ? (
          <p className="text-sm text-[var(--color-text-tertiary)]">
            Appuyez sur « Parler » et posez une question : la météo, un itinéraire, la musique…
          </p>
        ) : (
          messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                  m.role === "user"
                    ? "bg-[var(--color-accent-amber)]/15 text-[var(--color-text-primary)]"
                    : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-primary)]"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))
        )}
        {toolCalls.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {toolCalls.map((t, i) => (
              <span
                key={i}
                className="rounded-full bg-[var(--color-accent-blue)]/15 text-[var(--color-accent-blue)] px-2.5 py-1 text-xs font-medium"
              >
                {TOOL_LABELS[t.name] || t.name} · {t.result.replace(/^\[simulé\]\s*/, "")}
              </span>
            ))}
          </div>
        )}
        {statusLabel[status] && (
          <p className="text-xs text-[var(--color-text-tertiary)] flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> {statusLabel[status]}
          </p>
        )}
        {error && <p className="text-sm text-[var(--color-error)]">{error}</p>}
      </div>

      {/* Bouton push-to-talk */}
      <div className="mt-4 flex items-center gap-3">
        <button
          onClick={status === "recording" ? stopRecording : startRecording}
          disabled={busy}
          className={`inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold transition-colors disabled:opacity-50 ${
            status === "recording"
              ? "bg-[var(--color-error)] text-white"
              : "bg-[var(--color-accent-amber)] text-black"
          }`}
        >
          {status === "recording" ? (
            <>
              <MicOff className="w-4 h-4" /> Arrêter
            </>
          ) : (
            <>
              <Mic className="w-4 h-4" /> Parler
            </>
          )}
        </button>
        {busy && <span className="text-sm text-[var(--color-text-tertiary)]">…</span>}
      </div>
    </div>
  );
}

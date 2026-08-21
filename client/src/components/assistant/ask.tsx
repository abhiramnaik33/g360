import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mic,
  Send,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { api } from "@/lib/api";

/**
 * The portal help desk.
 *
 * Deliberately not a chat transcript. A pandal organiser standing in a street
 * wants one answer, large enough to read at arm's length, not a scrollback to
 * hunt through. So the panel shows a single exchange at a time and earlier ones
 * are paged through with the arrows, the way you would flip index cards.
 *
 * Voice is first-class rather than bolted on: recording goes to Whisper on the
 * server, and the answer is spoken back through the browser's own voices.
 * Google has no Kannada voice, but most Indian devices ship one, so the reply
 * is spoken in Kannada when a kn voice exists and silently falls back rather
 * than failing loudly.
 */

const KANNADA = /[ಀ-೿]/;

const SUGGESTIONS = [
  "How do I register my pandal?",
  "How do I track my complaint?",
  "What documents do I need?",
  "ದೂರು ದಾಖಲಿಸುವುದು ಹೇಗೆ?",
];

type Exchange = { question: string; answer: string };

/** Picks the closest installed voice, preferring an Indian one. */
function pickVoice(kannada: boolean): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices?.() ?? [];
  if (!voices.length) return null;
  const wanted = kannada ? "kn" : "en";
  return (
    voices.find((v) => v.lang?.toLowerCase().startsWith(`${wanted}-in`)) ??
    voices.find((v) => v.lang?.toLowerCase().startsWith(wanted)) ??
    voices.find((v) => v.lang?.toLowerCase().startsWith("en-in")) ??
    voices.find((v) => v.lang?.toLowerCase().startsWith("en")) ??
    null
  );
}

export function AskAssistant() {
  const [available, setAvailable] = useState(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<Exchange[]>([]);
  const [cursor, setCursor] = useState(0);
  const [recording, setRecording] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const canRecord =
    typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
  const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;

  // The launcher stays hidden unless the server actually has a key configured,
  // so a missing GROQ_API_KEY degrades to "no assistant" rather than a button
  // that always errors.
  useEffect(() => {
    let cancelled = false;
    api
      .get<{ available: boolean }>("/assistant/status")
      .then((data) => {
        if (!cancelled) setAvailable(data.available);
      })
      .catch(() => {
        if (!cancelled) setAvailable(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const speak = useCallback(
    (text: string) => {
      if (!canSpeak || !text) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voice = pickVoice(KANNADA.test(text));
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.rate = 0.98;
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
    },
    [canSpeak],
  );

  const stopSpeaking = useCallback(() => {
    if (!canSpeak) return;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, [canSpeak]);

  const ask = useCallback(
    async (question: string) => {
      const text = question.trim();
      if (!text || pending) return;

      setPending(true);
      setError(null);
      setDraft("");
      stopSpeaking();

      try {
        // Only the last exchange travels back; the server trims further. This
        // is what keeps a long session inside the shared token budget.
        const previous = history.slice(0, 1).flatMap((h) => [
          { role: "user" as const, content: h.question },
          { role: "assistant" as const, content: h.answer },
        ]);

        const data = await api.post<{ reply: string; blocked: boolean }>(
          "/assistant/chat",
          { message: text, history: previous },
        );

        setHistory((prior) => [{ question: text, answer: data.reply }, ...prior].slice(0, 20));
        setCursor(0);
        speak(data.reply);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not reach the assistant");
      } finally {
        setPending(false);
      }
    },
    [history, pending, speak, stopSpeaking],
  );

  const startRecording = useCallback(async () => {
    if (!canRecord || recording) return;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/ogg";
      const media = new MediaRecorder(stream, { mimeType: mime });
      chunks.current = [];

      media.ondataavailable = (event) => {
        if (event.data.size) chunks.current.push(event.data);
      };

      media.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);

        const blob = new Blob(chunks.current, { type: mime });
        if (blob.size < 1200) {
          setError("That was too short to hear. Hold the mic while you speak.");
          return;
        }

        setPending(true);
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error("Could not read the recording"));
            reader.readAsDataURL(blob);
          });

          const data = await api.post<{ text: string }>("/assistant/speech", {
            audio: dataUrl,
          });
          setPending(false);

          if (data.text) await ask(data.text);
          else setError("I could not make out any words there.");
        } catch (cause) {
          setPending(false);
          setError(cause instanceof Error ? cause.message : "Voice input failed");
        }
      };

      recorder.current = media;
      media.start();
      setRecording(true);
    } catch {
      setError("I could not reach the microphone. Check the browser permission.");
    }
  }, [ask, canRecord, recording]);

  const stopRecording = useCallback(() => {
    recorder.current?.stop();
    recorder.current = null;
  }, []);

  if (!available) return null;

  const current = history[cursor] ?? null;

  return (
    <>
      {/* ---------------- Launcher ---------------- */}
      {open ? null : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-amber-500 px-4 py-3 text-sm font-bold text-slate-900 shadow-lg shadow-black/25 transition hover:bg-amber-400"
        >
          <Mic className="h-4 w-4" />
          Need assistance? I am here
        </button>
      )}

      {/* ---------------- Panel ---------------- */}
      {open ? (
        <div
          role="dialog"
          aria-label="Assistance"
          className="no-print fixed inset-x-3 bottom-3 z-50 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/50 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[26rem]"
        >
          <header className="flex items-center gap-2 border-b border-slate-800 px-4 py-2.5">
            <span className="flex h-2 w-2 shrink-0 rounded-full bg-amber-400" />
            <span className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300">
              Assistance
            </span>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                setOpen(false);
              }}
              aria-label="Close"
              className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          {/* One exchange at a time. */}
          <div className="max-h-[19rem] min-h-[9.5rem] overflow-y-auto px-4 py-4">
            {current ? (
              <>
                <p className="text-[11px] uppercase tracking-wider text-slate-500">
                  {current.question}
                </p>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-100">
                  {current.answer}
                </p>
              </>
            ) : pending ? (
              <p className="flex items-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Thinking
              </p>
            ) : (
              <>
                <p className="text-[15px] leading-relaxed text-slate-300">
                  Ask me anything — pandal permission, complaints, inspections,
                  immersion, or whatever else you are unsure about. You can type
                  or speak, in Kannada or English.
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => ask(s)}
                      className="rounded-full border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-500 hover:text-amber-300"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </>
            )}

            {error ? (
              <p className="mt-3 rounded-md bg-red-950 px-2.5 py-1.5 text-xs text-red-300">
                {error}
              </p>
            ) : null}
          </div>

          {/* Pager and playback, in place of a scrollback. */}
          {current ? (
            <div className="flex items-center gap-1 border-t border-slate-800 px-3 py-1.5">
              <button
                type="button"
                disabled={cursor >= history.length - 1}
                onClick={() => setCursor((c) => Math.min(c + 1, history.length - 1))}
                aria-label="Earlier answer"
                className="rounded p-1 text-slate-400 disabled:opacity-30 hover:bg-slate-800 hover:text-slate-100"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-[10px] tabular-nums text-slate-500">
                {history.length - cursor} of {history.length}
              </span>
              <button
                type="button"
                disabled={cursor <= 0}
                onClick={() => setCursor((c) => Math.max(c - 1, 0))}
                aria-label="Later answer"
                className="rounded p-1 text-slate-400 disabled:opacity-30 hover:bg-slate-800 hover:text-slate-100"
              >
                <ChevronRight className="h-4 w-4" />
              </button>

              {canSpeak ? (
                <button
                  type="button"
                  onClick={() => (speaking ? stopSpeaking() : speak(current.answer))}
                  className="ml-auto flex items-center gap-1.5 rounded px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-800 hover:text-amber-300"
                >
                  {speaking ? <Square className="h-3 w-3" /> : <Volume2 className="h-3.5 w-3.5" />}
                  {speaking ? "Stop" : "Listen"}
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Input. */}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              ask(draft);
            }}
            className="flex items-center gap-1.5 border-t border-slate-800 p-2"
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={recording ? "Listening" : "Type your question"}
              disabled={pending || recording}
              className="min-w-0 flex-1 bg-transparent px-2 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none disabled:opacity-60"
            />

            {canRecord ? (
              <button
                type="button"
                onClick={recording ? stopRecording : startRecording}
                disabled={pending && !recording}
                aria-label={recording ? "Stop recording" : "Speak your question"}
                className={
                  recording
                    ? "rounded-full bg-red-600 p-2 text-white"
                    : "rounded-full p-2 text-slate-400 hover:bg-slate-800 hover:text-amber-300 disabled:opacity-40"
                }
              >
                {recording ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
            ) : null}

            <button
              type="submit"
              disabled={!draft.trim() || pending || recording}
              aria-label="Send"
              className="rounded-full bg-amber-500 p-2 text-slate-900 disabled:opacity-30 hover:bg-amber-400"
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>
        </div>
      ) : null}
    </>
  );
}

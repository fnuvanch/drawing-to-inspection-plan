import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Send } from "lucide-react";
import { api } from "../api";
import { useBrandTheme } from "../lib/brand-theme";
import type { FloorChatMessage } from "../types";

const THREAD_KEY = "qa101_ask_thread";

interface ChatMessage {
  id: number;
  role: "user" | "system";
  text: string;
  meta?: string;
}

function threadId(): string {
  const existing = localStorage.getItem(THREAD_KEY);
  if (existing) return existing;
  const created = `ask-${crypto.randomUUID()}`;
  localStorage.setItem(THREAD_KEY, created);
  return created;
}

function toChatMessage(row: FloorChatMessage): ChatMessage {
  const role = row.role === "user" ? "user" : "system";
  return {
    id: row.id,
    role,
    text: row.body,
    meta: row.role === "user" ? "Sent" : `Delivered · ${row.provenance ?? "FROM CONTROL PLAN"}`,
  };
}

export default function AskPlanPage() {
  const { preset } = useBrandTheme();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 1,
      role: "system",
      text: "Ask for a gage ID, part number, CTQ list, plan release status, or overdue calibration tools.",
      meta: "Ready · SMS webhook at POST /api/floor/sms",
    },
  ]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeThread, setActiveThread] = useState(threadId);

  useEffect(() => {
    const id = threadId();
    setActiveThread(id);
    api
      .askThread(id)
      .then((rows) => {
        if (rows.length === 0) return;
        setMessages(rows.map(toChatMessage));
      })
      .catch(() => {
        /* keep welcome message */
      });
  }, []);

  async function send(event: FormEvent) {
    event.preventDefault();
    const question = draft.trim();
    if (!question) return;
    setDraft("");
    setBusy(true);
    try {
      const result = await api.askPlan(question, activeThread);
      setMessages(result.messages.map(toChatMessage));
    } catch (err) {
      setMessages((current) => [
        ...current,
        {
          id: Date.now() + 1,
          role: "system",
          text: err instanceof Error ? err.message : "Lookup failed",
          meta: "Not delivered",
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8F9FB]">
      <div className="mx-auto flex min-h-screen max-w-md flex-col border-x border-slate-200 bg-white">
        {/* Native Messaging Header */}
        <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-mono-num text-xs font-bold text-white"
            style={{ backgroundColor: "var(--brand, #D97706)" }}
          >
            {preset.initials}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">{preset.name} · Plan desk</p>
            <p className="font-mono-num text-[11px] text-slate-500">Shop-floor lookup · SMS-ready</p>
          </div>
        </header>

        {/* Thread Feed */}
        <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8F9FB] px-4 py-4">
          {messages.map((message) => (
            <div key={message.id} className={`t-drawer-in flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                  message.role === "user"
                    ? "ml-auto rounded-br-sm bg-[var(--brand,#D97706)] text-white"
                    : "mr-auto rounded-bl-sm border border-slate-200 bg-white text-slate-800"
                }`}
              >
                <p className="whitespace-pre-wrap">{message.text}</p>
                {message.meta ? (
                  <p
                    className={`mt-1 font-mono-num text-[10px] ${
                      message.role === "user" ? "text-white/80" : "text-slate-400"
                    }`}
                  >
                    {message.meta}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {/* Composer */}
        <form onSubmit={send} className="border-t border-slate-200 bg-white px-4 py-3">
          <div className="flex gap-2">
            <input
              className="t-focus h-10 flex-1 min-w-0 rounded-full border border-slate-300 bg-slate-50 px-4 text-sm text-slate-900 placeholder:text-slate-400"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Ask CTQs, gages, or part status…"
              aria-label="Ask the plan"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className="t-press t-focus inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--brand,#D97706)] px-4 text-xs font-semibold text-white hover:bg-[var(--brand-hover,#B45309)] disabled:opacity-50"
            >
              <Send size={13} aria-hidden="true" />
              <span>Send</span>
            </button>
          </div>
          <p className="mt-2.5 text-center text-[11px] text-slate-500">
            <Link className="font-semibold text-[var(--brand-text,#92400E)] hover:underline" to="/floor">
              Floor inspect
            </Link>
            {" · "}
            <Link className="font-semibold text-[var(--brand-text,#92400E)] hover:underline" to="/login">
              Engineer sign-in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}

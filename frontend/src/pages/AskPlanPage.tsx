import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { DEFAULT_THEME } from "../theme";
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
    meta: row.role === "user" ? "Sent" : `Delivered · ${row.provenance ?? "FROM THE SHOP DESK"}`,
  };
}

export default function AskPlanPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 1,
      role: "system",
      text: "Ask for a gage ID, a part number, CTQs, plan status, or which tools are cal-overdue.",
      meta: "Ready · SMS-ready webhook at POST /api/floor/sms",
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
        /* keep the welcome message if the thread cannot load */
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
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-canvas">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-accent text-sm font-semibold text-white">
          {DEFAULT_THEME.monogram}
        </span>
        <div>
          <p className="text-sm font-medium text-ink">{DEFAULT_THEME.customerName} Plan desk</p>
          <p className="text-xs text-muted">Shop floor · messaging lookup · SMS-ready</p>
        </div>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {messages.map((message) => (
          <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              className={`max-w-[85%] rounded-card px-3 py-2 text-sm leading-5 ${
                message.role === "user" ? "bg-accent text-white" : "bg-raised text-ink"
              }`}
            >
              <p className="whitespace-pre-wrap">{message.text}</p>
              {message.meta ? (
                <p className={`mt-1 text-[11px] ${message.role === "user" ? "text-white/80" : "text-muted"}`}>{message.meta}</p>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={send} className="border-t border-line bg-surface px-4 py-3">
        <div className="flex gap-2">
          <input
            className="h-11 flex-1 rounded-pill border border-line bg-canvas px-4 text-sm"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ask the plan or gage crib"
            aria-label="Ask the plan"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            className="h-11 rounded-pill bg-accent px-4 text-sm font-medium text-white disabled:opacity-50"
          >
            Send
          </button>
        </div>
        <p className="mt-2 text-center text-xs text-muted">
          Thread stays on this device after reload. A carrier can later POST {"{from, body}"} to /api/floor/sms.
        </p>
        <p className="mt-2 text-center text-xs text-muted">
          <Link className="text-accent hover:underline" to="/floor">
            Floor inspect
          </Link>
          {" · "}
          <Link className="text-accent hover:underline" to="/login">
            Engineer sign-in
          </Link>
        </p>
      </form>
    </div>
  );
}

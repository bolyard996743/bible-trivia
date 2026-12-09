"use client";

import { useState, type FormEvent } from "react";
import {
  REPORT_MESSAGE_MAX,
  REPORT_SAVED,
  REPORT_UNAVAILABLE,
  type ReportTopic,
} from "@/lib/report/problem";

function NoteForm({
  topic,
  label,
  prompt,
  testId,
  buttonClassName,
}: {
  topic: ReportTopic;
  label: string;
  prompt: string;
  testId: string;
  buttonClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (sending || message.trim().length === 0) return;
    setSending(true);
    setNote(null);
    try {
      const response = await fetch("/api/report-problem", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          topic,
          message,
          page: window.location.pathname,
        }),
      });
      const body = (await response.json()) as { ok?: boolean; message?: string };
      if (body.ok) {
        setMessage("");
        setNote(REPORT_SAVED);
        return;
      }
      setNote(typeof body.message === "string" && body.message.trim() ? body.message : REPORT_UNAVAILABLE);
    } catch {
      setNote(REPORT_UNAVAILABLE);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="grid gap-3">
      <button
        type="button"
        data-testid={testId}
        className={buttonClassName}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {label}
      </button>
      {open ? (
        <form onSubmit={(event) => void send(event)} className="grid gap-3" data-testid={`${testId}-form`}>
          <p className="text-lg text-ink">{prompt}</p>
          <label className="grid gap-2 text-lg text-ink" htmlFor={`${testId}-message`}>
            Your note
            <textarea
              id={`${testId}-message`}
              data-testid={`${testId}-message`}
              value={message}
              maxLength={REPORT_MESSAGE_MAX}
              required
              autoComplete="off"
              onChange={(event) => setMessage(event.target.value)}
              className="min-h-32 w-full rounded-2xl border border-line bg-parchment px-4 py-3 text-lg text-ink"
            />
          </label>
          <button
            type="submit"
            disabled={sending || message.trim().length === 0}
            className="rounded-2xl bg-grove px-4 text-lg font-semibold text-white disabled:opacity-50"
          >
            {sending ? "Sending…" : "Send"}
          </button>
          {note ? (
            <p data-testid={`${testId}-status`} className="text-lg text-ink">
              {note}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}

export function ContactUs() {
  return (
    <NoteForm
      topic="contact"
      label="Contact us"
      prompt="You do not need to share your name."
      testId="contact-us"
      buttonClassName="inline-flex items-center justify-start bg-transparent p-0 text-left text-lg text-grove-deep underline"
    />
  );
}

export function ReportProblem() {
  return (
    <NoteForm
      topic="problem"
      label="Report a problem"
      prompt="Tell us what went wrong. You do not need to share your name."
      testId="report-problem"
      buttonClassName="w-full rounded-2xl border border-grove px-4 text-lg text-grove-deep"
    />
  );
}

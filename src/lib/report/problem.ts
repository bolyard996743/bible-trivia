export const REPORT_MESSAGE_MAX = 2000;
export const REPORT_PAGE_MAX = 200;
export const REPORT_TOPICS = ["problem", "contact"] as const;

export type ReportTopic = (typeof REPORT_TOPICS)[number];

export const REPORT_SAVED = "Thank you. We received your note.";
export const REPORT_UNAVAILABLE = "We couldn't save that note just now. Please try again in a little while.";
export const REPORT_EMPTY = "Please tell us what happened.";
export const REPORT_TOO_LONG = "Please keep the note under 2000 characters.";

export type ProblemReport = {
  topic: ReportTopic;
  message: string;
  page: string | null;
};

export type ReportParse = { ok: true; report: ProblemReport } | { ok: false; message: string };

const PAGE = /^\/[A-Za-z0-9/_\-.~:?&=%+]{0,199}$/;

function cleanMessage(value: string): string {
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

function cleanPage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > REPORT_PAGE_MAX) return null;
  if (trimmed.includes("@") || !PAGE.test(trimmed)) return null;
  return trimmed;
}

/** Validates a report. A name or email is never required, and a bad page is dropped. */
export function parseProblemReport(body: unknown): ReportParse {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, message: REPORT_EMPTY };
  const record = body as { topic?: unknown; message?: unknown; page?: unknown };
  if (typeof record.message !== "string") return { ok: false, message: REPORT_EMPTY };
  if (record.message.length > REPORT_MESSAGE_MAX * 4) return { ok: false, message: REPORT_TOO_LONG };
  const message = cleanMessage(record.message);
  if (!message) return { ok: false, message: REPORT_EMPTY };
  if (message.length > REPORT_MESSAGE_MAX) return { ok: false, message: REPORT_TOO_LONG };

  let topic: ReportTopic = "problem";
  if (record.topic != null) {
    if (typeof record.topic !== "string" || !(REPORT_TOPICS as readonly string[]).includes(record.topic)) {
      return { ok: false, message: REPORT_EMPTY };
    }
    topic = record.topic as ReportTopic;
  }

  return { ok: true, report: { topic, message, page: cleanPage(record.page) } };
}

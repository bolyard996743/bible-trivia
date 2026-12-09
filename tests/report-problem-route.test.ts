import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { REPORT_EMPTY, REPORT_TOO_LONG, REPORT_UNAVAILABLE, parseProblemReport } from "@/lib/report/problem";

const getServiceRoleClient = vi.hoisted(() => vi.fn());

vi.mock("@/lib/account/service-role", () => ({
  getServiceRoleClient: () => getServiceRoleClient(),
}));

import { POST } from "@/app/api/report-problem/route";

function hiddenAddress(): string {
  return ["BolyardGarage", "gmail.com"].join(String.fromCharCode(64));
}

function readSourceTree(dir: string): string {
  let text = "";
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      text += readSourceTree(full);
      continue;
    }
    if (/\.(ts|tsx|js|jsx|css|json|sql|md)$/.test(name)) text += readFileSync(full, "utf8");
  }
  return text;
}

function request(body: unknown, init?: { origin?: string; host?: string; raw?: string }) {
  return new Request("http://localhost/api/report-problem", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: init?.host ?? "localhost",
      ...(init?.origin ? { origin: init.origin } : {}),
    },
    body: init?.raw ?? JSON.stringify(body),
  });
}

describe("problem report validation", () => {
  it("accepts a short note without personal information", () => {
    const parsed = parseProblemReport({
      topic: "problem",
      message: "  The next button did nothing.  ",
      page: "/daily",
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.report).toEqual({
      topic: "problem",
      message: "The next button did nothing.",
      page: "/daily",
    });
    expect(JSON.stringify(parsed.report)).not.toContain(hiddenAddress());
  });

  it("drops a page that is not a path and rejects an empty or oversized note", () => {
    const dropped = parseProblemReport({ message: "Stuck on a verse.", page: `see ${hiddenAddress()}` });
    expect(dropped.ok).toBe(true);
    if (!dropped.ok) return;
    expect(dropped.report.page).toBeNull();
    expect(dropped.report.topic).toBe("problem");

    expect(parseProblemReport({ message: "   " }).ok).toBe(false);
    expect(parseProblemReport({}).ok).toBe(false);
    expect(parseProblemReport(null)).toEqual({ ok: false, message: REPORT_EMPTY });
    expect(parseProblemReport({ message: "Hi", topic: "newsletter" })).toEqual({ ok: false, message: REPORT_EMPTY });
    const tooLong = parseProblemReport({ message: "a".repeat(2001) });
    expect(tooLong).toEqual({ ok: false, message: REPORT_TOO_LONG });
  });
});

describe("POST /api/report-problem", () => {
  beforeEach(() => {
    getServiceRoleClient.mockReset();
  });

  it("stores the note and does not echo it back", async () => {
    const rows: unknown[] = [];
    getServiceRoleClient.mockReturnValue({
      from(table: string) {
        return {
          insert(row: unknown) {
            rows.push({ table, row });
            return Promise.resolve({ error: null });
          },
        };
      },
    });
    const response = await POST(request({ topic: "contact", message: "Hello from the form", page: "/privacy" }));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok?: boolean; message?: string };
    expect(body).toEqual({ ok: true });
    expect(JSON.stringify(body)).not.toContain("Hello from the form");
    expect(rows).toEqual([
      {
        table: "problem_reports",
        row: { topic: "contact", message: "Hello from the form", page: "/privacy" },
      },
    ]);
  });

  it("stays quiet when the table is not there yet or the service is not configured", async () => {
    getServiceRoleClient.mockReturnValue(null);
    const missingClient = await POST(request({ message: "A note" }));
    expect(missingClient.status).toBe(503);
    expect(await missingClient.json()).toEqual({ ok: false, available: false, message: REPORT_UNAVAILABLE });

    getServiceRoleClient.mockReturnValue({
      from() {
        return {
          insert() {
            return Promise.resolve({ error: { code: "PGRST205", message: "Could not find the table in the schema cache" } });
          },
        };
      },
    });
    const missingTable = await POST(request({ message: "A note" }));
    expect(missingTable.status).toBe(503);
    expect(await missingTable.json()).toMatchObject({ ok: false, available: false });

    getServiceRoleClient.mockReturnValue({
      from() {
        return {
          insert() {
            return Promise.reject(new Error("network"));
          },
        };
      },
    });
    const failed = await POST(request({ message: "A note" }));
    expect(failed.status).toBe(500);
    expect(JSON.stringify(await failed.json())).not.toContain("network");
  });

  it("refuses a bad note and a cross-origin post", async () => {
    const empty = await POST(request({ message: " " }));
    expect(empty.status).toBe(400);
    const broken = await POST(request({}, { raw: "not-json" }));
    expect(broken.status).toBe(400);
    const foreign = await POST(request({ message: "A note" }, { origin: "https://example.test", host: "localhost" }));
    expect(foreign.status).toBe(403);
    expect(getServiceRoleClient).not.toHaveBeenCalled();
  });

  it("keeps the address out of the app source, the migration, and this route", () => {
    const address = hiddenAddress();
    const source = readSourceTree(path.join(process.cwd(), "src"));
    const migration = readFileSync(
      path.join(process.cwd(), "supabase/migrations/20261209120000_problem_reports.sql"),
      "utf8",
    );
    expect(source).not.toContain(address);
    expect(source).not.toContain("mailto:");
    expect(source).not.toContain(address.split("@")[0] ?? "");
    expect(source).not.toContain("gmail.com");
    expect(migration).not.toContain(address);
    expect(migration).not.toContain("gmail.com");
    expect(migration).toContain("create table if not exists public.problem_reports");
    expect(migration).toContain("enable row level security");
  });
});

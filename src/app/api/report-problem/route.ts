import { getServiceRoleClient } from "@/lib/account/service-role";
import { privateJson, schemaMissing } from "@/lib/devotion/comment-http";
import { parseProblemReport, REPORT_EMPTY, REPORT_UNAVAILABLE } from "@/lib/report/problem";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return privateJson({ ok: false, message: REPORT_UNAVAILABLE }, 403);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return privateJson({ ok: false, message: REPORT_EMPTY }, 400);
  }

  const parsed = parseProblemReport(body);
  if (!parsed.ok) return privateJson({ ok: false, message: parsed.message }, 400);

  const client = getServiceRoleClient();
  if (!client) return privateJson({ ok: false, available: false, message: REPORT_UNAVAILABLE }, 503);

  try {
    const inserted = await client.from("problem_reports").insert({
      topic: parsed.report.topic,
      message: parsed.report.message,
      page: parsed.report.page,
    });
    if (schemaMissing(inserted.error)) {
      return privateJson({ ok: false, available: false, message: REPORT_UNAVAILABLE }, 503);
    }
    if (inserted.error) return privateJson({ ok: false, message: REPORT_UNAVAILABLE }, 500);
  } catch {
    return privateJson({ ok: false, message: REPORT_UNAVAILABLE }, 500);
  }

  return privateJson({ ok: true });
}

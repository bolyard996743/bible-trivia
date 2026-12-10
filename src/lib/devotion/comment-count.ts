import type { PublicComment } from "@/lib/devotion/comment-types";

/** How many comments are on this devotion. Null when the count cannot be read. */
export async function readDevotionCommentCount(devotionDate: string, fetchImpl: typeof fetch = fetch): Promise<number | null> {
  try {
    const response = await fetchImpl(`/api/devotion/comments?date=${encodeURIComponent(devotionDate)}`, {
      cache: "no-store",
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { available?: boolean; comments?: PublicComment[] };
    if (body.available === false) return null;
    if (!Array.isArray(body.comments)) return null;
    return body.comments.length;
  } catch {
    return null;
  }
}

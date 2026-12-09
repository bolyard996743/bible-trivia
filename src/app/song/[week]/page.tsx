import type { Metadata } from "next";
import { SongStudyView } from "@/components/SongStudyView";
import { dateFromSeasonParam } from "@/lib/season";
import { selectSongOfWeek } from "@/lib/song/select";
import { studyForTitle } from "@/lib/song/study";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Song of the Week · Noble Bereans",
  description: "A weekly song from Bolyard Garage.",
};

/** `YYYY-MM-DD` is that Chicago day. `1` is the week of 2026-12-07. */
function dateForSongParam(week: string): Date {
  const dated = dateFromSeasonParam(week);
  if (dated) return dated;
  if (/^[1-9]\d{0,3}$/.test(week)) {
    const weekNumber = Number(week);
    const date = new Date(Date.UTC(2026, 11, 7, 18, 0, 0));
    date.setUTCDate(date.getUTCDate() + (weekNumber - 1) * 7);
    return date;
  }
  return new Date();
}

export default async function SongWeekPage({ params }: { params: Promise<{ week: string }> }) {
  const { week } = await params;
  const song = selectSongOfWeek(dateForSongParam(week));
  return <SongStudyView song={song} study={studyForTitle(song.title)} />;
}

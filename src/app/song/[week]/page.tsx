import type { Metadata } from "next";
import { SongStudyView } from "@/components/SongStudyView";
import { dateFromSeasonParam } from "@/lib/season";
import { selectSongOfWeek } from "@/lib/song/select";
import { studyForTitle } from "@/lib/song/study";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const metadata: Metadata = {
  title: "Song of the Week · Noble Bereans",
  description: "A weekly song from Bolyard Garage, with a study still being written.",
};

export default async function SongWeekPage({ params }: { params: Promise<{ week: string }> }) {
  const { week } = await params;
  const now = dateFromSeasonParam(week) ?? new Date();
  const song = selectSongOfWeek(now);
  return <SongStudyView song={song} study={studyForTitle(song.title)} />;
}

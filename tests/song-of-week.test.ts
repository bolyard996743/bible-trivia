// @vitest-environment happy-dom
import fs from "fs";
import path from "path";
import { createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import scheduleFile from "../content/song-of-week/schedule.json";
import songsFile from "../content/song-of-week/songs.json";
import { dateFromSeasonParam, easterSunday } from "@/lib/season";
import { songDetails, selectSongOfWeek, spotifyEmbedUrl, trackIdFromSpotifyUrl } from "@/lib/song/select";
import { studyForTitle } from "@/lib/song/study";
import type { SongOfWeek } from "@/lib/song/types";

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children?: ReactNode }) =>
    createElement("a", { ...props, href }, children),
}));

import { SongOfWeekCard } from "@/components/SongOfWeekCard";
import { SongStudyView } from "@/components/SongStudyView";
import SongWeekPage from "@/app/song/[week]/page";

const schedule = scheduleFile as { weekStart: string; title: string; spotifyUrl: string }[];
const songs = (songsFile as { songs: { title: string; mainPassage?: string | null; storySummary?: string | null }[] }).songs;
const EASTER_TITLE = "The Foolishness of Babylon (Corinthians)";
const CHRISTMAS_TITLE = "Healing in His Hands (Luke)";

let root: Root | null = null;

function render(node: ReactNode) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return container;
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

function onDay(isoDay: string): Date {
  const date = dateFromSeasonParam(isoDay);
  if (!date) throw new Error(isoDay);
  return date;
}

function daysOf(start: string, count: number): string[] {
  const [year, month, day] = start.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const next = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, (day ?? 1) + index));
    const monthText = String(next.getUTCMonth() + 1).padStart(2, "0");
    const dayText = String(next.getUTCDate()).padStart(2, "0");
    return `${next.getUTCFullYear()}-${monthText}-${dayText}`;
  });
}

function chicagoClock(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  let hour = pick("hour");
  if (hour === "24") hour = "00";
  return { weekday: pick("weekday"), year: pick("year"), month: pick("month"), day: pick("day"), hour, minute: pick("minute") };
}

function expectFilled(song: SongOfWeek) {
  expect(song.title.trim().length).toBeGreaterThan(0);
  expect(song.story.trim().length).toBeGreaterThan(0);
  expect(song.artist).toBe("Bolyard Garage");
}

describe("song of the week selection", () => {
  it("uses the schedule entry and metadata for the week of Dec 7-13, 2026", () => {
    const fire = songs.find((song) => song.title === schedule[0]?.title);
    expect(fire?.mainPassage?.trim()).toBeTruthy();
    expect(fire?.storySummary?.trim()).toBeTruthy();
    for (const day of daysOf("2026-12-07", 7)) {
      const song = selectSongOfWeek(onDay(day));
      expect(song.weekNumber).toBe(1);
      expect(song.weekStart).toBe("2026-12-07");
      expect(song.title).toBe("Fire on the Mountain (Kings 1)");
      expect(song.artist).toBe("Bolyard Garage");
      expect(song.reference).toBe(fire?.mainPassage?.trim());
      expect(song.story).toBe(fire?.storySummary?.trim());
      expect(song.spotifyUrl).toBe(schedule[0]?.spotifyUrl);
      expect(song.trackId).toBe("5uWPYpCCO78N1ud8jDBJBa");
      expect(song.embedUrl).toBe(spotifyEmbedUrl("5uWPYpCCO78N1ud8jDBJBa"));
      expect(song.hasStudy).toBe(false);
    }
  });

  it("gives the week that contains December 25 to Healing in His Hands", () => {
    for (const day of daysOf("2026-12-21", 7)) {
      const song = selectSongOfWeek(onDay(day));
      expect(song.weekStart).toBe("2026-12-21");
      expect(song.title).toBe(CHRISTMAS_TITLE);
    }
    const later = selectSongOfWeek(onDay("2028-12-25"));
    expect(later.weekStart).toBe("2028-12-25");
    expect(later.title).toBe(CHRISTMAS_TITLE);
    expect(schedule[3]?.title).not.toBe(CHRISTMAS_TITLE);
  });

  it("gives the week that contains Easter Sunday to The Foolishness of Babylon", () => {
    expect(easterSunday(2027)).toEqual({ year: 2027, month: 3, day: 28 });
    for (const day of daysOf("2027-03-22", 7)) {
      const song = selectSongOfWeek(onDay(day));
      expect(song.weekStart).toBe("2027-03-22");
      expect(song.title).toBe(EASTER_TITLE);
    }
    const later = selectSongOfWeek(onDay("2028-04-10"));
    expect(later.title).toBe(EASTER_TITLE);
    expect(later.weekStart).toBe("2028-04-10");
    expect(schedule[18]?.title).not.toBe(EASTER_TITLE);
    const before = selectSongOfWeek(onDay("2026-04-05"));
    expect(before.title).toBe(EASTER_TITLE);
    expect(before.weekStart).toBe("2026-03-30");
  });

  it("loops week 53 to the first song and loops a date before the start", () => {
    const looped = selectSongOfWeek(onDay("2027-12-06"));
    expect(looped.weekNumber).toBe(53);
    expect(looped.weekStart).toBe("2027-12-06");
    expect(looped.title).toBe(schedule[0]?.title);
    expect(looped.spotifyUrl).toBe(schedule[0]?.spotifyUrl);

    const before = selectSongOfWeek(onDay("2026-11-30"));
    expect(before.weekNumber).toBe(0);
    expect(before.weekStart).toBe("2026-11-30");
    expect(before.title).toBe(schedule[51]?.title);
    expect(before.spotifyUrl).toBe(schedule[51]?.spotifyUrl);
  });

  it("keeps Sunday night and Monday morning on their own Chicago weeks, including daylight time", () => {
    const sunday = new Date("2026-12-14T05:30:00.000Z");
    const monday = new Date("2026-12-14T06:30:00.000Z");
    expect(chicagoClock(sunday)).toMatchObject({ weekday: "Sun", month: "12", day: "13", hour: "23", minute: "30" });
    expect(chicagoClock(monday)).toMatchObject({ weekday: "Mon", month: "12", day: "14", hour: "00", minute: "30" });
    expect(selectSongOfWeek(sunday).title).toBe("Fire on the Mountain (Kings 1)");
    expect(selectSongOfWeek(sunday).weekStart).toBe("2026-12-07");
    expect(selectSongOfWeek(monday).title).toBe("Belly of the Deep (Jonah)");
    expect(selectSongOfWeek(monday).weekStart).toBe("2026-12-14");

    const springSunday = new Date("2027-03-15T04:30:00.000Z");
    const springMonday = new Date("2027-03-15T05:30:00.000Z");
    expect(chicagoClock(springSunday)).toMatchObject({ weekday: "Sun", month: "03", day: "14", hour: "23", minute: "30" });
    expect(chicagoClock(springMonday)).toMatchObject({ weekday: "Mon", month: "03", day: "15", hour: "00", minute: "30" });
    expect(selectSongOfWeek(springSunday).title).toBe("Be Strong (Joshua)");
    expect(selectSongOfWeek(springSunday).weekStart).toBe("2027-03-08");
    expect(selectSongOfWeek(springMonday).title).toBe("Bloody Wheel (Judges)");
    expect(selectSongOfWeek(springMonday).weekStart).toBe("2027-03-15");
  });

  it("never returns an empty song, and a missing song omits the reference", () => {
    const samples = [
      onDay("2026-12-07"),
      onDay("2026-12-25"),
      onDay("2027-03-28"),
      onDay("2027-12-06"),
      onDay("2026-11-30"),
      onDay("2020-01-06"),
      onDay("2035-08-04"),
      new Date(Number.NaN),
      new Date("not-a-date"),
    ];
    for (const date of samples) expectFilled(selectSongOfWeek(date));
    expect(selectSongOfWeek(new Date(Number.NaN)).title).toBe(schedule[0]?.title);

    const missing = songDetails("Not a scheduled song");
    expect(missing.reference).toBeNull();
    expect(missing.story).toBe("Story coming soon");
    expect(trackIdFromSpotifyUrl("https://open.spotify.com/track/5uWPYpCCO78N1ud8jDBJBa")).toBe("5uWPYpCCO78N1ud8jDBJBa");
    expect(trackIdFromSpotifyUrl("not a url")).toBeNull();
  });

  it("has no ready study text, so the study button stays hidden", () => {
    for (const entry of schedule) expect(studyForTitle(entry.title)).toBeNull();
    const song = selectSongOfWeek(onDay("2026-12-07"));
    const markup = renderToStaticMarkup(createElement(SongOfWeekCard, { song }));
    expect(markup).toContain("Fire on the Mountain (Kings 1)");
    expect(markup).toContain("Bolyard Garage");
    expect(markup).toContain(song.reference);
    expect(markup).toContain("Play Fire on the Mountain (Kings 1)");
    expect(markup).not.toContain("Study this song");
    expect(markup).not.toContain("<iframe");
    expect(markup).not.toContain("open.spotify.com/embed");

    const container = render(createElement(SongOfWeekCard, { song }));
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("[data-testid=song-study-link]")).toBeNull();
    const play = container.querySelector("[data-testid=song-play]");
    if (!(play instanceof HTMLButtonElement)) throw new Error("missing play button");
    expect(play.getAttribute("aria-label")).toBe("Play Fire on the Mountain (Kings 1)");
    act(() => {
      play.click();
    });
    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    expect(iframe?.getAttribute("src")).toBe("https://open.spotify.com/embed/track/5uWPYpCCO78N1ud8jDBJBa");
    expect(iframe?.getAttribute("loading")).toBe("lazy");
    expect(iframe?.getAttribute("title")).toBe("Fire on the Mountain (Kings 1) by Bolyard Garage");
    expect(iframe?.getAttribute("width")).toBe("100%");
  });

  it("still shows a card when the song fields are blank", () => {
    const song = selectSongOfWeek(onDay("2026-12-07"));
    const blank: SongOfWeek = {
      ...song,
      title: " ",
      artist: " ",
      reference: " ",
      story: " ",
      embedUrl: "",
      hasStudy: false,
    };
    const container = render(createElement(SongOfWeekCard, { song: blank }));
    expect(container.textContent).toContain("Song of the Week");
    expect(container.textContent).toContain("Bolyard Garage");
    expect(container.textContent).toContain("Story coming soon");
    expect(container.querySelector("[data-testid=song-reference]")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("[data-testid=song-study-link]")).toBeNull();
  });

  it("shows the study link only when that week has study text", () => {
    const song = selectSongOfWeek(onDay("2026-12-21"));
    const container = render(createElement(SongOfWeekCard, { song: { ...song, hasStudy: true } }));
    const link = container.querySelector("[data-testid=song-study-link]");
    expect(link?.getAttribute("href")).toBe("/song/2026-12-21");
    expect(link?.textContent).toBe("Study this song");
  });

  it("shows a gentle placeholder on the study route", async () => {
    const song = selectSongOfWeek(onDay("2026-12-07"));
    const markup = renderToStaticMarkup(createElement(SongStudyView, { song, study: null }));
    expect(markup).toContain("Study coming soon");
    expect(markup).toContain(song.title);
    expect(markup).not.toContain("Study this song");

    const page = renderToStaticMarkup(await SongWeekPage({ params: Promise.resolve({ week: "2026-12-07" }) }));
    expect(page).toContain("Study coming soon");
    expect(page).toContain("Fire on the Mountain (Kings 1)");
    expect(page).toContain("Bolyard Garage");

    const easter = renderToStaticMarkup(await SongWeekPage({ params: Promise.resolve({ week: "2027-03-22" }) }));
    expect(easter).toContain(EASTER_TITLE);
    expect(easter).toContain("Study coming soon");

    const cardSource = fs.readFileSync(path.join(process.cwd(), "src/components/SongOfWeekCard.tsx"), "utf8");
    const playerSource = fs.readFileSync(path.join(process.cwd(), "src/components/SongPlayer.tsx"), "utf8");
    expect(cardSource + playerSource).not.toMatch(/songs\.json|schedule\.json|API_BIBLE|selectSongOfWeek/);
  });
});

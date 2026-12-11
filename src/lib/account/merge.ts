import { stageRank } from "../curriculum";
import { earnedFirstTryIds } from "../game/badges";
import { mergeBadgeRetries } from "../game/badge-retry";
import { knowledgeStage } from "../game/progression";
import { TIERS, type AttemptState, type GameProgress, type KnowledgeStage, type Tier } from "../game/types";
import type { VerseMark } from "../bible/marks";
import { mergeDailyRecords, normalizeDailyBadges, type DailyBadgeRecord, type DailyChallengeRecord } from "../play/daily-streak";
import { mergeVerseStreaks } from "../play/verse-streak";
import type { StoredState } from "../storage";
import { isAccountAge } from "./policy";
import { validateUsername } from "./username";

export type MergeResult = {
  state: StoredState | null;
  marks: VerseMark[];
  /** False when the device belongs to a child, or there is nothing to upload. */
  upload: boolean;
};

function pathScore(cycle: number, tier: Tier): number {
  const tierIndex = Math.max(0, TIERS.indexOf(tier));
  return (Math.max(1, cycle) - 1) * TIERS.length + tierIndex;
}

function missMap(progress: GameProgress | undefined): Record<string, number> {
  return progress?.missCounts ?? {};
}

function maxMisses(left: GameProgress | undefined, right: GameProgress | undefined): Record<string, number> {
  const merged: Record<string, number> = {};
  for (const [id, count] of Object.entries(missMap(left))) merged[id] = count;
  for (const [id, count] of Object.entries(missMap(right))) {
    merged[id] = Math.max(merged[id] ?? 0, count);
  }
  return merged;
}

function unionIds(left: string[] | undefined, right: string[] | undefined): string[] {
  return [...new Set([...(left ?? []), ...(right ?? [])])];
}

function furtherStage(left?: KnowledgeStage, right?: KnowledgeStage): KnowledgeStage {
  const a = left ?? "Seed";
  const b = right ?? "Seed";
  return stageRank(a) >= stageRank(b) ? a : b;
}

function earlierStage(left?: KnowledgeStage, right?: KnowledgeStage): KnowledgeStage | undefined {
  if (!left) return right;
  if (!right) return left;
  return stageRank(left) <= stageRank(right) ? left : right;
}

function preferAttempt(local: GameProgress, remote: GameProgress): AttemptState | null {
  if ("openAttempt" in local) return local.openAttempt ?? null;
  return remote.openAttempt ?? null;
}

export function mergeLadderProgress(local: GameProgress, remote: GameProgress): GameProgress {
  const stage = furtherStage(local.stage, remote.stage);
  return {
    cycle: local.cycle,
    tier: local.tier,
    masteredIds: unionIds(local.masteredIds, remote.masteredIds),
    missCounts: maxMisses(local, remote),
    streak: Math.max(local.streak, remote.streak),
    bestStreak: Math.max(local.bestStreak, remote.bestStreak),
    seasonMasteredCount: Math.max(local.seasonMasteredCount, remote.seasonMasteredCount),
    stage,
    seasonId: local.seasonId ?? remote.seasonId ?? "season-1",
    clearedTopics: unionIds(local.clearedTopics, remote.clearedTopics),
    clearedBooks: unionIds(local.clearedBooks, remote.clearedBooks),
    firstTryIds: unionIds(earnedFirstTryIds(local), earnedFirstTryIds(remote)),
    mapOrigin: earlierStage(local.mapOrigin, remote.mapOrigin),
    scoredIds: unionIds(local.scoredIds, remote.scoredIds),
    placementIds: unionIds(local.placementIds, remote.placementIds),
    draw: Math.max(local.draw ?? 0, remote.draw ?? 0),
    points: Math.max(local.points ?? 0, remote.points ?? 0),
    openAttempt: preferAttempt(local, remote),
    badgeRetries: mergeBadgeRetries(local.badgeRetries, remote.badgeRetries),
  };
}

function laterChallenge(
  local?: DailyChallengeRecord | null,
  remote?: DailyChallengeRecord | null,
): DailyChallengeRecord | null | undefined {
  if (!local) return remote ?? undefined;
  if (!remote) return local;
  return local.day >= remote.day ? local : remote;
}

function unionDailyBadges(local?: DailyBadgeRecord[], remote?: DailyBadgeRecord[]): DailyBadgeRecord[] | undefined {
  return normalizeDailyBadges([...(remote ?? []), ...(local ?? [])]);
}

function laterDate(left: string | null | undefined, right: string | null | undefined): string | null {
  if (!left) return right ?? null;
  if (!right) return left;
  return left >= right ? left : right;
}

function mergeMarks(localMarks: VerseMark[], remoteMarks: VerseMark[]): VerseMark[] {
  const byId = new Map<string, VerseMark>();
  for (const mark of [...localMarks, ...remoteMarks]) {
    const current = byId.get(mark.id);
    if (!current || mark.updatedAt >= current.updatedAt) byId.set(mark.id, mark);
  }
  return [...byId.values()];
}

/** The account name wins. A device name is kept only when the account has none. */
export function keptUsername(...candidates: Array<string | undefined>): string | undefined {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const parsed = validateUsername(candidate);
    if (parsed.ok) return parsed.username;
  }
  return undefined;
}

function choosePlacement(local: StoredState, remote: StoredState): StoredState["placement"] {
  if (!local.placement) return remote.placement;
  if (!remote.placement) return local.placement;
  const localRank = pathScore(local.placement.cycle, local.placement.tier) * 1000 + local.placement.earned;
  const remoteRank = pathScore(remote.placement.cycle, remote.placement.tier) * 1000 + remote.placement.earned;
  return localRank >= remoteRank ? local.placement : remote.placement;
}

/**
 * Combine this device with an account. Mastered questions, miss counts, streaks,
 * and notes are unioned or kept at the higher value. A child device is never uploaded.
 */
export function mergeAccountProgress(
  local: StoredState | null,
  remote: StoredState | null,
  localMarks: VerseMark[] = [],
  remoteMarks: VerseMark[] = [],
): MergeResult {
  if (local?.ageGroup === "child") {
    return { state: local, marks: localMarks, upload: false };
  }
  if (!local && !remote) return { state: null, marks: [], upload: false };
  if (!remote) return { state: local, marks: localMarks, upload: Boolean(local && isAccountAge(local.ageGroup)) };
  if (!local) return { state: remote, marks: remoteMarks, upload: false };
  if (!isAccountAge(local.ageGroup)) {
    return { state: local, marks: localMarks, upload: false };
  }

  // A Home Screen install starts with an empty localStorage. Birthday and guide
  // selection are not progress. Copy the account instead of folding that shell
  // over a finished placement, and do not write the shell back to the cloud.
  if (!hasDeviceProgress(local, localMarks) && (remote.placementComplete || hasDeviceProgress(remote, remoteMarks))) {
    return {
      state: {
        ...remote,
        celebration: null,
        lastVisitedOn: laterDate(local.lastVisitedOn, remote.lastVisitedOn),
      },
      marks: mergeMarks(localMarks, remoteMarks),
      upload: false,
    };
  }

  const localFurther = pathScore(local.progress.cycle, local.progress.tier);
  const remoteFurther = pathScore(remote.progress.cycle, remote.progress.tier);
  const further = localFurther >= remoteFurther ? local.progress : remote.progress;
  const placement = choosePlacement(local, remote);
  const ladder = mergeLadderProgress(local.progress, remote.progress);
  const dailyPlay = mergeDailyRecords(local.dailyPlay, remote.dailyPlay);
  const dailyChallenge = laterChallenge(local.dailyChallenge, remote.dailyChallenge);
  const dailyBadges = unionDailyBadges(local.dailyBadges, remote.dailyBadges);
  const verseStreak = mergeVerseStreaks(local.verseStreak, remote.verseStreak);
  const username = keptUsername(remote.username, local.username);

  const state: StoredState = {
    version: 1,
    ageGroup: local.ageGroup,
    mascot: local.mascot,
    soundOn: local.soundOn,
    showDifficulty: local.showDifficulty === true || remote.showDifficulty === true,
    placementComplete: local.placementComplete || remote.placementComplete,
    placement,
    progress: {
      ...ladder,
      cycle: further.cycle,
      tier: further.tier,
    },
    lastVisitedOn: laterDate(local.lastVisitedOn, remote.lastVisitedOn),
    celebration: null,
    ...(dailyPlay ? { dailyPlay } : {}),
    ...(dailyChallenge ? { dailyChallenge } : {}),
    ...(dailyBadges ? { dailyBadges } : {}),
    ...(verseStreak ? { verseStreak } : {}),
    ...(username ? { username } : {}),
  };

  return {
    state: {
      ...state,
      placement: placement
        ? { ...placement, stage: placement.stage || knowledgeStage(placement.cycle, placement.tier) }
        : null,
    },
    marks: mergeMarks(localMarks, remoteMarks),
    upload: true,
  };
}

/**
 * True when this device still has learned progress the account does not.
 * A finished merge, or a device that only copied the account, is false.
 * Points are left out: they are not written back on the profile row.
 */
export function deviceProgressNeedsMerge(
  local: StoredState | null,
  remote: StoredState | null,
  localMarks: VerseMark[] = [],
  remoteMarks: VerseMark[] = [],
): boolean {
  if (!local || !hasDeviceProgress(local, localMarks)) return false;
  if (!remote) return true;
  for (const mark of localMarks) {
    const match = remoteMarks.find((item) => item.id === mark.id);
    if (!match || mark.updatedAt > match.updatedAt) return true;
  }
  const remoteMastered = new Set(remote.progress.masteredIds ?? []);
  if ((local.progress.masteredIds ?? []).some((id) => !remoteMastered.has(id))) return true;
  for (const [id, count] of Object.entries(local.progress.missCounts ?? {})) {
    if (count > (remote.progress.missCounts?.[id] ?? 0)) return true;
  }
  if ((local.progress.streak ?? 0) > (remote.progress.streak ?? 0)) return true;
  if ((local.progress.bestStreak ?? 0) > (remote.progress.bestStreak ?? 0)) return true;
  if (local.placementComplete && !remote.placementComplete) return true;
  if (local.placement && !remote.placement) return true;
  if (local.placement && remote.placement) {
    const localRank = pathScore(local.placement.cycle, local.placement.tier) * 1000 + local.placement.earned;
    const remoteRank = pathScore(remote.placement.cycle, remote.placement.tier) * 1000 + remote.placement.earned;
    if (localRank > remoteRank) return true;
  }
  return pathScore(local.progress.cycle, local.progress.tier) > pathScore(remote.progress.cycle, remote.progress.tier);
}

export function hasDeviceProgress(state: StoredState | null, marks: VerseMark[]): boolean {
  if (marks.length > 0) return true;
  if (!state) return false;
  return (
    state.placementComplete ||
    state.progress.masteredIds.length > 0 ||
    state.progress.streak > 0 ||
    state.progress.bestStreak > 0 ||
    Object.keys(state.progress.missCounts ?? {}).length > 0
  );
}

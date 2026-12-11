import { createVerseMarkStore, VERSE_MARKS_KEY } from "../bible/marks";
import { BADGE_SEEN_KEY } from "../game/badge-seen";
import { PLACEMENT_DRAFT_KEY } from "../game/placement-draft";
import { clearReturnPath, RETURN_PATH_KEY } from "../onboarding-return";
import { legacyProgressKeys, STORAGE_KEY, type LocalBucket, type StoredState } from "../storage";
import {
  accountBirth,
  ageGateFromBracket,
  ageGroupFromBirthDate,
  birthDateIso,
  calendarToday,
  loadDeviceBirthDate,
  stateWithBirthAge,
  writeAgeGate,
} from "./age-gate";
import { deviceProgressNeedsMerge, hasDeviceProgress, keptUsername, mergeAccountProgress } from "./merge";
import { canOfferAccount } from "./policy";
import {
  createLocalPlayerRepository,
  createSyncingRepository,
  getPlayerRepository,
  publishDisplayedProfile,
  setPlayerRepository,
  type PlayerRepository,
} from "./repository";
import { createSupabasePlayerRepository } from "./supabase-db";
import { createProfileForNewAccount, getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase";

const DECLINED_KEY = "bible-trivia-merge-declined";
const PENDING_CARRY_KEY = "bible-trivia-pending-carry-email";
const MERGED_USER_KEY = "bible-trivia-merged-user";

const carriedUsers = new Set<string>();
const settling = new Map<string, Promise<void>>();
/** One account sync per page load. Later auth events must not read the profile again. */
const pageSettled = new Set<string>();
let removalGeneration = 0;

export class AccountSyncError extends Error {
  readonly phase: "load" | "upload";

  constructor(phase: "load" | "upload", message: string) {
    super(message);
    this.name = "AccountSyncError";
    this.phase = phase;
  }
}

function removalStill(generation: number): boolean {
  return removalGeneration === generation;
}

export type MergeOffer = {
  userId: string;
  local: StoredState;
  remote: StoredState | null;
};

type Listener = () => void;
const listeners = new Set<Listener>();
let offer: MergeOffer | null = null;

export function getMergeOffer(): MergeOffer | null {
  return offer;
}

export function subscribeAccount(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const listener of listeners) listener();
  if (typeof window !== "undefined") window.dispatchEvent(new Event("bible-trivia-storage"));
}

/** Stops an in-flight sync from writing this device's progress back onto a new account. */
export function beginAccountRemoval(): void {
  removalGeneration += 1;
  offer = null;
  carriedUsers.clear();
  pageSettled.clear();
  settling.clear();
}

export function clearStoredProgress(storage: LocalBucket): void {
  const keys = new Set<string>([
    STORAGE_KEY,
    VERSE_MARKS_KEY,
    BADGE_SEEN_KEY,
    DECLINED_KEY,
    PENDING_CARRY_KEY,
    MERGED_USER_KEY,
    PLACEMENT_DRAFT_KEY,
    RETURN_PATH_KEY,
    ...legacyProgressKeys(storage),
  ]);
  for (const key of keys) storage.removeItem?.(key);
  clearReturnPath(storage);
}

/** Drops guest progress on this device so it cannot attach to another account. */
export function discardLocalProgress(): void {
  beginAccountRemoval();
  if (typeof window === "undefined") return;
  clearStoredProgress(window.localStorage);
  setPlayerRepository(createLocalPlayerRepository());
  notify();
}

function declinedUser(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(DECLINED_KEY);
}

function mergedUser(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(MERGED_USER_KEY);
}

function rememberMergedUser(userId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MERGED_USER_KEY, userId);
}

function usernameFrom(value: unknown): string | undefined {
  return typeof value === "string" ? keptUsername(value) : undefined;
}

function withDeviceUsername(state: StoredState, ...candidates: Array<string | undefined>): StoredState {
  if (state.ageGroup === "child") return state;
  const username = keptUsername(...candidates, state.username);
  if (!username || state.username === username) return state;
  return { ...state, username };
}

function localMarks() {
  if (typeof window === "undefined") return [];
  return createVerseMarkStore(window.localStorage).list();
}

export function rememberPendingCarry(email: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PENDING_CARRY_KEY, email.trim().toLowerCase());
}

export function clearPendingCarry(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(PENDING_CARRY_KEY);
}

export function pendingCarryEmail(): string | null {
  if (typeof window === "undefined") return null;
  const value = window.localStorage.getItem(PENDING_CARRY_KEY);
  return value ? value : null;
}

/** Clears in-memory carry bookkeeping so tests do not leak across cases. */
export function resetAccountCarryForTests(): void {
  carriedUsers.clear();
  pageSettled.clear();
  settling.clear();
  offer = null;
}

async function commitMerge(userId: string, local: StoredState, remoteState: StoredState | null): Promise<void> {
  const generation = removalGeneration;
  const client = getSupabaseBrowserClient();
  if (!client || typeof window === "undefined" || !removalStill(generation)) return;
  const localRepo = createLocalPlayerRepository(window.localStorage);
  const remote = createSupabasePlayerRepository(client, userId);
  const marks = localMarks();

  // The offer can hold a null or stale snapshot. Read the account again, in
  // parallel with notes, before deciding what this device should keep.
  const [freshResult, markResult] = await Promise.all([
    remote.load().then(
      (value) => ({ ok: true as const, value }),
      () => ({ ok: false as const, value: null }),
    ),
    remote.loadMarks().then(
      (value) => value,
      () => [] as Awaited<ReturnType<typeof remote.loadMarks>>,
    ),
  ]);
  if (!removalStill(generation)) return;

  let cloud = remoteState;
  if (freshResult.ok && freshResult.value) {
    cloud = cloud ? mergeAccountProgress(cloud, freshResult.value, [], markResult).state ?? freshResult.value : freshResult.value;
  }
  const snapshotTrusted = Boolean(remoteState && (remoteState.placementComplete || hasDeviceProgress(remoteState, [])));
  // A null or unplaced snapshot is not enough when the fresh read failed.
  // Uploading it would replace a finished placement with an empty profile.
  const confirmed = freshResult.ok || snapshotTrusted;

  const merged = mergeAccountProgress(local, cloud, marks, markResult);
  if (cloud?.placementComplete && merged.state && !merged.state.placementComplete) {
    throw new AccountSyncError("load", "Could not keep your placement. Try again.");
  }
  if (!confirmed && !merged.state?.placementComplete) {
    throw new AccountSyncError("load", "Could not load your saved progress. Try again.");
  }
  if (!removalStill(generation)) return;

  // Land the merged copy on this device before any account write. A failed or
  // slow upload must not leave the Home Screen asking for placement again.
  // upload false still saves here: a fresh device copies the cloud record and
  // must not skip the local write.
  if (merged.state) {
    await localRepo.save(merged.state);
    await localRepo.saveMarks(merged.marks);
    publishDisplayedProfile(merged.state);
  }
  if (!removalStill(generation)) return;

  const dropsPlacement = Boolean(cloud?.placementComplete && merged.state && !merged.state.placementComplete);
  let uploadError: unknown = null;
  if (merged.state && merged.upload && confirmed && !dropsPlacement) {
    try {
      await remote.save(merged.state);
      if (!removalStill(generation)) return;
      await remote.saveMarks(merged.marks);
    } catch (error) {
      uploadError = error;
    }
  }
  if (!removalStill(generation)) return;
  window.localStorage.removeItem(DECLINED_KEY);
  carriedUsers.add(userId);
  rememberMergedUser(userId);
  clearPendingCarry();
  offer = null;
  setPlayerRepository(
    createSyncingRepository(localRepo, remote, Boolean(merged.state && canOfferAccount(merged.state.ageGroup))),
  );
  notify();
  if (uploadError) {
    throw new AccountSyncError("upload", "Your progress is on this device. Saving it to your account did not finish.");
  }
}

async function saveBirthThenCarry(userId: string, local: StoredState, remoteState: StoredState | null): Promise<void> {
  const birth = accountBirth();
  let named = local;
  if (birth) {
    const client = getSupabaseBrowserClient();
    const user = client ? (await client.auth.getUser()).data.user : null;
    const metaName = user?.user_metadata?.username;
    const username = usernameFrom(named.username) || usernameFrom(metaName) || "";
    named = withDeviceUsername(named, username);
    await createProfileForNewAccount({
      username,
      ageGroup: birth.age,
      birthDate: birthDateIso(birth.birth),
      mascot: named.mascot,
    });
  }
  await commitMerge(userId, named, remoteState);
}

export async function acceptMerge(): Promise<void> {
  const pending = offer;
  if (!pending || typeof window === "undefined") return;
  await commitMerge(pending.userId, pending.local, pending.remote);
}

export function declineMerge() {
  if (!offer || typeof window === "undefined") return;
  window.localStorage.setItem(DECLINED_KEY, offer.userId);
  offer = null;
  setPlayerRepository(createLocalPlayerRepository(window.localStorage));
  notify();
}

function alignLocalAge(local: StoredState | null): StoredState | null {
  const birth = loadDeviceBirthDate();
  if (!birth) return local;
  const today = calendarToday();
  const group = ageGroupFromBirthDate(birth, today);
  writeAgeGate(ageGateFromBracket(group));
  if (!local) return local;
  return stateWithBirthAge(local, birth, today);
}

async function adoptSession(userId: string) {
  const generation = removalGeneration;
  if (typeof window === "undefined" || !removalStill(generation)) return;
  const localRepo = createLocalPlayerRepository(window.localStorage);
  const local = alignLocalAge(await localRepo.load());
  if (!removalStill(generation)) return;
  if (local) await localRepo.save(local);
  if (!removalStill(generation)) return;
  if (local && !canOfferAccount(local.ageGroup)) {
    offer = null;
    clearPendingCarry();
    setPlayerRepository(localRepo);
    return;
  }
  const client = getSupabaseBrowserClient();
  if (!client || !removalStill(generation)) return;
  if (carriedUsers.has(userId) || mergedUser() === userId) {
    const remoteRepo = createSupabasePlayerRepository(client, userId);
    let named = local;
    if (named && !named.username) {
      try {
        const saved = await remoteRepo.load();
        const user = (await client.auth.getUser()).data.user;
        const meta = typeof user?.user_metadata?.username === "string" ? user.user_metadata.username : undefined;
        named = withDeviceUsername(named, usernameFrom(saved?.username), usernameFrom(meta));
        if (named.username && named.username !== local?.username) {
          await localRepo.save(named);
          publishDisplayedProfile(named);
        }
      } catch {
        // The scoreboard can still read the account name from the server.
      }
    }
    if (!removalStill(generation)) return;
    offer = null;
    setPlayerRepository(createSyncingRepository(localRepo, remoteRepo, true));
    notify();
    return;
  }
  const remoteRepo = createSupabasePlayerRepository(client, userId);
  let remote: StoredState | null = null;
  let remoteUnreadable = false;
  try {
    remote = await remoteRepo.load();
  } catch {
    remote = null;
    remoteUnreadable = true;
  }
  if (!removalStill(generation)) return;
  const pending = pendingCarryEmail();
  if (pending && local && !remoteUnreadable) {
    const user = (await client.auth.getUser()).data.user;
    if (!removalStill(generation)) return;
    const sessionEmail = user?.email?.trim().toLowerCase() ?? "";
    if (sessionEmail && sessionEmail === pending) {
      await saveBirthThenCarry(userId, local, remote);
      return;
    }
  }
  if (!removalStill(generation)) return;
  if (pending && !local) clearPendingCarry();
  const marks = localMarks();
  const playedHere = hasDeviceProgress(local, marks);
  // Birthday and a guide are not progress. A fresh device copies the account
  // and does not ask to merge an empty local profile over cloud progress.
  if (!playedHere && declinedUser() !== userId) {
    let cloud = remote;
    if (!cloud) {
      try {
        cloud = await remoteRepo.load();
      } catch {
        cloud = null;
      }
    }
    if (local && cloud) {
      try {
        await commitMerge(userId, local, cloud);
        return;
      } catch {
        // The account snapshot is already here. Keep that copy on the device.
      }
    }
    if (cloud) {
      try {
        await localRepo.save(cloud);
        const remoteMarks = await remoteRepo.loadMarks();
        if (!removalStill(generation)) return;
        await localRepo.saveMarks(remoteMarks);
        publishDisplayedProfile(cloud);
      } catch {
        // The next read can still hydrate. An empty device is not a merge.
      }
    }
    if (!removalStill(generation)) return;
    offer = null;
    setPlayerRepository(createSyncingRepository(localRepo, remoteRepo, true));
    notify();
    return;
  }
  let remoteMarks: Awaited<ReturnType<typeof remoteRepo.loadMarks>> = [];
  if (playedHere && remote && !remoteUnreadable) {
    try {
      remoteMarks = await remoteRepo.loadMarks();
    } catch {
      remoteMarks = [];
    }
  }
  if (!removalStill(generation)) return;
  const needsMerge = deviceProgressNeedsMerge(local, remoteUnreadable ? null : remote, marks, remoteMarks);
  const shouldOffer = Boolean(local && playedHere && needsMerge && declinedUser() !== userId);
  if (local && playedHere && !needsMerge && !remoteUnreadable && declinedUser() !== userId) {
    const named = withDeviceUsername(local, usernameFrom(remote?.username));
    if (named.username && named.username !== local.username) {
      await localRepo.save(named);
      publishDisplayedProfile(named);
    }
    if (!removalStill(generation)) return;
    offer = null;
    setPlayerRepository(createSyncingRepository(localRepo, remoteRepo, true));
    notify();
    return;
  }
  if (shouldOffer && local) {
    let meta: string | undefined;
    try {
      const user = (await client.auth.getUser()).data.user;
      meta = typeof user?.user_metadata?.username === "string" ? user.user_metadata.username : undefined;
    } catch {
      meta = undefined;
    }
    const named = withDeviceUsername(local, usernameFrom(remote?.username), usernameFrom(meta));
    if (named.username && named.username !== local.username) {
      await localRepo.save(named);
      publishDisplayedProfile(named);
    }
    if (!removalStill(generation)) return;
    offer = { userId, local: named, remote };
    setPlayerRepository(localRepo);
    notify();
    return;
  }
  if (remote) {
    await localRepo.save(remote);
    if (!removalStill(generation)) return;
    const remoteMarks = await remoteRepo.loadMarks();
    if (!removalStill(generation)) return;
    await localRepo.saveMarks(remoteMarks);
    publishDisplayedProfile(remote);
  }
  if (!removalStill(generation)) return;
  offer = null;
  setPlayerRepository(createSyncingRepository(localRepo, remoteRepo, true));
  notify();
}

export function settleSignedInPlayer(userId: string): Promise<void> {
  if (pageSettled.has(userId)) return Promise.resolve();
  const current = settling.get(userId);
  if (current) return current;
  const job = adoptSession(userId)
    .then(() => {
      pageSettled.add(userId);
    })
    .finally(() => {
      settling.delete(userId);
    });
  settling.set(userId, job);
  return job;
}

/** Moves this device's progress after a sign-up that already has a session. */
export async function carryGuestProgress(): Promise<void> {
  if (typeof window === "undefined") return;
  const client = getSupabaseBrowserClient();
  if (!client) return;
  const { data } = await client.auth.getUser();
  const userId = data.user?.id;
  if (!userId) return;
  await settleSignedInPlayer(userId);
}

export function startAccountSync(): () => void {
  if (typeof window === "undefined" || !isSupabaseConfigured()) return () => {};
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return () => {};
  let active = true;
  void supabase.auth.getSession().then(({ data }) => {
    if (!active) return;
    const userId = data.session?.user.id;
    if (userId) void settleSignedInPlayer(userId);
  });
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!session) {
      offer = null;
      carriedUsers.clear();
      pageSettled.clear();
      setPlayerRepository(createLocalPlayerRepository(window.localStorage));
      notify();
      return;
    }
    void settleSignedInPlayer(session.user.id);
  });
  return () => {
    active = false;
    data.subscription.unsubscribe();
  };
}

export function currentRepository(): PlayerRepository {
  return getPlayerRepository();
}

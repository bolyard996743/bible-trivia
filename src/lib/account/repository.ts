import { mergeAccountProgress } from "./merge";
import { createVerseMarkStore, type StorageLike, type VerseMark } from "../bible/marks";
import { readLocalState, writeLocalState, type StoredState } from "../storage";

export interface PlayerRepository {
  readonly kind: "local" | "supabase";
  load(): Promise<StoredState | null>;
  save(state: StoredState): Promise<void>;
  loadMarks(): Promise<VerseMark[]>;
  saveMarks(marks: VerseMark[]): Promise<void>;
}

function browserStorage(): StorageLike {
  if (typeof window === "undefined") {
    return {
      getItem: () => null,
      setItem() {},
      removeItem() {},
    };
  }
  return window.localStorage;
}

export function createLocalPlayerRepository(storage: StorageLike = browserStorage()): PlayerRepository {
  const marks = createVerseMarkStore(storage);
  return {
    kind: "local",
    async load() {
      return readLocalState(storage);
    },
    async save(state) {
      writeLocalState(state, storage);
    },
    async loadMarks() {
      return marks.list();
    },
    async saveMarks(next) {
      marks.replace(next);
    },
  };
}

/** Writes the device copy first, then the account, so a failed upload does not erase local progress. */
export function createSyncingRepository(
  local: PlayerRepository,
  remote: PlayerRepository | null,
  allowRemote: boolean,
): PlayerRepository {
  return {
    kind: allowRemote && remote ? "supabase" : "local",
    async load() {
      const localState = await local.load();
      if (!allowRemote || !remote) return localState;
      try {
        const remoteState = await remote.load();
        if (!remoteState) return localState;
        if (!localState) return remoteState;
        const merged = mergeAccountProgress(localState, remoteState).state ?? remoteState;
        if (remoteState.placementComplete && !merged.placementComplete) return remoteState;
        if (localState.placementComplete && !merged.placementComplete) return localState;
        return merged;
      } catch {
        return localState;
      }
    },
    async save(state) {
      await local.save(state);
      if (!allowRemote || !remote || state.ageGroup === "child") return;
      await remote.save(state);
    },
    async loadMarks() {
      if (!allowRemote || !remote) return local.loadMarks();
      try {
        return await remote.loadMarks();
      } catch {
        return local.loadMarks();
      }
    },
    async saveMarks(marks) {
      await local.saveMarks(marks);
      if (!allowRemote || !remote) return;
      await remote.saveMarks(marks);
    },
  };
}

const displayedProfiles = new Set<(state: StoredState) => void>();

/** The account screen publishes a merge here so open pages update before the next reload. */
export function subscribeDisplayedProfile(listener: (state: StoredState) => void): () => void {
  displayedProfiles.add(listener);
  return () => displayedProfiles.delete(listener);
}

export function publishDisplayedProfile(state: StoredState): void {
  for (const listener of displayedProfiles) listener(state);
}

let active: PlayerRepository = createLocalPlayerRepository();

export function getPlayerRepository(): PlayerRepository {
  return active;
}

export function setPlayerRepository(repository: PlayerRepository) {
  active = repository;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("bible-trivia-storage"));
  }
}

export function savePlayerState(state: StoredState): void {
  void getPlayerRepository()
    .save(state)
    .finally(() => {
      if (typeof window !== "undefined") window.dispatchEvent(new Event("bible-trivia-storage"));
    });
}

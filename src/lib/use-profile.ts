"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { getPlayerRepository, savePlayerState, subscribeDisplayedProfile } from "./account/repository";
import { sameStoredState, type StoredState } from "./storage";

/**
 * One shared profile for every screen on the page.
 * Each useProfile() used to load the account on its own, and every auth
 * event started that again, so one visit requested the profile many times.
 */
type Snapshot = { state: StoredState | null; ready: boolean };

const emptySnapshot: Snapshot = { state: null, ready: false };
let snapshot: Snapshot = emptySnapshot;
let generation = 0;
let loadedFor: unknown = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit(next: Snapshot) {
  snapshot = next;
  for (const listener of listeners) listener();
}

function ensureLoaded(force = false): Promise<void> {
  const repo = getPlayerRepository();
  if (inflight) return inflight;
  if (!force && snapshot.ready && loadedFor === repo) return Promise.resolve();
  const seen = generation;
  const promise = repo
    .load()
    .then((next) => {
      if (seen !== generation) return;
      loadedFor = repo;
      if (snapshot.ready && sameStoredState(snapshot.state, next)) return;
      emit({ state: next, ready: true });
    })
    .finally(() => {
      if (inflight === promise) inflight = null;
    });
  inflight = promise;
  return promise;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) dropCache();
  };
}

function getSnapshot() {
  return snapshot;
}

function getServerSnapshot() {
  return emptySnapshot;
}

function dropCache() {
  generation += 1;
  loadedFor = null;
  inflight = null;
  snapshot = emptySnapshot;
}

if (typeof window !== "undefined") {
  subscribeDisplayedProfile((next) => {
    generation += 1;
    loadedFor = getPlayerRepository();
    emit({ state: next, ready: true });
  });
  const onExternal = () => {
    if (listeners.size === 0) {
      dropCache();
      return;
    }
    void ensureLoaded(true);
  };
  window.addEventListener("bible-trivia-storage", onExternal);
  window.addEventListener("storage", onExternal);
}

export function useProfile() {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    void ensureLoaded();
  }, []);

  const save = useCallback((next: StoredState) => {
    generation += 1;
    loadedFor = getPlayerRepository();
    emit({ state: next, ready: true });
    savePlayerState(next);
  }, []);

  return { state: current.state, ready: current.ready, save };
}

import { MAX_RECENT } from "../domain/color";
import { defaultProject, normalizeProject } from "../domain/project";
import type { Dataset, Project } from "../domain/types";

/** Versioned localStorage key for the autosaved project. */
export const STORAGE_KEY = "atlasbench-v1";

/** localStorage key for the recently used colours (a per-browser preference, not part of the project). */
export const RECENT_KEY = "atlasbench-recent-colors-v1";

/** The subset of the Web Storage API we use, so tests can pass a fake. */
export type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

/** The browser's localStorage, or null where it is unavailable or blocked (private mode, tests). */
export function browserStorage(): KeyValueStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Loads the autosaved project through normalizeProject; falls back to the demo project. */
export function loadProject(store: KeyValueStore | null, ds: Dataset): Project {
  if (!store) return defaultProject();
  try {
    const raw = store.getItem(STORAGE_KEY);
    return raw ? normalizeProject(JSON.parse(raw), ds) : defaultProject();
  } catch {
    return defaultProject();
  }
}

/** Saves the project; storage errors (quota, blocked) are ignored so editing never breaks. */
export function saveProject(store: KeyValueStore | null, p: Project): void {
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

/** Recently used colours: only well-formed hex strings survive, capped at MAX_RECENT. */
export function loadRecent(store: KeyValueStore | null): string[] {
  if (!store) return [];
  try {
    const raw: unknown = JSON.parse(store.getItem(RECENT_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((x): x is string => typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x))
      .map((x) => x.toLowerCase())
      .slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function saveRecent(store: KeyValueStore | null, recent: readonly string[]): void {
  if (!store) return;
  try {
    store.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    /* ignore */
  }
}

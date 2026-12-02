import { defaultProject, normalizeProject } from "../domain/project";
import type { Dataset, Project } from "../domain/types";

/** Versioned localStorage key for the autosaved project. */
export const STORAGE_KEY = "atlasbench-v1";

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

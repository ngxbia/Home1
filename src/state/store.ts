import { create } from "zustand";
import { AFRICA } from "../data";
import type { EditorState } from "./editor";
import { initialUi } from "./editor";
import { browserStorage, loadProject, saveProject } from "./persist";

/**
 * The app store. State changes go through the pure functions in ./editor.ts:
 *   const apply = useEditor((s) => s.apply);
 *   apply(clickTerritory, code);
 */
type Op<A extends unknown[]> = (s: EditorState, ...args: A) => EditorState;

export interface EditorStore extends EditorState {
  apply: <A extends unknown[]>(op: Op<A>, ...args: A) => void;
  setUi: (patch: Partial<EditorState["ui"]>) => void;
}

const storage = browserStorage();
const project = loadProject(storage, AFRICA);

export const useEditor = create<EditorStore>()((set) => ({
  project,
  ui: initialUi(project),
  apply: (op, ...args) => set((s) => op({ project: s.project, ui: s.ui }, ...args)),
  setUi: (patch) => set((s) => ({ ui: { ...s.ui, ...patch } })),
}));

// Autosave the project (not UI state) whenever it changes.
useEditor.subscribe((s, prev) => {
  if (s.project !== prev.project) saveProject(storage, s.project);
});

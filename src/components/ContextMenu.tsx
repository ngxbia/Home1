import { Combine, PaintBucket, Search, Split, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { AFRICA } from "../data";
import type { Iso3 } from "../domain/types";
import { unitName } from "../domain/dataset";
import { activeGroup, assignToActive, inspectTerritory, mergeBack, paintWithGroupOf, removeTerritory, split } from "../state/editor";
import { useEditor } from "../state/store";
import { ic, Swatch } from "./common";

export interface MenuAt {
  code: Iso3;
  x: number;
  y: number;
}

/** Right-click menu for a territory. Arrow keys move, Escape / outside click close, focus returns to the opener. */
export function ContextMenu({ at, bounds, onClose }: { at: MenuAt; bounds: RefObject<HTMLElement | null>; onClose: () => void }) {
  const state = useEditor((s) => s);
  const apply = useEditor((s) => s.apply);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y });

  const gid = state.project.members[at.code];
  const g = state.project.groups.find((x) => x.id === gid);
  const act = activeGroup(state);
  const name = unitName(AFRICA, at.code);
  const subs = AFRICA.subdivisions.get(at.code);
  const parent = AFRICA.subByCode.get(at.code);
  const unitWord = (subs?.[0]?.type || "province").toLowerCase();

  // Keep the menu inside the map area.
  useLayoutEffect(() => {
    const el = ref.current;
    const box = bounds.current?.getBoundingClientRect();
    if (!el || !box) return;
    setPos({
      left: Math.max(6, Math.min(at.x, box.width - el.offsetWidth - 10)),
      top: Math.max(6, Math.min(at.y, box.height - el.offsetHeight - 10)),
    });
  }, [at, bounds]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [onClose]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length];
    next?.focus();
  };

  const run = (fn: () => void) => () => {
    fn();
    onClose();
  };

  return (
    <div className="ctx" ref={ref} role="menu" aria-label={`${name} actions`} style={pos} onKeyDown={onKeyDown}>
      <div className="ch">
        {name} · {g ? g.name : "unassigned"}
      </div>
      <button className="ci" role="menuitem" onClick={run(() => apply(inspectTerritory, at.code))}>
        <Search {...ic} />
        {parent ? "Breakdown" : "Country breakdown"}
      </button>
      {act && gid !== act.id && (
        <button className="ci" role="menuitem" onClick={run(() => apply(assignToActive, at.code))}>
          <Swatch group={act} size="s" />
          Assign to {act.name}
        </button>
      )}
      {g && (
        <button className="ci" role="menuitem" onClick={run(() => apply(paintWithGroupOf, at.code))}>
          <PaintBucket {...ic} />
          Start painting with this fill
        </button>
      )}
      {g && (
        <button className="ci" role="menuitem" onClick={run(() => apply(removeTerritory, at.code))}>
          <X {...ic} />
          Remove from {g.name}
        </button>
      )}
      {subs && (
        <button className="ci" role="menuitem" onClick={run(() => apply(split, AFRICA, at.code))}>
          <Split {...ic} />
          Split into {subs.length} {unitWord.endsWith("s") ? unitWord : `${unitWord}s`}
        </button>
      )}
      {parent && (
        <button className="ci" role="menuitem" onClick={run(() => apply(mergeBack, AFRICA, parent.iso3))}>
          <Combine {...ic} />
          Merge back into {AFRICA.byCode.get(parent.iso3)?.name ?? parent.iso3}
        </button>
      )}
    </div>
  );
}

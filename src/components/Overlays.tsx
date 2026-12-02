import { ChartColumn, ChevronDown, ChevronRight, Download, Eraser, GripVertical, ListFilter, Palette, Plus, Search } from "lucide-react";
import { useState, type DragEvent, type KeyboardEvent } from "react";
import { AFRICA } from "../data";
import { CATEGORIES } from "../domain/categories";
import { enabledCategories, isContainer, membersOf, treeOrder } from "../domain/project";
import type { CategoryKey, Group } from "../domain/types";
import { nest, newGroup, rename, reorder, selectGroup, setHeadline, setMode, type Mode } from "../state/editor";
import { useEditor } from "../state/store";
import { headlineValue } from "../ui/viewModel";
import { Corners, ic, Swatch } from "./common";

export function TitleBlock() {
  const title = useEditor((s) => s.project.title);
  const caption = useEditor((s) => s.project.caption);
  return (
    <div className="titleblock blueprint float">
      <Corners />
      <div className="hd t">{title || "Untitled map"}</div>
      {caption && <div className="c">{caption}</div>}
    </div>
  );
}

const MODES: { mode: Mode; label: string; Icon: typeof Palette }[] = [
  { mode: "paint", label: "Paint", Icon: Palette },
  { mode: "erase", label: "Erase", Icon: Eraser },
  { mode: "inspect", label: "Inspect a territory", Icon: Search },
];

export function MapToolbar() {
  const mode = useEditor((s) => s.ui.mode);
  const analysisOpen = useEditor((s) => s.ui.analysisOpen);
  const apply = useEditor((s) => s.apply);
  const setUi = useEditor((s) => s.setUi);
  return (
    <div className="toolbar" role="toolbar" aria-label="Map tools">
      {MODES.map(({ mode: m, label, Icon }) => (
        <button
          key={m}
          className={mode === m ? "icb on" : "icb"}
          title={label}
          aria-label={label}
          aria-pressed={mode === m}
          onClick={() => apply(setMode, m)}
        >
          <Icon {...ic} />
        </button>
      ))}
      <span className="tb-sep" />
      <button
        className={analysisOpen ? "icb on" : "icb"}
        title="Analysis panel"
        aria-label="Analysis panel"
        aria-pressed={analysisOpen}
        onClick={() => setUi({ analysisOpen: !analysisOpen })}
      >
        <ChartColumn {...ic} />
      </button>
      <span className="tb-sep" />
      <button className="btn-sm" onClick={() => setUi({ dialog: "compare" })}>
        <ListFilter {...ic} />
        Compare
      </button>
      <button className="btn-sm pri" onClick={() => setUi({ dialog: "export" })}>
        <Download {...ic} />
        Export
      </button>
    </div>
  );
}

export function Legend() {
  const project = useEditor((s) => s.project);
  const activeId = useEditor((s) => s.ui.activeGroupId);
  const apply = useEditor((s) => s.apply);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ id: string; into: boolean } | null>(null);
  const enabled = enabledCategories(project);
  const byId = new Map(project.groups.map((g) => [g.id, g]));

  const hidden = (g: Group) => {
    for (let pid = g.parentId; pid; pid = byId.get(pid)?.parentId ?? null) if (collapsed.has(pid)) return true;
    return false;
  };
  const toggle = (id: string) =>
    setCollapsed((c) => {
      const n = new Set(c);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const endDrag = () => {
    setDragId(null);
    setOver(null);
  };

  return (
    <div className="legend blueprint float" aria-label="Legend">
      <Corners />
      <div className="sect">Legend</div>
      <div className="legrows" role="tree" aria-label="Polities">
        {treeOrder(project)
          .filter(({ group }) => !hidden(group))
          .map(({ group: g, depth }) => {
            const codes = membersOf(project, AFRICA, g.id);
            return (
              <LegendRow
                key={g.id}
                group={g}
                depth={depth}
                container={isContainer(g)}
                expanded={!collapsed.has(g.id)}
                count={codes.length}
                value={headlineValue(AFRICA, project, codes)}
                active={g.id === activeId}
                dragging={dragId === g.id}
                over={over?.id === g.id && dragId !== g.id ? (over.into ? "into" : "before") : null}
                onToggle={() => toggle(g.id)}
                onSelect={() => apply(selectGroup, g.id)}
                onRename={(name) => apply(rename, g.id, name)}
                onDragStart={() => setDragId(g.id)}
                onDragOver={(into) => setOver({ id: g.id, into })}
                onDragLeave={() => setOver((o) => (o?.id === g.id ? null : o))}
                onDrop={(into) => {
                  if (dragId && dragId !== g.id) apply(into ? nest : reorder, dragId, g.id);
                  endDrag();
                }}
                onDragEnd={endDrag}
              />
            );
          })}
      </div>
      <div className="leg-new">
        <button className="btn-sm" onClick={() => apply(newGroup, { kind: "polity" })}>
          <Plus {...ic} />
          Polity
        </button>
        <button className="btn-sm" onClick={() => apply(newGroup, { kind: "confederation" })} title="A large polity made of member polities (members take shades of its colour)">
          <Plus {...ic} />
          Confederation
        </button>
        <button className="btn-sm" onClick={() => apply(newGroup, { kind: "union" })} title="A grouping of sovereign polities (members keep their colour, tinted toward the union's)">
          <Plus {...ic} />
          Union
        </button>
      </div>
      <div className="leg-head">
        <label className="lbl" htmlFor="headline">
          Headline stat
        </label>
        <select id="headline" value={project.headline} onChange={(e) => apply(setHeadline, e.target.value as CategoryKey)}>
          {enabled.map((k) => (
            <option key={k} value={k}>
              {CATEGORIES[k].label}
            </option>
          ))}
        </select>
      </div>
      {project.caption && <div className="leg-caption">{project.caption}</div>}
    </div>
  );
}

const KIND_TAG = { confederation: "Confed.", union: "Union" } as const;

interface RowProps {
  group: Group;
  depth: number;
  container: boolean;
  expanded: boolean;
  count: number;
  value: string;
  active: boolean;
  dragging: boolean;
  over: "into" | "before" | null;
  onToggle: () => void;
  onSelect: () => void;
  onRename: (name: string) => void;
  onDragStart: () => void;
  onDragOver: (into: boolean) => void;
  onDragLeave: () => void;
  onDrop: (into: boolean) => void;
  onDragEnd: () => void;
}

function LegendRow(p: RowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const startEdit = () => {
    setDraft(p.group.name);
    setEditing(true);
  };
  const commit = () => {
    if (!editing) return;
    p.onRename(draft); // empty names are ignored by the domain op
    setEditing(false);
  };
  // Over a confederation/union, the lower part of the row nests the dragged polity inside it.
  const intoAt = (e: DragEvent) => {
    if (!p.container) return false;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return e.clientY - r.top > r.height * 0.4;
  };
  const onRowKey = (e: KeyboardEvent) => {
    if (editing || e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      p.onSelect();
    } else if (e.key === "F2") {
      e.preventDefault();
      startEdit();
    } else if (p.container && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      if ((e.key === "ArrowLeft") === p.expanded) p.onToggle();
    }
  };
  const cls = [
    "legrow",
    p.active && "active",
    p.dragging && "dragging",
    p.over === "before" && "dragover",
    p.over === "into" && "dragover-into",
    p.container && "container",
  ]
    .filter(Boolean)
    .join(" ");
  const kind = p.group.kind === "polity" ? null : KIND_TAG[p.group.kind];
  return (
    <div
      className={cls}
      role="treeitem"
      aria-level={p.depth + 1}
      aria-expanded={p.container ? p.expanded : undefined}
      aria-selected={p.active}
      tabIndex={0}
      aria-label={`${p.group.name}${kind ? `, ${p.group.kind}` : ""}, ${p.count} territories, ${p.value}${p.active ? ", active" : ""}`}
      title="Click to paint with this polity · double-click the name to rename (F2) · drag to reorder, or onto a confederation/union to nest"
      style={{ paddingLeft: 6 + p.depth * 14 }}
      draggable={!editing}
      onClick={p.onSelect}
      onKeyDown={onRowKey}
      onDragStart={(e) => {
        e.stopPropagation();
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", p.group.id);
        p.onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        p.onDragOver(intoAt(e));
      }}
      onDragLeave={p.onDragLeave}
      onDrop={(e) => {
        e.preventDefault();
        p.onDrop(intoAt(e));
      }}
      onDragEnd={p.onDragEnd}
    >
      <GripVertical size={11} strokeWidth={1.5} className="lu grip" aria-hidden="true" />
      {p.container ? (
        <button
          className="twisty"
          tabIndex={-1}
          aria-label={p.expanded ? "Collapse" : "Expand"}
          onClick={(e) => {
            e.stopPropagation();
            p.onToggle();
          }}
        >
          {p.expanded ? <ChevronDown size={12} strokeWidth={1.5} /> : <ChevronRight size={12} strokeWidth={1.5} />}
        </button>
      ) : (
        <span className="twisty" aria-hidden="true" />
      )}
      <Swatch group={p.group} />
      {editing ? (
        <input
          className="inp rn"
          value={draft}
          autoFocus
          aria-label="Polity name"
          onFocus={(e) => e.target.select()}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") commit();
            if (e.key === "Escape") setEditing(false);
          }}
        />
      ) : (
        <span
          className="nm"
          onDoubleClick={(e) => {
            e.stopPropagation();
            startEdit();
          }}
        >
          {p.group.name}
        </span>
      )}
      {kind && <span className="kind-tag">{kind}</span>}
      <span className="cnt">{p.count}</span>
      <span className="lv">{p.value}</span>
    </div>
  );
}

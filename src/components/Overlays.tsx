import { ChartColumn, Download, Eraser, GripVertical, ListFilter, Palette, Plus, Search } from "lucide-react";
import { useState, type KeyboardEvent } from "react";
import { AFRICA } from "../data";
import { CATEGORIES } from "../domain/categories";
import { enabledCategories, membersOf } from "../domain/project";
import type { CategoryKey, Group } from "../domain/types";
import { newGroup, rename, reorder, selectGroup, setHeadline, setMode, type Mode } from "../state/editor";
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
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const enabled = enabledCategories(project);

  return (
    <div className="legend blueprint float" aria-label="Legend">
      <Corners />
      <div className="sect">Legend</div>
      <div className="legrows" role="list">
        {project.groups.map((g) => (
          <LegendRow
            key={g.id}
            group={g}
            count={membersOf(project, AFRICA, g.id).length}
            value={headlineValue(AFRICA, project, membersOf(project, AFRICA, g.id))}
            active={g.id === activeId}
            dragging={dragId === g.id}
            over={overId === g.id && dragId !== g.id}
            onSelect={() => apply(selectGroup, g.id)}
            onRename={(name) => apply(rename, g.id, name)}
            onDragStart={() => setDragId(g.id)}
            onDragOver={() => setOverId(g.id)}
            onDragLeave={() => setOverId((o) => (o === g.id ? null : o))}
            onDrop={() => {
              if (dragId) apply(reorder, dragId, g.id);
              setDragId(null);
              setOverId(null);
            }}
            onDragEnd={() => {
              setDragId(null);
              setOverId(null);
            }}
          />
        ))}
      </div>
      <button className="btn-sm add" onClick={() => apply(newGroup)}>
        <Plus {...ic} />
        New group
      </button>
      <div className="leg-head">
        <label className="lbl" htmlFor="headline">
          Headline stat
        </label>
        <select
          id="headline"
          value={project.headline}
          onChange={(e) => apply(setHeadline, e.target.value as CategoryKey)}
        >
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

interface RowProps {
  group: Group;
  count: number;
  value: string;
  active: boolean;
  dragging: boolean;
  over: boolean;
  onSelect: () => void;
  onRename: (name: string) => void;
  onDragStart: () => void;
  onDragOver: () => void;
  onDragLeave: () => void;
  onDrop: () => void;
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
  const onRowKey = (e: KeyboardEvent) => {
    if (editing || e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      p.onSelect();
    } else if (e.key === "F2") {
      e.preventDefault();
      startEdit();
    }
  };
  const cls = ["legrow", p.active && "active", p.dragging && "dragging", p.over && "dragover"].filter(Boolean).join(" ");
  return (
    <div
      className={cls}
      role="listitem"
      tabIndex={0}
      aria-current={p.active || undefined}
      aria-label={`${p.group.name}, ${p.count} territories, ${p.value}${p.active ? ", active" : ""}`}
      title="Click to paint with this group · double-click the name to rename (F2) · drag to reorder"
      draggable={!editing}
      onClick={p.onSelect}
      onKeyDown={onRowKey}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", p.group.id);
        p.onDragStart();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        p.onDragOver();
      }}
      onDragLeave={p.onDragLeave}
      onDrop={(e) => {
        e.preventDefault();
        p.onDrop();
      }}
      onDragEnd={p.onDragEnd}
    >
      <GripVertical size={11} strokeWidth={1.5} className="lu grip" aria-hidden="true" />
      <Swatch group={p.group} />
      {editing ? (
        <input
          className="inp rn"
          value={draft}
          autoFocus
          aria-label="Group name"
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
      <span className="cnt">{p.count}</span>
      <span className="lv">{p.value}</span>
    </div>
  );
}

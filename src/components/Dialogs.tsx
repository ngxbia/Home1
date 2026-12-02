import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AFRICA, WORLD } from "../data";
import { enabledCategories, treeOrder } from "../domain/project";
import { groupStatsCsv, presetCommentary } from "../domain/report";
import { useEditor } from "../state/store";
import { compareChart, compareTable, swatchStyle } from "../ui/viewModel";
import { Corners, ic, Swatch, usePolityColors } from "./common";

const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Modal dialog: focus moves in on open and back to the opener on close; Tab is trapped; Escape and backdrop close. */
function Dialog({ title, onClose, width, children }: { title: string; onClose: () => void; width?: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const el = ref.current;
    (el?.querySelector<HTMLElement>(FOCUSABLE) ?? el)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      } else if (e.key === "Tab" && el) {
        const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)];
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="dlg-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dlg" ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} style={width ? { width } : undefined}>
        <div className="dlg-head">
          <span className="hd" id={titleId}>
            {title}
          </span>
          <button className="icb" aria-label="Close" title="Close" onClick={onClose}>
            <X {...ic} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Dialogs() {
  const dialog = useEditor((s) => s.ui.dialog);
  const setUi = useEditor((s) => s.setUi);
  const [close] = useState(() => () => setUi({ dialog: null }));
  if (dialog === "compare") return <CompareDialog onClose={close} />;
  if (dialog === "export") return <ExportDialog onClose={close} />;
  return null;
}

function CompareDialog({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project);
  const colors = usePolityColors();
  const rows = compareTable(AFRICA, WORLD, project);
  const charts = enabledCategories(project)
    .map((c) => ({ c, chart: compareChart(AFRICA, project, c) }))
    .filter((x) => x.chart !== null);
  const [text, setText] = useState(() => presetCommentary(AFRICA, WORLD, project));
  const scope = AFRICA.meta.scopeLabel;
  return (
    <Dialog title="Compare polities" onClose={onClose}>
      <div className="dlg-body">
        {project.groups.length === 0 ? (
          <p className="hint">No polities yet. Add a polity and assign territories to compare them.</p>
        ) : (
          <>
            <div className="charts">
              {charts.map(({ c, chart }) => (
                <div className="mini" key={c}>
                  <div className="stat-lb" style={{ marginBottom: 2 }}>
                    {chart!.label}
                  </div>
                  {chart!.bars.map((b) => (
                    <div className="mrow" key={b.group.id}>
                      <span className="mname" title={b.group.name} style={{ paddingLeft: b.depth * 10 }}>
                        {b.group.name}
                      </span>
                      <span className="mbar" aria-hidden="true">
                        <i style={{ width: `${b.percent}%`, ...swatchStyle({ color: colors.get(b.group.id) ?? b.group.color, pattern: b.group.pattern }) }} />
                      </span>
                      <b className="mval">{b.value}</b>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <table className="cmp">
              <thead>
                <tr>
                  <th scope="col">Category · aggregation</th>
                  {treeOrder(project).map(({ group: g, depth }) => (
                    <th scope="col" key={g.id} title={g.parentId ? `Part of ${project.groups.find((x) => x.id === g.parentId)?.name ?? ""}` : undefined}>
                      {depth > 0 && <span className="muted">{"›".repeat(depth)} </span>}
                      <Swatch group={g} style={{ verticalAlign: -2 }} /> {g.name}
                    </th>
                  ))}
                  <th scope="col" className="bench">
                    {scope}
                  </th>
                  <th scope="col" className="bench">
                    World
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">
                      {r.label}
                    </th>
                    {r.cells.map((cell, i) => (
                      <td key={i}>
                        <b>{cell.value}</b>
                        {cell.sub.map((s) => (
                          <span className="stat-s" key={s}>
                            {s}
                          </span>
                        ))}
                      </td>
                    ))}
                    <td className="bench">
                      <b>{r.scope}</b>
                    </td>
                    <td className="bench">
                      <b>{r.world}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <div className="commentary">
          <div className="sect">
            Commentary
            <button className="btn-sm" onClick={() => setText(presetCommentary(AFRICA, WORLD, project))}>
              Regenerate
            </button>
          </div>
          <div className="box blueprint" aria-live="polite">
            <Corners />
            <div style={{ whiteSpace: "pre-wrap" }}>{text}</div>
            <div className="tagline">Preset commentary · computed from the table above · AI commentary arrives in a later milestone</div>
          </div>
        </div>
        <div className="disclaimer">
          World benchmarks are fixed reference values (totals; averages for rates); {scope} = the {AFRICA.territories.length}{" "}
          mapped territories. A confederation's or union's column includes all its members (shown indented after it), so
          those columns overlap. {AFRICA.meta.disclaimer}
        </div>
      </div>
    </Dialog>
  );
}

function ExportDialog({ onClose }: { onClose: () => void }) {
  const project = useEditor((s) => s.project);
  const downloadCsv = () => {
    const blob = new Blob([groupStatsCsv(AFRICA, project)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "atlasbench-groups.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Dialog title="Export" onClose={onClose} width={420}>
      <div className="dlg-body export-body">
        <button className="btn-sm between" disabled>
          Map as PNG<span className="note">Coming soon</span>
        </button>
        <button className="btn-sm between" disabled>
          Map as SVG<span className="note">Coming soon</span>
        </button>
        <button className="btn-sm between" onClick={downloadCsv}>
          Group statistics as CSV<span className="ok">Download</span>
        </button>
        <div className="hint">The CSV has one row per polity with its type and parent, plus the dataset disclaimer. {AFRICA.meta.placeholder && "Figures are placeholders."}</div>
      </div>
    </Dialog>
  );
}

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronsLeft, ChevronsRight, Map as MapIcon } from "lucide-react";
import { AFRICA } from "../data";
import { AGG_LABELS, CATEGORIES, CATEGORY_ORDER } from "../domain/categories";
import { COLOR_FAMILIES, familyOf, toHex } from "../domain/color";
import { colorSource, DEFAULT_COLOR } from "../domain/project";
import type { Aggregation, Pattern } from "../domain/types";
import { activeGroup, pickColor, pickPattern, setAggregation, setText, toggleCategory } from "../state/editor";
import { useEditor } from "../state/store";
import { swatchStyle } from "../ui/viewModel";
import { ic, Swatch } from "./common";

const PATTERNS: { p: Pattern; label: string }[] = [
  { p: "solid", label: "Solid" },
  { p: "stripes", label: "Stripes" },
  { p: "dots", label: "Dots" },
];

export function ToolsPanel() {
  const open = useEditor((s) => s.ui.leftOpen);
  const setUi = useEditor((s) => s.setUi);
  return (
    <aside className={open ? "left" : "left closed"} aria-label="Tools">
      <div className="lp-head">
        <span className="hd lp-title">Tools</span>
        <button
          className="icb sm"
          onClick={() => setUi({ leftOpen: !open })}
          title={open ? "Collapse tools" : "Expand tools"}
          aria-label={open ? "Collapse tools" : "Expand tools"}
          aria-expanded={open}
        >
          {open ? <ChevronsLeft {...ic} /> : <ChevronsRight {...ic} />}
        </button>
        <span className="rail-label" aria-hidden="true">
          Tools
        </span>
      </div>
      {open && (
        <div className="scroller">
          <MapPicker />
          <PaintControls />
          <CategoryList />
          <MapTextFields />
        </div>
      )}
    </aside>
  );
}

function MapPicker() {
  return (
    <div className="fld">
      <div className="sect">Map</div>
      <div className="inp mappick" aria-label="Map: Africa, countries">
        <MapIcon {...ic} />
        {AFRICA.meta.scopeLabel} — Countries
        <ChevronDown {...ic} className="lu chev" />
      </div>
      <div className="hint">Other depths (World, provinces) arrive in a later milestone.</div>
    </div>
  );
}

function PaintControls() {
  const state = useEditor((s) => s);
  const apply = useEditor((s) => s.apply);
  const g = activeGroup(state);
  const hex = toHex(g?.color ?? DEFAULT_COLOR);
  const recent = state.ui.recentColors;
  const source = g ? colorSource(state.project, g.id) : null;

  // Open the family that holds the active colour; otherwise keep the last one opened.
  const [famId, setFamId] = useState(() => familyOf(hex)?.id ?? "steel");
  useEffect(() => {
    const f = familyOf(hex);
    if (f) setFamId(f.id);
  }, [hex]);
  const fam = COLOR_FAMILIES.find((f) => f.id === famId) ?? COLOR_FAMILIES[0]!;

  // The custom picker previews live while dragging and records the colour as recent when the pick is final.
  const pickerRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = pickerRef.current;
    if (!el) return;
    const done = () => apply(pickColor, el.value, true);
    el.addEventListener("change", done);
    return () => el.removeEventListener("change", done);
  }, [apply]);

  return (
    <div className="fld">
      <div className="sect">Paint</div>
      <div className="paint-target" aria-live="polite">
        {g ? (
          <>
            Painting: <Swatch group={g} /> <b>{g.name}</b>
          </>
        ) : (
          <span className="muted">Nothing selected — pick a fill to start a new polity, or click one in the legend.</span>
        )}
      </div>
      {source && (
        <div className="hint derived">
          {source.kind === "confederation"
            ? `Drawn in a shade of ${source.parent.name}'s colour (confederation). The fill below is kept for when it leaves.`
            : `Tinted toward ${source.parent.name}'s colour (union).`}
        </div>
      )}
      <div className="fld">
        <span className="lbl">Fill</span>
        <div className="famrow" role="group" aria-label="Colour family">
          {COLOR_FAMILIES.map((f) => (
            <button
              key={f.id}
              className="fam"
              style={{ backgroundColor: f.chip }}
              aria-label={f.label}
              aria-pressed={f.id === famId}
              title={f.label}
              onClick={() => setFamId(f.id)}
            />
          ))}
        </div>
        <div className="swatchrow shades" role="group" aria-label={`${fam.label}: shades, light to dark`}>
          {fam.shades.map((c, i) => (
            <button
              key={c}
              className="sw"
              style={{ backgroundColor: c }}
              aria-label={`${fam.label} ${i + 1} of ${fam.shades.length} (${c})`}
              aria-pressed={hex === c}
              title={c}
              onClick={() => apply(pickColor, c)}
            />
          ))}
        </div>
        <div className="custom-row">
          <label className="custom" title="Any colour">
            <input ref={pickerRef} type="color" value={hex} onChange={(e) => apply(pickColor, e.target.value, false)} />
            Custom…
          </label>
          <code className="hex">{hex}</code>
        </div>
        {recent.length > 0 && (
          <>
            <span className="lbl">Recent</span>
            <div className="swatchrow" role="group" aria-label="Recently used colours">
              {recent.map((c) => (
                <button
                  key={c}
                  className="sw"
                  style={{ backgroundColor: c }}
                  aria-label={`Recent colour ${c}`}
                  aria-pressed={hex === c}
                  title={c}
                  onClick={() => apply(pickColor, c)}
                />
              ))}
            </div>
          </>
        )}
      </div>
      <div className="fld">
        <span className="lbl">Pattern</span>
        <div className="patrow" role="group" aria-label="Pattern">
          {PATTERNS.map(({ p, label }) => (
            <button
              key={p}
              className="pt"
              style={swatchStyle({ color: hex, pattern: p })}
              aria-label={label}
              aria-pressed={g?.pattern === p}
              title={label}
              onClick={() => apply(pickPattern, p)}
            />
          ))}
        </div>
      </div>
      <div className="hint">Click territories to assign them to the active polity. Click again to unassign.</div>
    </div>
  );
}

function CategoryList() {
  const cats = useEditor((s) => s.project.categories);
  const apply = useEditor((s) => s.apply);
  return (
    <div className="fld">
      <div className="sect">Data categories</div>
      <div className="cats">
        {CATEGORY_ORDER.map((k) => {
          const st = cats[k];
          const id = `cat-${k}`;
          return (
            <div className="ck" key={k}>
              <button
                className="box"
                role="checkbox"
                aria-checked={st.on}
                aria-labelledby={id}
                onClick={() => apply(toggleCategory, k)}
              >
                {st.on && <Check size={10} strokeWidth={2} aria-hidden="true" />}
              </button>
              <span className="ck-label" id={id} onClick={() => apply(toggleCategory, k)}>
                {CATEGORIES[k].label}
              </span>
              <select
                value={st.agg}
                disabled={!st.on}
                aria-label={`${CATEGORIES[k].label} aggregation`}
                onChange={(e) => apply(setAggregation, k, e.target.value as Aggregation)}
              >
                {CATEGORIES[k].allowedAggs.map((a) => (
                  <option key={a} value={a}>
                    {AGG_LABELS[a]}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
      <div className="hint">
        Checked categories are computed per polity and in compare mode. Rates such as life expectancy can't be summed.
      </div>
    </div>
  );
}

function MapTextFields() {
  const title = useEditor((s) => s.project.title);
  const caption = useEditor((s) => s.project.caption);
  const apply = useEditor((s) => s.apply);
  return (
    <div className="fld">
      <div className="sect">Map text</div>
      <div className="fld">
        <label htmlFor="in-title">Title</label>
        <input id="in-title" className="inp" value={title} onChange={(e) => apply(setText, "title", e.target.value)} />
      </div>
      <div className="fld">
        <label htmlFor="in-caption">Caption</label>
        <input
          id="in-caption"
          className="inp"
          value={caption}
          onChange={(e) => apply(setText, "caption", e.target.value)}
        />
      </div>
    </div>
  );
}

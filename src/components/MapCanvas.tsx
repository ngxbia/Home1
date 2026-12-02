import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from "d3-zoom";
import { Maximize, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import { AFRICA } from "../data";
import { unitName, valueOf } from "../domain/dataset";
import { formatValue } from "../domain/format";
import { mapUnits, subtreeIds } from "../domain/project";
import type { Group, Iso3 } from "../domain/types";
import { loadShapes, loadSubdivisionShapes, VIEW_H, VIEW_W, type MapShapes } from "../map/render";
import { clickTerritory, deselect } from "../state/editor";
import { useEditor } from "../state/store";
import { ic, usePolityColors } from "./common";
import { ContextMenu, type MenuAt } from "./ContextMenu";

/** Pattern ids are index-based so ids loaded from storage never reach an SVG id/url(). */
const patternId = (i: number) => `pat-${i}`;

function useShapes() {
  const [shapes, setShapes] = useState<MapShapes | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadShapes(AFRICA).then(
      (s) => {
        if (!live) return;
        if (s.missingGeometry.length) console.warn("Territories without geometry:", s.missingGeometry.join(", "));
        setShapes(s);
      },
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, []);
  return { shapes, error };
}

/** Subdivision paths, loaded the first time any country is split. */
function useSubdivisionShapes(shapes: MapShapes | null, needed: boolean) {
  const [subs, setSubs] = useState<Map<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!shapes || !needed || subs) return;
    let live = true;
    loadSubdivisionShapes(shapes.projection).then(
      (m) => live && setSubs(m),
      (e: unknown) => live && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, [shapes, needed, subs]);
  return { subs, error };
}

function PatternDefs({ groups, colors }: { groups: Group[]; colors: Map<string, string> }) {
  return (
    <defs>
      {groups.map((g, i) =>
        g.pattern === "stripes" ? (
          <pattern key={g.id} id={patternId(i)} patternUnits="userSpaceOnUse" width={7} height={7} patternTransform="rotate(45)">
            <rect width={7} height={7} fill="#fff" />
            <line x1={0} y1={0} x2={0} y2={7} stroke={colors.get(g.id) ?? g.color} strokeWidth={3} />
          </pattern>
        ) : g.pattern === "dots" ? (
          <pattern key={g.id} id={patternId(i)} patternUnits="userSpaceOnUse" width={6} height={6}>
            <rect width={6} height={6} fill="#fff" />
            <circle cx={3} cy={3} r={1.4} fill={colors.get(g.id) ?? g.color} />
          </pattern>
        ) : null,
      )}
    </defs>
  );
}

interface Tip {
  code: Iso3;
  x: number;
  y: number;
}

/** The map area. `children` are the floating overlays (title block, toolbar, legend, analysis panel). */
export function MapCanvas({ children }: { children?: ReactNode }) {
  const { shapes, error } = useShapes();
  const project = useEditor((s) => s.project);
  const { subs, error: subError } = useSubdivisionShapes(shapes, project.split.length > 0);
  const activeId = useEditor((s) => s.ui.activeGroupId);
  const mode = useEditor((s) => s.ui.mode);
  const analysisOpen = useEditor((s) => s.ui.analysisOpen);
  const apply = useEditor((s) => s.apply);

  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [transform, setTransform] = useState<ZoomTransform>(zoomIdentity);
  const [tip, setTip] = useState<Tip | null>(null);
  const [menu, setMenu] = useState<MenuAt | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const menuOpen = useRef(false);
  menuOpen.current = menu !== null;

  // d3-zoom only computes the transform; React renders the DOM.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 8])
      .on("zoom", (e: { transform: ZoomTransform }) => {
        setTransform(e.transform);
        setMenu(null);
      });
    select(svg).call(z);
    zoomRef.current = z;
    return () => {
      select(svg).on(".zoom", null);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))) return;
      const { ui } = useEditor.getState();
      if (ui.dialog || menuOpen.current) return; // those overlays close first
      apply(deselect);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [apply]);

  const zoomBy = (k: number) => svgRef.current && zoomRef.current?.scaleBy(select(svgRef.current), k);
  const zoomReset = () => svgRef.current && zoomRef.current?.transform(select(svgRef.current), zoomIdentity);

  const colors = usePolityColors();
  const fills = useMemo(() => {
    const byGroup = new Map(
      project.groups.map((g, i) => [g.id, g.pattern === "solid" ? (colors.get(g.id) ?? g.color) : `url(#${patternId(i)})`]),
    );
    return (code: Iso3) => {
      const gid = project.members[code];
      return (gid && byGroup.get(gid)) || "#fff";
    };
  }, [project.groups, project.members, colors]);

  // Map units: countries, or their subdivisions where split. A split country waits for its geometry.
  const countryPaths = useMemo(() => new Map(shapes?.territories.map((t) => [t.code, t.d]) ?? []), [shapes]);
  const units = useMemo(() => {
    if (!shapes) return [];
    return mapUnits(project, AFRICA)
      .map((code) => ({ code, d: countryPaths.get(code) ?? subs?.get(code) ?? "" }))
      .filter((u) => u.d);
  }, [shapes, project, subs, countryPaths]);
  const splitOutlines = useMemo(
    () => (subs ? project.split.map((c) => ({ code: c, d: countryPaths.get(c) ?? "" })).filter((x) => x.d) : []),
    [subs, project.split, countryPaths],
  );

  // The active polity's units (including nested polities') render last so their outline sits on top.
  const activeIds = useMemo(() => (activeId ? subtreeIds(project, activeId) : new Set<string>()), [project, activeId]);
  const ordered = useMemo(() => {
    const isActive = (c: Iso3) => activeIds.has(project.members[c] ?? "");
    return [...units.filter((t) => !isActive(t.code)), ...units.filter((t) => isActive(t.code))];
  }, [units, project.members, activeIds]);

  const relPos = (e: { clientX: number; clientY: number }) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onContext = (e: ReactMouseEvent, code: Iso3) => {
    e.preventDefault();
    setTip(null);
    setMenu({ code, ...relPos(e) });
  };

  const tipGroup = tip ? project.groups.find((g) => g.id === project.members[tip.code]) : undefined;
  const tipName = tip ? unitName(AFRICA, tip.code) : "";
  const tipHasData = tip ? Object.keys(AFRICA.values.get(tip.code) ?? {}).length > 0 : false;
  const fmt = (code: Iso3, cat: "pop" | "gdp") => {
    const v = valueOf(AFRICA, code, cat);
    return v === undefined ? "—" : formatValue(cat, v);
  };

  return (
    <div className="mapwrap" ref={wrapRef}>
      <svg
        ref={svgRef}
        className={`geo mode-${mode}`}
        viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={`Map of ${AFRICA.meta.scopeLabel}`}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          // Empty map space (sea, graticule, background) deselects. d3-zoom swallows the click after a drag.
          if (!(e.target as Element).classList.contains("territory")) apply(deselect);
        }}
      >
        <PatternDefs groups={project.groups} colors={colors} />
        <g transform={transform.toString()}>
          {shapes && <path className="graticule" d={shapes.graticule} />}
          {ordered.map(({ code, d }) => {
            const name = unitName(AFRICA, code);
            const active = activeIds.has(project.members[code] ?? "");
            return (
              <path
                key={code}
                className={active ? "territory active" : "territory"}
                d={d}
                fill={fills(code)}
                tabIndex={-1}
                aria-label={name}
                onClick={() => apply(clickTerritory, code)}
                onContextMenu={(e) => onContext(e, code)}
                onMouseMove={(e) => setTip({ code, ...relPos(e) })}
                onMouseLeave={() => setTip(null)}
              />
            );
          })}
          {/* Split countries keep their national border on top of the provincial ones. */}
          {splitOutlines.map(({ code, d }) => (
            <path key={`outline-${code}`} className="country-outline" d={d} />
          ))}
        </g>
      </svg>
      {!shapes && (
        <div className="map-status" role="status">
          {error ? `Map geometry failed to load: ${error}` : "Loading map…"}
        </div>
      )}
      {subError && (
        <div className="map-status" role="status">
          Province geometry failed to load: {subError}
        </div>
      )}

      {children}

      <div className={analysisOpen ? "ztools beside-panel" : "ztools"}>
        <button className="icb" title="Zoom in" aria-label="Zoom in" onClick={() => zoomBy(1.5)}>
          <Plus {...ic} />
        </button>
        <button className="icb" title="Zoom out" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.5)}>
          <Minus {...ic} />
        </button>
        <button className="icb" title="Reset view" aria-label="Reset view" onClick={zoomReset}>
          <Maximize {...ic} />
        </button>
      </div>

      {tip && !menu && (
        <div className="tip" style={{ left: tip.x + 14, top: tip.y + 10 }}>
          <b>{tipName}</b>
          <br />
          {tipHasData ? (
            [fmt(tip.code, "pop"), fmt(tip.code, "gdp")].filter((x) => x !== "—").join(" · ")
          ) : (
            <span className="muted">No figures available</span>
          )}
          {tipGroup && (
            <>
              <br />
              <span className="muted">{tipGroup.name}</span>
            </>
          )}
        </div>
      )}

      {menu && <ContextMenu at={menu} bounds={wrapRef} onClose={closeMenu} />}
    </div>
  );
}

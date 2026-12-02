import { AnalysisPanel } from "./components/AnalysisPanel";
import { Dialogs } from "./components/Dialogs";
import { MapCanvas } from "./components/MapCanvas";
import { Legend, MapToolbar, TitleBlock } from "./components/Overlays";
import { ToolsPanel } from "./components/ToolsPanel";
import { AFRICA } from "./data";

/** The ATLAS/BENCH editor (Milestone 1: parity with docs/reference/prototype.html). */
export function App() {
  const meta = AFRICA.meta;
  return (
    <div className="shell">
      <header className="mk-nav">
        <span className="mk-brand">
          ATLAS<em>/BENCH</em>
        </span>
        <span className="mk-crumb">{meta.scopeLabel} · Countries</span>
        {meta.placeholder && <span className="mk-tag">Placeholder data</span>}
      </header>

      <div className="main">
        <ToolsPanel />
        <MapCanvas>
          <TitleBlock />
          <MapToolbar />
          <Legend />
          <AnalysisPanel />
        </MapCanvas>
      </div>

      <footer className="foot">
        <b>Sources</b>
        <span>
          {meta.disclaimer}
          {meta.notes?.length ? " " + meta.notes.join(" ") : ""}
        </span>
      </footer>

      <Dialogs />
    </div>
  );
}

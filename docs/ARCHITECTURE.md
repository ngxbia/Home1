# Architecture

```
            /data (CSV + JSON)                         world-atlas (TopoJSON)
                  │                                            │
        src/data/index.ts  ── buildDataset ──►  Dataset        │
                  │                               │            │
                  ▼                               ▼            ▼
             src/domain  ◄────────────────  src/map/join.ts (features ↔ iso3)
   (aggregate · benchmarks · format ·              │
    project ops · report)                          ▼
                  ▲                         Map renderer (d3-geo path strings,
                  │                         React renders <path>s; d3-zoom on <svg>)
                  │
          zustand store (Project + UI state, undo stack)
                  │
        React components (ToolsPanel, Legend, AnalysisPanel, CompareDialog, …)
                  │
           server/ (M4): POST /api/commentary → Anthropic API
```

## Layers

**`/data`** holds the source of truth. Territories and indicators are separate CSVs joined by `iso3`. Each indicator file has a `.meta.json` with units, reference year, sources and disclaimer. Real-data refresh (M3) writes new files here via scripts; the app never edits them.

**`src/domain`** is pure and fully unit-tested. It knows nothing about React or the DOM:
- `types.ts`: `Dataset`, `Project`, `Group`, …
- `categories.ts`: category definitions (kind, allowed aggregations, formatters).
- `dataset.ts`: strict CSV/JSON parsing.
- `aggregate.ts`: `aggregate`, `ratioOfSums`/`gdpPerCapita`, `rankOf`, `maxMember`.
- `benchmarks.ts`: share-vs-difference logic, scope/world references.
- `format.ts`: every number → string conversion.
- `project.ts`: the project model, default demo project, pure operations, `normalizeProject`.
- `report.ts`: CSV export, deterministic commentary, AI payload + prompt.

**`src/map`**: `join.ts` matches geometry features to territories (ISO numeric id first, `geo_name` fallback). The renderer (M1) should:
- Load `world-atlas/countries-50m.json` (includes small island states that 110m lacks), convert with `topojson.feature`, then `joinFeatures`.
- Project with `d3.geoMercator().fitExtent(...)` (or `geoNaturalEarth1` when World depth lands), compute path strings once with `useMemo`, render `<path>`s in React.
- Use d3-zoom on the `<svg>` only to produce a transform; apply it to a `<g>` via state or a ref (keep React in charge of the DOM it renders).
- Fill: solid colour or an SVG `<pattern>` per group (`<defs>` rendered from the groups list).

**State (M1, built):** `src/state/editor.ts` holds the interaction rules as pure `(state, …args) → state` functions over `{ project, ui }`; `src/state/store.ts` applies them (`apply(op, …args)`). One zustand store holding `project: Project` plus UI state (`activeGroupId`, `mode`, `view`, `analysisOpen`, `leftOpen`, open dialogs). Mutations call the pure ops from `project.ts`. Persist `project` (and optionally UI prefs) to localStorage under a versioned key; load through `normalizeProject`. Keep an undo stack of previous `project` values (M2). Derived stats are computed with selectors/`useMemo`, never stored.

**Components (M1, built):** `src/components/` — `ToolsPanel`, `MapCanvas` (zoom, tooltip, patterns), `ContextMenu`, `Overlays` (title block, toolbar, legend), `AnalysisPanel`, `Dialogs` (compare, export). Components read strings from `src/ui/viewModel.ts`. Original suggested split, mirroring the prototype:
`AppShell`, `TopBar`, `ToolsPanel` (`MapPicker`, `PaintControls`, `CategoryList`, `MapTextFields`), `MapCanvas`, `MapToolbar`, `ZoomControls`, `TitleBlock`, `Legend` (`LegendRow`), `AnalysisPanel` (`OverviewView`, `GroupView`, `TerritoryView`, `BenchToggle`, `StatCard`), `ContextMenu`, `Tooltip`, `CompareDialog` (`MiniBarChart`, `CompareTable`, `Commentary`), `ExportDialog`, `SourcesFooter`. Lucide icons: use `lucide-react` (stroke-width 1.5).

**Server (M4):** a minimal endpoint `POST /api/commentary` that receives the output of `commentaryPayload` (never raw user text beyond group names), builds the prompt with `commentaryPrompt`, calls the Anthropic Messages API with the key from env, and returns plain text. In development, expose it through the Vite dev server proxy or a tiny Node server; in production, deploy as a serverless function next to the static site. Rate-limit and cap `max_tokens`. On any failure the client falls back to `presetCommentary`.

**Export (M4):** build the export SVG from the same React tree (map, title block, legend with headline stats, caption, source line), serialise it with inline styles and the fonts embedded or outlined; rasterise to PNG via `<canvas>` at 2×.

## Conventions

- TypeScript strict; no `any` in app code. Prefer `type` imports.
- Domain functions take the `Dataset` explicitly (no hidden globals), so multiple datasets and depths work later.
- One component per file; colocate a component's CSS in `src/styles/app.css` sections or a sibling `.css` file, always using Industry tokens.
- Tests sit next to the code (`*.test.ts`). UI logic that matters gets extracted into testable functions.

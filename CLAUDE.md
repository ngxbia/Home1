# ATLAS/BENCH

A MapChart-style map editor where **every legend entry is also an analysis group**: the user colours a set of territories, names the group, and the legend computes live statistics for it (population, GDP, life expectancy, land area, lakes, growth). The map is the input device; the legend is the output.

The product is defined by the working prototype in `docs/reference/prototype.html` (open it in a browser: it is the source of truth for behaviour and look) and by `docs/PRD.md`. Build order and status are in `docs/ROADMAP.md`.

## Commands

```bash
npm install          # first run (Node >= 22.12, see .nvmrc)
npm run dev          # Vite dev server
npm run check        # typecheck + unit tests: run before every commit, must pass
npm run test:watch   # Vitest in watch mode
npm run build        # production build to dist/
```

## Stack

Vite 8 · React 19 · TypeScript (strict, `noUncheckedIndexedAccess`) · d3-geo / d3-zoom / d3-selection for the map · topojson-client + world-atlas for geometry · d3-dsv for CSV · zustand for UI state · Vitest.

## Layout

```
data/                     source-of-truth data files (CSV/JSON), joined by ISO codes at runtime
  territories/*.csv       territory list: iso3, iso_n3, name, geo_name, un_member, geo_merge;
                          africa-admin1.csv = subdivisions (code, iso3, name, type…) for splitting countries
  geometry/               africa-admin1.topo.json, built by `npm run build:provinces` (scripts/)
  indicators/*.csv        one row per territory, one column per category; empty cell = no data
  indicators/*.meta.json  units, year, sources, disclaimer for a dataset
                          africa-wb.* = real data the app uses (npm run fetch:data); africa-placeholder.* = test fixture
src/domain/               PURE stats engine: types, categories, aggregation, benchmarks, formatting,
                          project model + operations, CSV/commentary. No DOM, no React, no fetch.
src/map/                  geometry join (joinTopology merges geo_merge shapes) and projection to SVG paths
src/state/                editor.ts: pure editor operations (tested); store.ts: zustand store + autosave; persist.ts
src/ui/viewModel.ts       domain results → strings/cards for components (tested)
src/components/           React components (ToolsPanel, MapCanvas, ContextMenu, Overlays, AnalysisPanel, Dialogs)
src/data/index.ts         loads /data into the app (Vite ?raw imports)
src/styles/industry.css   the Industry design system tokens + components (vendored, don't edit casually)
src/test/fixtures.ts      loads the real dataset and builds tiny hand-checkable datasets for tests
docs/                     brief, PRD, architecture, data, roadmap, design-system guide, reference prototype
```

## Rules that matter

**Statistics honesty (non-negotiable; tests enforce these):**
- Intensive data (life expectancy, growth rates) is **never summed**. Default is the population-weighted mean. `CATEGORIES[k].allowedAggs` is the single source of which aggregations the UI may offer.
- Group ratios (GDP per capita) are **Σnumerator ÷ Σdenominator**, never an average of per-territory ratios. Use `ratioOfSums` / `gdpPerCapita`.
- Missing data is **missing, not zero**. Aggregates skip it and report coverage (`n` of `of`). Show "4 of 6 with data" when coverage is partial.
- Shares ("12% of Africa") only for sums of additive data; everything else compares as a difference ("+2.3 yrs vs World"). Use `groupComparisons` / `territoryComparisons`; never hand-roll comparison maths in a component.
- Every screen and export that shows numbers also shows the dataset's source line / disclaimer.

**Architecture:**
- All stats maths lives in `src/domain` and is unit-tested. Components call domain functions and format with `src/domain/format.ts`. If you need a new calculation, add it to the domain with a test first.
- Project state is the `Project` type in `src/domain/types.ts`; change it only through the pure operations in `src/domain/project.ts` (they return new objects, which makes undo trivial). Anything loaded from storage, files or URLs goes through `normalizeProject`.
- Geometry and data are separate files joined by ISO 3166 codes (`iso3`; `iso_n3` for world-atlas features; `geo_name` as fallback for territories without a numeric code; `geo_merge` folds extra shapes into a territory, merged with `joinTopology`). Keep `iso_n3` as a string ("012").
- Group colours are concrete CSS colour strings, never `var(--…)`, so SVG/PNG export renders correctly.
- The Anthropic API key lives only on the server (M4). The browser never sees it.

**Design:** use the Industry design system (`docs/design-system.md`): tokens via `var(--color-*)`, `var(--font-*)`; square corners; hairline borders; `.blueprint` frames with four `<i class="corner …">` marks; Barlow Condensed uppercase headings; Lucide icons at stroke-width 1.5; themed `:focus-visible`. Match the prototype's visual language rather than inventing new components.

**Content sensitivity:** Somaliland is part of Somalia (owner decision; one shape, one data row via `geo_merge`). Western Sahara is shown separately (`un_member=false`) pending an M3 decision. Groupings are user-defined and illustrative; keep the caption "Groupings are illustrative, not political designations" in the demo. Don't add political labels to territories. See `docs/DATA.md` §Disputed territories before changing how they're handled.

## How to work in this repo

- Work milestone by milestone from `docs/ROADMAP.md` (the `/next-milestone` skill does this). Tick checkboxes as items land and add a line to the Decisions log for any judgment call.
- Items marked ❓ are product decisions for the owner: ask before building them.
- For UI work, compare against `docs/reference/prototype.html` side by side. Parity first, improvements second, and list deliberate deviations in the Decisions log.
- Keep `npm run check` green. Add tests with every domain change; for UI, test the logic you extract (hooks, selectors) rather than snapshotting markup.
- Small, focused commits with clear messages.

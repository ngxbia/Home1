# Roadmap

Work top to bottom. Tick items as they land. ❓ marks a product decision for the owner: ask before building it. Each milestone ends with `npm run check` green and a short note in the Decisions log.

## M0 · Scaffold ✅
- [x] Data extracted from the prototype into ISO-keyed CSV/JSON (`/data`)
- [x] Pure stats engine in `src/domain` with tests (aggregation, benchmarks, formatting, project ops, CSV, commentary, geometry join)
- [x] Vite + React + TS scaffold with a smoke screen showing live group stats
- [x] Claude Code setup: `CLAUDE.md`, docs, `/next-milestone` and `/preflight` skills, `.claude/settings.json`
- [x] `npm install`; commit the generated `package-lock.json`
- [x] `npm run check` passes under real Vitest (the engine was verified with Node's test runner and `tsc` before handoff; confirm here)
- [x] `npm run dev` shows the smoke screen with no console errors (fonts load from Google Fonts)
- [x] If any dependency version fails to resolve, bump to the current compatible release and note it below

## M1 · Editor parity with the prototype ✅
Goal: the React app does everything `docs/reference/prototype.html` does, using the domain engine for every number. Spec: `docs/PRD.md`.
- [x] zustand store: `project` + UI state; localStorage persistence via `normalizeProject` (new key `atlasbench-v1`)
- [x] App shell and layout (top bar, collapsible tools column, map area, footer) in the Industry style
- [x] Map: world-atlas 50m geometry, `joinFeatures`, Mercator fit to Africa, graticule, zoom 1–8× (wheel, drag, buttons, reset)
- [x] Group fills: solid / stripes / dots via SVG `<pattern>`s; active-group outline on top
- [x] Modes: paint / erase / inspect; tooltip; right-click context menu
- [x] Legend: rows with swatch, count, headline value; click to activate; double-click rename; drag reorder; new group; headline select; caption
- [x] Tools column: map picker (display only), paint swatches and patterns, category toggles with aggregation selects limited by `allowedAggs`, title and caption fields
- [x] Analysis panel: overview / group / territory views, benchmark toggle, stat cards, GDP-per-capita card, member chips, clear/delete group, ranks
- [x] Compare dialog: mini bar charts, comparison table with Africa and World columns, preset commentary, disclaimer
- [x] Export dialog with working CSV (`groupStatsCsv`); PNG/SVG shown as "coming soon"
- [x] Escape closes overlays; focus management for dialogs and the context menu
- [x] Remove the Milestone 0 smoke screen
- [x] Side-by-side check against the prototype; list deliberate deviations below

## M2 · Editing quality
- [ ] Undo/redo (Ctrl/Cmd+Z, Shift+Z) over `project` changes
- [ ] Save/open project as a `.atlasbench.json` file; "Reset to demo"; "New blank map"
- [ ] Empty states and first-run hints (no groups, empty group)
- [ ] Accessibility pass: keyboard-operable territory list as an alternative to clicking the map, ARIA labels, pattern + colour so groups aren't distinguished by colour alone
- [ ] Coverage display ("4 of 6 with data") wherever an aggregate is partial
- [ ] ❓ Shareable link (project encoded in the URL) — useful but makes URLs long; confirm with owner

## M3 · Real data
- [ ] ❓ Decide Western Sahara handling (see `docs/DATA.md` §Disputed territories); Somaliland is settled (part of Somalia)
- [ ] ❓ Choose lake source and count definition (HydroLAKES vs GLWD, size threshold)
- [x] `scripts/fetch-data.mjs` per `docs/DATA.md`; generates `africa-wb` + world benchmarks (owner request: real data now)
- [ ] Add the five island states (CPV, COM, MUS, STP, SYC) to territories
- [ ] Dataset switcher (placeholder vs World Bank year); footer shows the active dataset's sources and year
- [x] Remove the "Placeholder data" tag when a real dataset is active

## M4 · Export and AI commentary
- [ ] Map as SVG and PNG (2×): map, title block, legend with headline stats, caption, source line; fonts embedded or outlined
- [ ] `server/`: `POST /api/commentary` using the Anthropic TypeScript SDK; key from env (`.env`, never committed); model from `ANTHROPIC_MODEL` (default to a current fast model, e.g. `claude-haiku-5-5`; confirm names at docs.claude.com); `max_tokens` cap; basic rate limit
- [ ] Client calls the endpoint with `commentaryPayload`; shows "AI-generated · verify before use"; falls back to `presetCommentary` on any error
- [ ] Vite dev proxy for `/api`

## M5 · Map depths
- [ ] ❓ Which depths and regions first (World countries? Africa admin-1 for a few countries?), since admin-1 data is scarce
- [ ] Map picker becomes functional: World → continent → country subdivisions (per-country split/merge landed early, owner request)
- [ ] Geometry pipeline (Natural Earth admin-1 → TopoJSON, simplified per depth); data keyed by ISO 3166-2
- [ ] Scope-aware benchmarks ("vs Kenya" at county level)

## M6 · Ship
- [ ] ❓ Hosting choice (e.g. a static host with serverless functions)
- [ ] GitHub Actions: `npm ci && npm run check && npm run build` on every push
- [ ] Playwright smoke test: load, paint a territory, see the legend value change, open compare
- [ ] Production build size check; lazy-load geometry

---

## Prototype issues already fixed in the engine
Keep these fixed when porting the UI:
1. Intensive categories could be summed (life expectancy "Sum") → aggregation options are limited by kind (`allowedAggs`, `sanitizeAgg`).
2. The territory view treated population growth as additive ("x% of group") → comparisons are driven by category kind.
3. "Average" of an additive category was compared with the world *total* → compared with world total ÷ number of countries.
4. Choosing "Min–max" for the headline stat crashed legend formatting → `formatAgg` handles ranges.
5. Missing data would have counted as zero → skipped, with coverage reported.
6. The AI prompt hard-coded "African countries" and units → built from dataset metadata.
7. CSV export didn't neutralise spreadsheet formulas in group names → fixed in `groupStatsCsv`.
8. Group colours were CSS-variable lookups → concrete colours so exports render.
9. Demo group "Southern Cone" (a South American term) renamed "Southern Africa".

## Decisions log
- 2026-11 · Stack: Vite 8 + React 19 + TS + d3 + zustand + Vitest. Web app first; desktop/mobile wrappers later if needed.
- 2026-11 · Comparison wording: "12.4% of Africa", "+2.3 yrs vs World" (the prototype wrote "12.4% Africa").
- 2026-12 · M0 closed: `npm install` resolved every declared range with no bumps (Vite 8, Vitest 5.1, TS 6); `npm run check` green (47 tests); smoke screen renders with no console errors under Node 22.
- 2026-12 · Owner decision: Somaliland is part of Somalia, not a separate territory. Removed the `SOL` row (Somalia's placeholder figures already covered the whole country, so the prototype double-counted); Somalia's map shape now includes Somaliland via the new `geo_merge` column and `joinTopology`. 50 territories. Western Sahara remains an open question for M3.
- 2026-12 · M1 landed. Pure editor operations in `src/state/editor.ts` (tested) wrapped by a zustand store; only the `project` is autosaved (`atlasbench-v1`), UI state (active group, mode, panels) starts fresh each load with the first group active (the prototype persisted UI state and opened on Sahel Belt).
- 2026-12 · M1 deliberate deviations from the prototype: territory outlines use `vector-effect: non-scaling-stroke` so they stay hairline when zoomed (the prototype thickened them up to 8×); zoom buttons jump without animation; zoom controls move left of the analysis panel while it is open (the prototype hid them under it); floating frames show their corner registration marks (the prototype's never rendered); aggregation selects list only each category's allowed aggregations; "territories" instead of "countries" in counts; stat cards and compare cells show "n of m with data" when coverage is partial; the compare table's share lines use the "12.4% of Africa" wording for every Sum of additive/count data (the prototype skipped lakes); legend rows are keyboard-operable (Enter selects, F2 renames); Map as PNG/SVG shown as "Coming soon" (M4).
- 2026-12 · Compare commentary is the deterministic preset, labelled as such; "Regenerate" recomputes it. AI commentary is M4.
- 2026-12 · Owner request: clicking empty map space or pressing Escape deselects (no active group). With nothing selected, clicking a territory shows its breakdown and edits nothing (previously it created a new group).
- 2026-12 · Owner request: fill palette expanded to 14 colour families × 9 shades (generated in OKLCH, stored as hex), a custom colour picker and a recently-used row (localStorage `atlasbench-recent-colors-v1`, per browser, not part of the project). Map fills are user content, so the design system's single-accent rule applies to the interface chrome, not to group colours.
- 2026-12 · Owner request: legend entries renamed **polities**, with confederations (members drawn in shades of the parent colour) and unions (members keep their colour, tinted 30% toward the union's). One parent at most, nesting allowed (unions of confederations), no cycles; stats aggregate the whole subtree. `Group` keeps its name in code. Older saved projects load as flat polities. Containers may also hold territories directly. Preset commentary compares top-level polities only, to avoid comparing a union with its own members.
- 2026-12 · Owner request (pulled forward from M5): split any of 49 countries into Natural Earth admin-1 subdivisions from the right-click menu, merge back by plurality (unassigned counts). Subdivisions are clipped to the map's country outlines; Western Sahara is not splittable; Somalia's north-west is one neutrally named piece. Province figures: none yet (shown as missing, never zero); sourcing them is next.
- 2026-12 · Found while building provinces: world-atlas's Morocco outline includes most of Western Sahara (the 'W. Sahara' shape is only the eastern strip). Flagged for the open Western Sahara decision; not changed.
- 2026-12 · Owner request: use real-world data only. The app now loads World Bank WDI 2023 country figures (+ OCHA COD-PS province populations for 19 countries that pass name, year ≥ 2015 and national-total checks). Placeholder files kept as the test fixture. Lakes: no real source yet, so empty and switched off by default. No dataset switcher yet (future projections will arrive as another dataset).

# ATLAS/BENCH

A map editor where every legend entry is also an analysis group. Colour a set of territories, name the group, and the legend tells you what that grouping adds up to: combined population, GDP, population-weighted life expectancy, land area, lakes, growth. Compare groups side by side, export the numbers.

This repository turns the Claude Design prototype into a real web app, built step by step with Claude Code.

**Status:** Milestone 1 complete: the map editor works end to end (paint, legend groups with live statistics, analysis panel, compare, CSV export, autosave). Next is Milestone 2, editing quality. See [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Building it with Claude Code

1. Put this folder in a GitHub repository (or open it locally with Claude Code in your terminal, desktop app or IDE).
2. Start Claude Code in the folder. It reads [`CLAUDE.md`](CLAUDE.md) automatically.
3. Type **`/next-milestone`**. Claude picks up the first unfinished milestone, plans it, builds it, runs the checks and ticks it off. It will stop and ask you when a milestone needs a decision only you can make (marked ❓ in the roadmap).
4. Type **`/preflight`** any time to run the full check.

Type `/next-milestone` to continue with the next unfinished milestone.

## Running it yourself

Requires Node.js 22.12 or newer.

```bash
npm install
npm run dev      # open the printed localhost URL
npm run check    # typecheck + tests
```

## What's where

| Path | What |
|---|---|
| `CLAUDE.md` | Instructions Claude Code follows in this repo |
| `docs/BRIEF.md` | The original project brief |
| `docs/PRD.md` | What the app must do, interaction by interaction |
| `docs/ARCHITECTURE.md` | How the code is organised |
| `docs/DATA.md` | Data sources, units, the real-data pipeline, disputed-territory notes |
| `docs/ROADMAP.md` | Milestones, open decisions, decisions log |
| `docs/reference/prototype.html` | The working prototype (open in a browser; needs internet for map data) |
| `docs/reference/layout-options.html` | Layout alternatives explored during design |
| `data/` | Territories and indicator files (placeholder figures for now) |
| `src/domain/` | The statistics engine (pure TypeScript, unit-tested) |
| `src/state/` | Editor operations (pure, tested), zustand store, autosave |
| `src/ui/` | View models: domain results → strings for components (tested) |
| `src/components/` | React components (tools column, map, legend, analysis panel, dialogs) |
| `src/map/` | Geometry join (incl. merged shapes) and projection |

## Data

Country figures are **World Bank World Development Indicators (2023, CC BY 4.0)**; province populations for 19 countries come from **OCHA COD-PS via HDX (CC BY)**; boundaries are **Natural Earth** (public domain). Freshwater lake counts are not yet available. Refresh with `npm run fetch:data`; details in `docs/DATA.md`.

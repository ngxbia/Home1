# Project brief (v1, July 2026)

*Converted from the original design brief. The prototype in `reference/prototype.html` is the result of this brief and supersedes it where they differ.*

## 1. The core idea

In MapChart the workflow is **pick a colour → click countries → name the legend entry**, and the legend is purely a label. ATLAS/BENCH adds one thing: the user selects **data categories** (population, GDP, life expectancy, land area, number of freshwater lakes…), and from then on every legend entry doubles as a **computed cohort**. As territories are added to or removed from it, its stats recalculate live. Naming a group "Sahel states" instantly shows its combined population, average life expectancy, share of the continent's GDP, and so on.

> **Design thesis:** a legend entry = a named set of territories + a colour/pattern + **a live row of aggregate statistics**. The map is the input device; the legend is the output.

## 2. Scope of the first prototype

- **Map:** Africa, country level. The map picker shows the full hierarchy (World → continents → subdivisions) so the multi-depth idea is visible, but only Africa is wired up.
- **Data categories:** population, GDP, life expectancy, land area, freshwater lakes (population growth was added during prototyping). Toggleable per project.
- **Editing:** colour picker and patterns (stripes/dots) per entry, click-to-assign territories, rename entries, map title and caption, zoom/pan, export.
- **Compare mode:** side-by-side stats table of all legend groups.

## 3. Aggregations

The right aggregation depends on the data type, so each category carries a sensible default with an override:

| Category | Type | Default | Secondary |
|---|---|---|---|
| Population | Additive | Sum | % of continent |
| GDP | Additive | Sum | % of continent |
| Life expectancy | Intensive | **Population-weighted average** | Min–max range |
| Land area | Additive | Sum | % of continent |
| Freshwater lakes | Count | Sum | Max (which country) |

A plain average of life expectancy over Nigeria + Seychelles would be misleading, so population weighting is the honest default for per-capita and intensive measures. Derived ratios (a group's GDP per capita) are computed as **sum ÷ sum**, never averaged.

## 4. Design questions (resolved in the prototype)

- **Where stats live:** hybrid. One headline stat per legend row, full breakdown in a floating analysis panel.
- **Overall layout:** collapsible tool column on the left, full-bleed map, floating title block, legend, toolbar and analysis panel. Alternatives explored are in `reference/layout-options.html`.

## 5. Data: prototype vs real

The prototype embeds hand-written plausible figures for 51 territories. For real data:

- **World Bank Open Data API:** population, GDP, life expectancy, land area, growth. Free, per-country indicator codes, JSON.
- **Our World in Data / UN Data:** downloadable CSVs where an API is overkill; ship a snapshot and refresh annually.
- **Natural Earth:** free geometry for world/continent/admin-1 boundaries (the map depth levels), keyed by ISO codes.
- **Niche data (freshwater lakes):** no clean global API; curate a static table once (e.g. from GLWD or HydroLAKES) and version it with the app.
- **Architecture:** keep geometry and data as separate files joined by ISO 3166 codes at runtime. Adding a dataset means dropping in one CSV; adding a map never touches data.

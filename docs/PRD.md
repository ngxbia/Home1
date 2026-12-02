# Product requirements

What the app must do, written from the working prototype (`reference/prototype.html`). Where this document and the prototype disagree on *behaviour*, this document wins (it records fixes); on *look*, the prototype wins.

## Users and jobs

Analysts, students, journalists, policy and advisory teams who want to **sketch a grouping of territories and immediately see what that grouping adds up to**, then share a clean map and the numbers behind it. Example: "If we treat the Sahel belt as one bloc, how many people, how much GDP, what life expectancy?"

## Screen layout (desktop first)

| Area | Contents |
|---|---|
| Top bar | Brand `ATLAS/BENCH`, breadcrumb (scope · depth), "Placeholder data" tag when the dataset is a placeholder |
| Left tool column (300px, collapsible to a 36px rail labelled "Tools") | **Map** picker (Africa — Countries; other depths shown as out of scope) · **Paint** (active group indicator, fill swatches, pattern solid/stripes/dots) · **Data categories** (checkbox + aggregation select per category) · **Map text** (title, caption) |
| Map (fills the rest) | Graticule grid background, territories, floating **title block** (top-left), **toolbar** (top-right), **legend** (bottom-left), **zoom controls** (bottom-right), floating **analysis panel** (right) |
| Footer | "Sources" + dataset disclaimer |

## Interactions

### Map
- Hover a territory → tooltip: name, population, GDP, group name if assigned.
- **Paint mode** (default): click assigns the territory to the active group; clicking a member of the active group unassigns it. If no group is active, a click only shows the territory breakdown (nothing is edited). A territory belongs to at most one group.
- Clicking empty map space (sea, background) or pressing Escape (when no dialog or menu is open) deselects: no active group, analysis panel back to the overview.
- **Erase mode:** click unassigns.
- **Inspect mode:** click opens the territory breakdown in the analysis panel.
- Right-click → context menu: header (name · group or "unassigned"), *Country breakdown*, *Assign to {active group}* (if not already in it), *Start painting with this fill* (makes its group active), *Remove from {group}*.
- Zoom 1×–8× with wheel/drag and the +, −, reset buttons. Active group's territories get a darker, thicker outline and render on top.
- Cursor reflects mode (crosshair / pointer / not-allowed).

### Polities, confederations and unions
- Legend entries are **polities** (`Group` in code). Each has a kind: **polity**, **confederation** (a large polity made of member polities) or **union** (a grouping of sovereign polities).
- A polity belongs to at most one confederation or union (`parentId`); confederations and unions can nest (e.g. a union of confederations). Only confederations and unions can have members; cycles are impossible.
- A confederation's or union's figures cover every territory of every member plus any it holds directly; nothing is counted twice.
- Colours: confederation members are drawn in evenly spaced shades of the confederation's drawn colour; union members keep their own colour, tinted 30% toward the union's (`polityColors`). Applied recursively.
- Deleting a confederation/union moves its members up a level; turning one into a plain polity does the same.
- Compare and CSV list every polity in legend tree order (parents' columns include their members'); preset commentary compares top-level polities only.

### Splitting countries into provinces
- Right-click a country → **Split into N provinces/states/regions** (49 countries; not Western Sahara). Its subdivisions inherit its polity and are painted individually; the national border stays drawn on top.
- Right-click a subdivision → **Merge back into {country}**. The country goes to whichever holds most of its subdivisions, counting "unassigned" as a contender.
- Subdivisions have no figures yet: tooltips and the breakdown say so; a polity holding part of a country shows coverage ("4 of 6 with data"); holding all of it counts the whole country.

### Legend
- Rows form a tree (indented under their confederation/union, which can be collapsed). New **Polity / Confederation / Union** buttons.
- Drag a row onto another row to place it before that row (and into the same parent); drag onto the lower part of a confederation/union row to nest it inside.
- One row per group, in legend order: drag handle, swatch (fill/pattern), name, member count, **headline stat** value.
- Click a row → it becomes the active paint group and the analysis panel shows it.
- Double-click the name → inline rename (Enter commits, Escape cancels, blur commits; empty names are ignored).
- Drag rows to reorder.
- "New group" button.
- **Headline stat** select: any enabled category; drives the value shown on each row.
- Caption shown under the legend.

### Paint panel
- Fill: a row of colour families (Steel = the Industry accent ramp, then reds, oranges, yellows, limes, greens, teals, cyans, blues, indigos, purples, pinks, browns, greys); clicking a family shows its 9 shades, light to dark (`COLOR_FAMILIES` in `src/domain/color.ts`). A **Custom…** picker takes any colour; a **Recent** row lists the last 12 colours used (saved per browser). Swatch click recolours the active group (creating one if none). Colours are stored as `#rrggbb`.
- Pattern: solid, stripes (45°), dots. Patterns use the group colour on white.

### Data categories
- Toggle each category on/off; disabled categories disappear from legend headline options, the analysis panel, compare mode and CSV.
- Aggregation select per category, **limited to the category's allowed aggregations** (intensive data cannot be summed). If the headline category is switched off, the headline moves to the first enabled category.

### Analysis panel (floating, toggle from the toolbar, closable)
Three views with a back button:
1. **Overview:** "Analysis · N groups"; benchmark toggle (vs Africa / vs World / Both); each group with swatch, name, member count, headline value (click → group view); count of unassigned territories; "Compare all groups" button.
2. **Polity view:** editable name; Type (polity/confederation/union) and Part of selects; benchmark toggle; a two-column grid of stat cards, one per enabled category: label + aggregation, value, comparison line (shares for sums of additive data; differences for means and intensive data), plus "max: Tanzania (22)" for lake sums; a **GDP per capita (Σ÷Σ)** card when population and GDP are both enabled; member chips (click → territory view); *Clear group*, *Delete group*.
3. **Territory view:** name, group chip (click → group view); per category: rank (#n/N), value, comparisons vs group / scope / world; GDP per capita with rank; note that ranks are within the mapped territories.

### Compare dialog
- Bar charts per enabled category (bars in group fill), then a table: rows = category · aggregation, columns = groups + Africa + World; sum rows also show "% Afr · % Wld"; GDP per capita row; territory count row.
- **Commentary** box: AI-generated when available (M4), otherwise the deterministic `presetCommentary`; labelled accordingly; *Regenerate* button.
- Disclaimer underneath.

### Export dialog
- Map as PNG, Map as SVG (M4), **Group statistics as CSV** (works from M1; `groupStatsCsv`).

### Persistence
- The project autosaves to localStorage and restores on load (through `normalizeProject`). Escape closes dialogs and menus.

## Aggregations and comparisons (engine contract)

Implemented and tested in `src/domain`. Summary:

| Kind | Categories | Allowed | Default | Comparison |
|---|---|---|---|---|
| additive | population, GDP, land area | sum, avg, range | sum | sum → share of scope/world; avg → difference vs per-country mean |
| count | freshwater lakes | sum, avg, range | sum | as additive |
| intensive | life expectancy, pop. growth | wavg, avg, range | wavg | difference vs scope/world |

- Weighted means weight by population; members without a weight are skipped.
- Ranges show min–max and which territories hold them.
- Missing values are skipped; coverage is reported.
- GDP per capita for any set = Σgdp ÷ Σpop × 1000 (US$).

## Non-goals (for now)

Mobile layout, real-time collaboration, user accounts, choropleth-by-value maps (groups are categorical), editing the underlying data in the app.

## Quality bar

- No console errors; no layout shift when panels open.
- Keyboard: every control reachable; visible themed focus; Escape closes overlays.
- Numbers on screen, in CSV, in compare mode and in commentary always come from the same domain functions.
- Every place numbers appear carries the source/disclaimer.

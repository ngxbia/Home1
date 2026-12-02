# Data

## What the app uses (real data)

| File | Contents |
|---|---|
| `data/indicators/africa-wb.csv` | **World Bank WDI 2023** country figures (population, GDP, life expectancy, land area, population growth), converted to app units; plus **province populations** for 19 countries (rows keyed by subdivision code, `pop` only) |
| `data/indicators/africa-wb.meta.json` | Units (with indicator codes), sources, notes (gaps, province years), disclaimer shown in the footer |
| `data/indicators/world-benchmarks-wb.json` | World (`WLD`) values for the same indicators; `countries: 196` |

Built by `npm run fetch:data` (`scripts/fetch-data.mjs`, `--year` to change the reference year). Rules:
- Country values are for the reference year; if missing, the latest value from the previous 5 years is used and listed in the notes. Still missing = empty (Western Sahara has no World Bank series; South Sudan and Eritrea have no 2023 GDP).
- **Province populations** come from OCHA's *Common Operational Datasets – Population Statistics* (HDX "Global – Subnational Population Statistics", CC BY). A country is included only if (1) its admin-1 units match ours one-to-one by name (hand-reviewed spelling variants are listed in the script), (2) the reference year is 2015 or later, and (3) the provinces add up to within 25% of the World Bank national figure. That gives AGO, BEN, CAF, CMR, GAB, LBR, LSO, MOZ, MRT, NER, NGA, SEN, SLE, SSD, SWZ, TGO, ZAF, ZMB, ZWE. Skipped with reasons in the script's report: different boundaries (e.g. KEN, ETH, COD, TZA, UGA, BFA), figures before 2015 (DJI, EGY, ERI), inconsistent totals (RWA), names that don't correspond (MDG, MLI), or no OCHA data (DZA, MAR, LBY, COG, GMB, GNB, GNQ).
- Provinces have **population only**; their other figures are missing. A polity holding all of a country uses the national figures.
- **Freshwater lakes:** no real source chosen yet (❓ below), so the column is empty and the category starts switched off.

The placeholder files below remain as the unit-test fixture (stable, hand-checkable numbers); the app no longer shows them.

## Placeholder data (test fixture)

| File | Contents |
|---|---|
| `data/territories/africa.csv` | 50 territories: `iso3`, `iso_n3` (ISO numeric, zero-padded string), display `name`, `geo_name` (the name used by world-atlas / Natural Earth), `un_member`, optional `geo_merge` (semicolon-separated geometry names drawn as part of this territory) |
| `data/indicators/africa-placeholder.csv` | **Placeholder** figures for each territory: `pop` (millions), `gdp` (US$ billions, nominal), `life` (years), `area` (thousand km²), `lakes` (count of major freshwater lakes), `growth` (% per year) |
| `data/indicators/africa-placeholder.meta.json` | Units, reference year (2025), sources, disclaimer |
| `data/indicators/world-benchmarks.json` | Fixed world reference values: totals for additive data, averages for intensive data, plus `countries: 196` |

These are illustrative values carried over from the prototype, used only by tests. They are **not** to be cited.

### Known gaps
- **Island states missing:** Cabo Verde (CPV), Comoros (COM), Mauritius (MUS), São Tomé and Príncipe (STP) and Seychelles (SYC) are absent because the prototype used 110m geometry, which omits them. They come back in M3 with real data and 50m geometry.
- **Somaliland:** not a separate territory. Natural Earth ships it as its own polygon (no ISO code); `geo_merge` on Somalia's row folds it into Somalia's outline (`joinTopology` merges the shapes along shared arcs, so no internal border is drawn). Somalia's placeholder figures already describe the whole country, so the prototype's separate Somaliland row (which double-counted) was removed.

## Provinces (subdivisions)

Countries can be split into their first-level subdivisions (provinces, states, regions…) from the map's right-click menu.

| File | Contents |
|---|---|
| `data/territories/africa-admin1.csv` | 849 subdivisions of 49 countries: `code` (ISO 3166-2 where Natural Earth has a unique one, else its `adm1_code`), `iso3` (parent country), `name`, `type`, `iso_3166_2`, `wikidata` (for joining real figures later) |
| `data/geometry/africa-admin1.topo.json` | Their shapes (TopoJSON object `provinces`, ~580 kB), loaded only when a country is first split |

Built by `npm run build:provinces` (`scripts/build-provinces.mjs`) from **Natural Earth 10m admin-1** (public domain; downloaded to `data/raw/`). Each country's subdivisions are clipped to that country's outline as the map draws it, so a split country covers exactly the same area and meets its neighbours cleanly. Names are Natural Earth's English names without a trailing type word ("Kano State" → "Kano").

Choices and known limitations:
- **Somalia** (owner decision: Somaliland is part of Somalia): Natural Earth has one shape for the five north-western regions; it is named after them, "Awdal, Woqooyi Galbeed, Togdheer, Sanaag & Sool" (`SO-NW`), not given a political label. Somalia therefore splits into 14 pieces, not 18 regions.
- **Western Sahara** is never offered for splitting (its status is an open decision).
- **Morocco's outline already includes most of Western Sahara** in the world-atlas geometry the map uses (Morocco ≈ 582,000 km² reaching 21°N; the "W. Sahara" shape is only the ≈ 91,000 km² eastern strip, not the full ≈ 266,000 km²). The prototype drew it the same way. Splitting Morocco therefore shows Natural Earth's Moroccan regions south to 21°N. This is part of the open Western Sahara decision below.
- Natural Earth is out of date for some countries (e.g. Kenya shows its 8 former provinces, not the 47 counties of 2013; Morocco its pre-2015 regions). Newer boundaries (e.g. geoBoundaries, OCHA COD-AB) can replace a country's subdivisions later.
- **Figures:** subdivisions have no indicator values yet, so a polity holding only part of a split country shows "n of m with data". A polity holding every subdivision of a country counts the whole country's figures. Indicator CSVs may include subdivision rows (by `code`) when real province figures are added.

## Real data (Milestone 3)

### Indicators: World Bank Open Data (licence CC BY 4.0)

| Category | Indicator code | Conversion to app units |
|---|---|---|
| Population | `SP.POP.TOTL` | ÷ 1,000,000 → millions |
| GDP (current US$) | `NY.GDP.MKTP.CD` | ÷ 1,000,000,000 → billions |
| Life expectancy at birth | `SP.DYN.LE00.IN` | years, as is |
| Land area (sq. km) | `AG.LND.TOTL.K2` | ÷ 1,000 → thousand km² |
| Population growth (annual %) | `SP.POP.GROW` | as is |

API shape (v2): `https://api.worldbank.org/v2/country/{ISO3;ISO3;…}/indicator/{CODE}?format=json&date={YEAR}&per_page=1000`. The response is `[paging, rows]`; each row has `countryiso3code`, `date`, `value` (may be null). World totals use country code `WLD`. Check the API docs for the "most recent non-empty value" option if a single year leaves gaps.

**Pipeline to build** (`scripts/fetch-worldbank.ts`, run with `npx tsx`):
1. Read territory codes from `data/territories/africa.csv`.
2. Fetch each indicator for those codes and for `WLD`, for a chosen reference year.
3. Convert units; write `data/indicators/africa-wb-{YEAR}.csv` (empty cell where `value` is null; never 0) and a matching `.meta.json` (`placeholder: false`, sources with indicator codes, retrieval date).
4. Write `data/indicators/world-benchmarks-wb-{YEAR}.json` from the `WLD` series (life expectancy and growth from WLD directly; they are already population-weighted aggregates).
5. Print a coverage report (which territory × indicator is missing) and exit non-zero if a whole indicator is empty.
6. Raw API responses go to `data/raw/` (gitignored) for reproducibility.

### Freshwater lakes
No clean global API. Options to evaluate with the owner (❓ in the roadmap):
- **HydroLAKES** (HydroSHEDS): polygons for lakes ≥ 10 ha. Count per country by overlaying with country boundaries; needs a size threshold to be meaningful (e.g. ≥ 1 km² or ≥ 100 km²).
- **GLWD** (Global Lakes and Wetlands Database): the source named in the brief.
Whichever is chosen, the count definition (threshold, freshwater vs saline, reservoirs or not, how lakes spanning borders count) must be written into the dataset's `.meta.json` and shown in the UI. Check each source's licence before shipping.

### Geometry: Natural Earth (public domain), via the `world-atlas` package
- Country level: `world-atlas/countries-50m.json`. Feature `id` is the ISO numeric code; `properties.name` is the short name.
- Admin-1 (M5): Natural Earth `ne_10m_admin_1_states_provinces`, keyed by `iso_3166_2`. Convert to TopoJSON with `mapshaper` and simplify per depth.

## Disputed territories

**Somaliland: decided (owner, 2026-12).** Somaliland is treated as part of Somalia, not as a separate territory: one selectable shape (Somalia's outline including Somaliland), one data row. This also matches World Bank/UN series for Somalia, which cover the whole country, so M3 needs no special case.

**Western Sahara ❓** is still shown as a separate, selectable territory and has no World Bank series. Note that the map's Morocco outline already includes most of it (see §Provinces). Decision needed before M3 (options): (a) keep it selectable and show "no data"; (b) fold it into a neighbouring territory's shape via `geo_merge`; (c) offer Natural Earth's point-of-view variants as a setting. Record the decision in the roadmap's Decisions log and in the dataset `.meta.json`.

## Adding a dataset
1. Add `data/indicators/<id>.csv` with an `iso3` column and any of `pop,gdp,life,area,lakes,growth` (empty = no data).
2. Add `<id>.meta.json` (copy the placeholder one; set `placeholder`, `referenceYear`, `units`, `sources`, `disclaimer`).
3. Register it in `src/data/index.ts`. Parsing is strict: unknown territory codes or non-numeric cells fail loudly.
4. New *categories* (e.g. CO₂ emissions) also need an entry in `src/domain/categories.ts` with the right `kind`, plus tests.

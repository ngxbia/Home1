# Data

## What ships today

| File | Contents |
|---|---|
| `data/territories/africa.csv` | 51 territories from the prototype: `iso3`, `iso_n3` (ISO numeric, zero-padded string), display `name`, `geo_name` (the name used by world-atlas / Natural Earth), `un_member` |
| `data/indicators/africa-placeholder.csv` | **Placeholder** figures for each territory: `pop` (millions), `gdp` (US$ billions, nominal), `life` (years), `area` (thousand km²), `lakes` (count of major freshwater lakes), `growth` (% per year) |
| `data/indicators/africa-placeholder.meta.json` | Units, reference year (2025), sources, disclaimer |
| `data/indicators/world-benchmarks.json` | Fixed world reference values: totals for additive data, averages for intensive data, plus `countries: 196` |

These are illustrative values carried over from the prototype. They are **not** to be cited. The UI labels them "Placeholder data" and every screen shows the disclaimer.

### Known gaps
- **Island states missing:** Cabo Verde (CPV), Comoros (COM), Mauritius (MUS), São Tomé and Príncipe (STP) and Seychelles (SYC) are absent because the prototype used 110m geometry, which omits them. They come back in M3 with real data and 50m geometry.
- **Territory codes:** Somaliland has no ISO code; it uses Natural Earth's `ADM0_A3` code `SOL` and joins to geometry by name.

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

## Disputed territories ❓

The prototype follows Natural Earth's default view and shows **Western Sahara** and **Somaliland** as separate, selectable territories. This matters for real data:
- World Bank/UN figures for **Somalia** generally cover the whole of Somalia including Somaliland, and there is no separate Somaliland series. Showing both with World Bank data would either double-count or leave Somaliland empty.
- **Western Sahara** has no World Bank series.

Decision needed before M3 (options): (a) keep both selectable and show "no data" for them, flagging that Somalia's figures include Somaliland; (b) merge Somaliland's geometry into Somalia for data purposes while keeping the outline; (c) offer Natural Earth's point-of-view variants as a setting. Record the decision in the roadmap's Decisions log and in the dataset `.meta.json`.

## Adding a dataset
1. Add `data/indicators/<id>.csv` with an `iso3` column and any of `pop,gdp,life,area,lakes,growth` (empty = no data).
2. Add `<id>.meta.json` (copy the placeholder one; set `placeholder`, `referenceYear`, `units`, `sources`, `disclaimer`).
3. Register it in `src/data/index.ts`. Parsing is strict: unknown territory codes or non-numeric cells fail loudly.
4. New *categories* (e.g. CO₂ emissions) also need an entry in `src/domain/categories.ts` with the right `kind`, plus tests.

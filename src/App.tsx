import { AFRICA, WORLD } from "./data";
import {
  AGG_LABELS,
  CATEGORIES,
  aggregate,
  defaultProject,
  enabledCategories,
  formatAgg,
  formatComparison,
  gdpPerCapita,
  groupComparisons,
  membersOf,
  formatUsd,
} from "./domain";
import type { Group } from "./domain";

/**
 * Milestone 0 smoke screen: proves the data files, the stats engine and the
 * design tokens are wired together in the browser. Milestone 1 replaces this
 * with the full editor (see docs/ROADMAP.md and docs/reference/prototype/).
 */

const project = defaultProject();
const cats = enabledCategories(project);

function swatch(g: Group): string {
  if (g.pattern === "stripes") return `repeating-linear-gradient(45deg,#fff 0 2px,${g.color} 2px 5px)`;
  if (g.pattern === "dots") return `radial-gradient(${g.color} 1.2px,#fff 1.3px)`;
  return g.color;
}

const Corners = () => (
  <>
    <i className="corner tl" />
    <i className="corner tr" />
    <i className="corner bl" />
    <i className="corner br" />
  </>
);

export function App() {
  return (
    <div className="shell">
      <header className="mk-nav">
        <span className="mk-brand">
          ATLAS<em>/BENCH</em>
        </span>
        <span className="mk-crumb">{AFRICA.meta.scopeLabel} · Countries</span>
        {AFRICA.meta.placeholder && <span className="tag tag-accent">Placeholder data</span>}
      </header>

      <main className="m0">
        <section className="card blueprint">
          <Corners />
          <div className="card-kicker">Milestone 0 · scaffold check</div>
          <h1 className="card-title">The stats engine is live</h1>
          <p className="card-body">
            {AFRICA.territories.length} territories loaded. Every number below is computed in the browser by{" "}
            <code>src/domain</code> from the CSV files in <code>/data</code>. The map editor arrives in Milestone 1.
          </p>
        </section>

        <div className="m0-table-wrap">
          <table className="table m0-table">
            <thead>
              <tr>
                <th>Group</th>
                <th>Territories</th>
                {cats.map((c) => (
                  <th key={c}>
                    {CATEGORIES[c].label}
                    <small>{AGG_LABELS[project.categories[c].agg]}</small>
                  </th>
                ))}
                <th>
                  GDP per capita<small>Σ÷Σ</small>
                </th>
              </tr>
            </thead>
            <tbody>
              {project.groups.map((g) => {
                const codes = membersOf(project, AFRICA, g.id);
                const pc = gdpPerCapita(AFRICA, codes);
                return (
                  <tr key={g.id}>
                    <td>
                      <span className="swb" style={{ background: swatch(g) }} /> {g.name}
                    </td>
                    <td>{codes.length}</td>
                    {cats.map((c) => {
                      const how = project.categories[c].agg;
                      const r = aggregate(AFRICA, codes, c, how);
                      const cmp =
                        r && r.kind === "value" ? groupComparisons(AFRICA, WORLD, c, how, r.value, project.bench) : [];
                      return (
                        <td key={c}>
                          <b>{formatAgg(c, r)}</b>
                          {cmp.map((x) => (
                            <small key={x.ref}>{formatComparison(c, x, AFRICA.meta.scopeLabel)}</small>
                          ))}
                        </td>
                      );
                    })}
                    <td>
                      <b>{pc ? formatUsd(pc.value) : "—"}</b>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>

      <footer className="foot">
        <b>Sources</b>
        <span>{AFRICA.meta.disclaimer}</span>
      </footer>
    </div>
  );
}

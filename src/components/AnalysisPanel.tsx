import { ArrowLeft, ChartColumn, ChevronsRight, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { AFRICA, WORLD } from "../data";
import { enabledCategories, membersOf, unassigned } from "../domain/project";
import type { BenchMode, Iso3 } from "../domain/types";
import {
  back,
  clear,
  inspectTerritory,
  remove,
  rename,
  resolvedView,
  selectGroup,
  setBenchMode,
  showGroup,
} from "../state/editor";
import { useEditor } from "../state/store";
import {
  benchLabel,
  groupGdpPerCapitaCard,
  groupStatCard,
  headlineValue,
  territoryGdpPerCapitaCard,
  territoryStatCard,
  type StatCardVM,
} from "../ui/viewModel";
import { ic, Parts, Swatch } from "./common";

export function AnalysisPanel() {
  const state = useEditor((s) => s);
  const setUi = useEditor((s) => s.setUi);
  if (!state.ui.analysisOpen) return null;
  const view = resolvedView(state);
  const close = (
    <button className="icb sm close" title="Hide analysis" aria-label="Hide analysis" onClick={() => setUi({ analysisOpen: false })}>
      <ChevronsRight {...ic} />
    </button>
  );
  return (
    <section className="analysis" aria-label="Analysis">
      {view.type === "group" ? (
        <GroupView gid={view.gid} close={close} />
      ) : view.type === "territory" ? (
        <TerritoryView code={view.code} close={close} />
      ) : (
        <OverviewView close={close} />
      )}
    </section>
  );
}

function BenchToggle() {
  const bench = useEditor((s) => s.project.bench);
  const apply = useEditor((s) => s.apply);
  const modes: BenchMode[] = ["scope", "world", "both"];
  return (
    <div className="seg3" role="group" aria-label="Benchmark">
      {modes.map((m) => (
        <button key={m} aria-pressed={bench === m} onClick={() => apply(setBenchMode, m)}>
          {benchLabel(m, AFRICA.meta.scopeLabel)}
        </button>
      ))}
    </div>
  );
}

function StatCard({ c }: { c: StatCardVM }) {
  return (
    <div>
      <div className="stat-lb">
        {c.label} {c.rank && <span className="rank">{c.rank}</span>}
      </div>
      <div className="stat-v">{c.value}</div>
      {c.parts.length > 0 && (
        <div className="stat-s">
          <Parts parts={c.parts} />
        </div>
      )}
      {c.coverage && <div className="stat-cov">{c.coverage}</div>}
    </div>
  );
}

function BackButton() {
  const apply = useEditor((s) => s.apply);
  return (
    <button className="icb sm" title="Back" aria-label="Back" onClick={() => apply(back)}>
      <ArrowLeft {...ic} />
    </button>
  );
}

function OverviewView({ close }: { close: React.ReactNode }) {
  const project = useEditor((s) => s.project);
  const apply = useEditor((s) => s.apply);
  const setUi = useEditor((s) => s.setUi);
  const n = project.groups.length;
  return (
    <>
      <div className="an-head">
        <span className="sect plain" style={{ flex: 1 }}>
          Analysis · {n} {n === 1 ? "group" : "groups"}
        </span>
        {close}
      </div>
      <div className="an-body">
        <BenchToggle />
        <div className="grows">
          {project.groups.map((g) => {
            const codes = membersOf(project, AFRICA, g.id);
            return (
              <button key={g.id} className="grow" onClick={() => apply(selectGroup, g.id)}>
                <Swatch group={g} />
                <span className="gn">{g.name}</span>
                <span className="gc">{codes.length} territories</span>
                <span className="gv">{headlineValue(AFRICA, project, codes)}</span>
              </button>
            );
          })}
          {n === 0 && <div className="hint">No groups yet — pick a fill and click territories on the map.</div>}
        </div>
        <div className="hint" style={{ fontSize: 11.5 }}>
          {unassigned(project, AFRICA).length} territories unassigned · click a group for its full breakdown, or use the
          inspect tool <Search size={11} strokeWidth={1.5} aria-label="inspect" /> and click any territory.
        </div>
        <button className="btn-sm center" onClick={() => setUi({ dialog: "compare" })}>
          <ChartColumn {...ic} />
          Compare all groups
        </button>
      </div>
    </>
  );
}

function GroupView({ gid, close }: { gid: string; close: React.ReactNode }) {
  const project = useEditor((s) => s.project);
  const apply = useEditor((s) => s.apply);
  const g = project.groups.find((x) => x.id === gid)!;
  const [name, setName] = useState(g.name);
  useEffect(() => setName(g.name), [g.name]);
  const codes = membersOf(project, AFRICA, gid);
  const cards = enabledCategories(project).map((c) => groupStatCard(AFRICA, WORLD, project, c, codes));
  const pc = groupGdpPerCapitaCard(AFRICA, WORLD, project, codes);
  const commit = () => {
    apply(rename, gid, name);
    if (!name.trim()) setName(g.name);
  };
  return (
    <>
      <div className="an-head">
        <BackButton />
        <Swatch group={g} />
        <input
          className="inp rename"
          value={name}
          aria-label="Group name"
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        {close}
      </div>
      <div className="an-body">
        <BenchToggle />
        <div className="stat-grid">
          {cards.map((c) => (
            <StatCard key={c.cat} c={c} />
          ))}
          {pc && <StatCard c={pc} />}
        </div>
        <div>
          <div className="sect">Members · {codes.length}</div>
          <div className="chips">
            {codes.map((c) => (
              <button key={c} className="chip" onClick={() => apply(inspectTerritory, c, gid)}>
                {AFRICA.byCode.get(c)?.name ?? c}
              </button>
            ))}
            {codes.length === 0 && <span className="hint" style={{ fontSize: 12 }}>None yet — click territories on the map to add them.</span>}
          </div>
          {codes.length > 0 && <div className="hint" style={{ marginTop: 7 }}>Click a member for its breakdown.</div>}
        </div>
        <div className="row-actions">
          <button className="btn-sm" onClick={() => apply(clear, gid)} disabled={codes.length === 0}>
            Clear group
          </button>
          <button className="btn-sm" onClick={() => apply(remove, gid)}>
            Delete group
          </button>
        </div>
      </div>
    </>
  );
}

function TerritoryView({ code, close }: { code: Iso3; close: React.ReactNode }) {
  const project = useEditor((s) => s.project);
  const apply = useEditor((s) => s.apply);
  const gid = project.members[code];
  const g = project.groups.find((x) => x.id === gid);
  const cards = enabledCategories(project).map((c) => territoryStatCard(AFRICA, WORLD, project, code, c));
  const pc = territoryGdpPerCapitaCard(AFRICA, WORLD, project, code);
  const n = AFRICA.territories.length;
  return (
    <>
      <div className="an-head">
        <BackButton />
        <b className="hd tname">{AFRICA.byCode.get(code)?.name ?? code}</b>
        {g ? (
          <button className="chip" onClick={() => apply(showGroup, g.id)}>
            <Swatch group={g} size="xs" />
            {g.name}
          </button>
        ) : (
          <span className="hint">Unassigned</span>
        )}
        {close}
      </div>
      <div className="an-body">
        <BenchToggle />
        <div className="stat-grid">
          {cards.map((c) => (
            <StatCard key={c.cat} c={c} />
          ))}
          {pc && <StatCard c={pc} />}
        </div>
        <div className="hint" style={{ fontSize: 10.5 }}>
          Ranks are within the {n} mapped {AFRICA.meta.scopeLabel} territories.
          {AFRICA.meta.placeholder && " Placeholder data."}
        </div>
      </div>
    </>
  );
}

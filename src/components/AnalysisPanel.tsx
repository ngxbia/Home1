import { ArrowLeft, ChartColumn, ChevronsRight, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { AFRICA, WORLD } from "../data";
import { unitName } from "../domain/dataset";
import { canNest, childrenOf, directMembersOf, enabledCategories, isContainer, KIND_LABELS, membersOf, POLITY_KINDS, treeOrder, unassigned } from "../domain/project";
import type { BenchMode, Iso3, PolityKind } from "../domain/types";
import {
  back,
  changeKind,
  clear,
  nest,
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
          Analysis · {n} {n === 1 ? "polity" : "polities"}
        </span>
        {close}
      </div>
      <div className="an-body">
        <BenchToggle />
        <div className="grows">
          {treeOrder(project).map(({ group: g, depth }) => {
            const codes = membersOf(project, AFRICA, g.id);
            return (
              <button key={g.id} className="grow" style={{ marginLeft: depth * 14, width: `calc(100% - ${depth * 14}px)` }} onClick={() => apply(selectGroup, g.id)}>
                <Swatch group={g} />
                <span className="gn">{g.name}</span>
                {g.kind !== "polity" && <span className="kind-tag">{KIND_LABELS[g.kind]}</span>}
                <span className="gc">{codes.length} territories</span>
                <span className="gv">{headlineValue(AFRICA, project, codes)}</span>
              </button>
            );
          })}
          {n === 0 && <div className="hint">No polities yet — pick a fill and click territories on the map.</div>}
        </div>
        <div className="hint" style={{ fontSize: 11.5 }}>
          {unassigned(project, AFRICA).length} territories unassigned · click a polity for its full breakdown, or use the
          inspect tool <Search size={11} strokeWidth={1.5} aria-label="inspect" /> and click any territory.
        </div>
        <button className="btn-sm center" onClick={() => setUi({ dialog: "compare" })}>
          <ChartColumn {...ic} />
          Compare all polities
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
  const own = directMembersOf(project, AFRICA, gid);
  const kids = childrenOf(project, gid);
  const cards = enabledCategories(project).map((c) => groupStatCard(AFRICA, WORLD, project, c, codes));
  const pc = groupGdpPerCapitaCard(AFRICA, WORLD, project, codes);
  const parents = project.groups.filter((x) => x.id !== gid && isContainer(x) && canNest(project, gid, x.id));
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
          aria-label="Polity name"
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        {close}
      </div>
      <div className="an-body">
        <div className="polity-meta">
          <label className="fld">
            <span className="lbl">Type</span>
            <select className="inp" value={g.kind} onChange={(e) => apply(changeKind, gid, e.target.value as PolityKind)}>
              {POLITY_KINDS.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="fld">
            <span className="lbl">Part of</span>
            <select className="inp" value={g.parentId ?? ""} onChange={(e) => apply(nest, gid, e.target.value || null)}>
              <option value="">— None (independent) —</option>
              {parents.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name} ({KIND_LABELS[x.kind].toLowerCase()})
                </option>
              ))}
            </select>
          </label>
        </div>
        {isContainer(g) && (
          <div className="hint">
            {g.kind === "confederation"
              ? "Members are drawn in shades of this confederation's colour."
              : "Members keep their own colour, tinted toward this union's."}{" "}
            Figures below include every member's territories.
          </div>
        )}
        <BenchToggle />
        <div className="stat-grid">
          {cards.map((c) => (
            <StatCard key={c.cat} c={c} />
          ))}
          {pc && <StatCard c={pc} />}
        </div>
        {isContainer(g) && (
          <div>
            <div className="sect">Member polities · {kids.length}</div>
            <div className="chips">
              {kids.map((k) => (
                <button key={k.id} className="chip" onClick={() => apply(selectGroup, k.id)}>
                  <Swatch group={k} size="xs" />
                  {k.name}
                </button>
              ))}
              {kids.length === 0 && (
                <span className="hint" style={{ fontSize: 12 }}>
                  None yet — drag polities onto this row in the legend, or set their “Part of”.
                </span>
              )}
            </div>
          </div>
        )}
        <div>
          <div className="sect">
            {isContainer(g) ? "Own territories" : "Territories"} · {own.length}
          </div>
          <div className="chips">
            {own.map((c) => (
              <button key={c} className="chip" onClick={() => apply(inspectTerritory, c, gid)}>
                {unitName(AFRICA, c)}
              </button>
            ))}
            {own.length === 0 && (
              <span className="hint" style={{ fontSize: 12 }}>
                {isContainer(g) ? "None held directly." : "None yet — click territories on the map to add them."}
              </span>
            )}
          </div>
          {own.length > 0 && <div className="hint" style={{ marginTop: 7 }}>Click a territory for its breakdown.</div>}
        </div>
        <div className="row-actions">
          <button className="btn-sm" onClick={() => apply(clear, gid)} disabled={own.length === 0}>
            Clear territories
          </button>
          <button className="btn-sm" onClick={() => apply(remove, gid)}>
            Delete {KIND_LABELS[g.kind].toLowerCase()}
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
        <b className="hd tname">{unitName(AFRICA, code)}</b>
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
        {AFRICA.subByCode.has(code) && (
          <div className="hint">
            {Object.keys(AFRICA.values.get(code) ?? {}).length
              ? `Only population is available at ${AFRICA.subByCode.get(code)!.type.toLowerCase() || "this"} level (see Sources for its year). `
              : `No figures at ${AFRICA.subByCode.get(code)!.type.toLowerCase() || "this"} level yet. `}
            A polity that holds every part of {AFRICA.byCode.get(AFRICA.subByCode.get(code)!.iso3)?.name} counts the whole
            country's national figures.
          </div>
        )}
        {!AFRICA.subByCode.has(code) && (
          <div className="hint" style={{ fontSize: 10.5 }}>
            Ranks are among the {n} mapped {AFRICA.meta.scopeLabel} countries and territories with data.
            {AFRICA.meta.placeholder && " Placeholder data."}
          </div>
        )}
      </div>
    </>
  );
}

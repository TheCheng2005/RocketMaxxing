<script lang="ts">
  import RuleCheck from "../design/RuleCheck.svelte";
  import { CloudSun, ShieldCheck, Rocket, Plus, Play, PlayCircle, Trash2, Clapperboard, TriangleAlert, ChevronRight, Eraser, RefreshCw } from "@lucide/svelte";
  import VideoDialog from "../media/VideoDialog.svelte";
  import RocketLoader from "../RocketLoader.svelte";
  import ProgressBar from "../ProgressBar.svelte";
  import type { Progress } from "../api";
  import { untrack } from "svelte";
  import { call, ToolError, type IssueKind } from "../api";
  import { act, app, report, run } from "../state.svelte";
  import { fmt, num, pretty, toShown, unitOf, type Dim } from "../units.svelte";
  import FlightPlot from "./FlightPlot.svelte";
  import SimForm from "./SimForm.svelte";
  import SiteNote, { type SiteDiff, type TeamSite } from "./SiteNote.svelte";
  import Panel from "../Panel.svelte";
  import Splitter from "../Splitter.svelte";
  import { isOpen as panelOpen, sizeOf } from "../panels.svelte";
  import { context, pageMenu, copyText, type MenuItem } from "../menu/menu.svelte";
  import { ask, checkRules, confirmIt, selectConfig, toast } from "../state.svelte";
  import { analysis } from "../analysis/store.svelte";
  import { compass } from "../launch/flightPath";
  import { ui, take } from "../search/ui.svelte";
  import { status as ruleStatus } from "../analysis/text";

  // OpenRocket's "Flight simulations" tab: the simulations with their results, the launch conditions of the
  // selected one, and its flight plotted.

  interface Sim {
    index: number;
    name: string;
    configuration: string;
    configurationName: string;
    status: string;
    options: Record<string, any>;
    siteDiffers: SiteDiff[];
    results: Record<string, any>;
    extensions?: number;
  }

  let sims = $state<Sim[]>([]);
  let configs = $state<{ id: string; name: string }[]>([]);
  let teamSite = $state<TeamSite | null>(null);
  let sel = $state(0);
  let video = $state(false);
  let running = $state(false);

  let shownDesign = "";
  async function load() {
    if (!app.design) return;
    if (shownDesign !== app.design.designId) {
      // Another rocket: the rows opened and selected belonged to the last one.
      if (shownDesign) [opened, sel] = [[], 0];
      shownDesign = app.design.designId;
    }
    const r = await run(() =>
      call<{ simulations: Sim[]; configurations: { id: string; name: string }[]; teamSite: TeamSite }>("app_sims", { designId: app.design!.designId }),
    );
    if (r) {
      sims = r.simulations;
      configs = r.configurations;
      teamSite = r.teamSite;
      if (sel >= sims.length) sel = Math.max(0, sims.length - 1);
    }
  }

  $effect(() => {
    void app.revision;
    untrack(load); // load() touches other state (the busy counter): only a new revision reloads
  });

  let current = $derived(sims[sel]);

  // The window beside the plot shows the launch conditions or the rule check; the tab is remembered.
  const TAB = "rocketmaxxing.flightsTab";
  let tab = $state<"conditions" | "rules">((() => { try { return localStorage.getItem(TAB) === "rules" ? "rules" : "conditions"; } catch { return "conditions"; } })());
  function setTab(t: "conditions" | "rules") {
    tab = t;
    try { localStorage.setItem(TAB, t); } catch { /* not kept */ }
  }
  /** The worst rule result, for the dot on the Rule check tab. */
  let rulesState = $derived.by(() => {
    const c = app.checks && app.checks.designId === app.design?.designId ? app.checks : null;
    if (!c?.checks?.length) return "";
    const all = c.checks.map((x: { status: string }) => ruleStatus(x.status));
    return all.includes("fail") ? "bad" : all.includes("warn") ? "warn" : "good";
  });

  // Run all shows how many simulations have run, and the time left, as it goes.
  let simProg = $state<Progress | null>(null);
  let simStarted = $state(0);
  async function runSims(all: boolean) {
    running = true;
    simProg = null;
    simStarted = performance.now();
    const r = await act("app_sim_run", all ? {} : { simulation: sel }, (p) => (simProg = p));
    running = false;
    for (const x of r?.runs ?? []) {
      if (!x.error) continue;
      const kind = (x.errorKind ?? "system") as IssueKind;
      const text = `${x.name}: ${x.error}`;
      report(new ToolError(text, { kind, severity: "error", text }, "app_sim_run"), "Flights");
    }
    plotKey++;
  }

  /** Gives the selected simulation (or all of them) the team's launch site, then flies them again. */
  async function useTeamSite(all: boolean) {
    const r = await act("app_sim_team_site", all ? {} : { simulation: sel });
    if (r?.changed) await runSims(all);
  }

  /** Deletes one; the rows after it move up, so what is selected, open and on the plot moves with them. */
  async function deleteSim(i: number) {
    if (!(await act("app_sim_delete", { simulation: i }))) return;
    const moved = (list: number[]) => list.filter((n) => n !== i).map((n) => (n > i ? n - 1 : n));
    opened = moved(opened);
    compare = moved(compare);
    if (sel > i) sel--;
  }

  async function newSim() {
    const r = await act("app_sim_new", {});
    if (r) sel = r.index;
  }

  const STATUS: Record<string, [string, string]> = {
    UPTODATE: ["good", "Up to date"],
    LOADED: ["good", "Results from the file"],
    OUTDATED: ["warn", "Out of date"],
    NOT_SIMULATED: ["none", "Not run yet"],
    CANT_RUN: ["bad", "Cannot run"],
    EXTERNAL: ["none", "External"],
  };

  let plotKey = $state(0);

  /** Simulations drawn on the plot with the selected one (the Plot column's ticks). */
  let compare = $state<number[]>([]);
  /** Rows opened to show their launch conditions and every result, any number at once. */
  let opened = $state<number[]>([]);
  const flip = (list: number[], i: number) => (list.includes(i) ? list.filter((n) => n !== i) : [...list, i]);
  const hasFlight = (s: Sim) => (s.status === "UPTODATE" || s.status === "LOADED" || s.status === "OUTDATED") && !!s.results?.apogee;
  let allOpen = $derived(sims.length > 0 && sims.every((s) => opened.includes(s.index)));
  /** Where it lands from the pad: "445 m E". */
  const landText = (r: Record<string, any>, of = "") => {
    if (r?.landingDistance === undefined) return "";
    if (r.landingDistance < 1) return "at the pad";
    const b = (r.landingBearing * Math.PI) / 180;
    return `${fmt(r.landingDistance, "DISTANCE", 3)} ${compass(Math.sin(b), Math.cos(b))}${of}`;
  };
  const windText = (o: Record<string, any>) =>
    `${fmt(o.windSpeed, "VELOCITY")} from ${fmt(o.windDirection, "ANGLE")}${o.windProfile ? " (profile by altitude)" : ""}, turbulence ${num((o.windTurbulence ?? 0) * 100, 3)} %`;

  // ------------------------------------------------------------------ right-click menus
  const toAnalysis = (tool: string) => () => {
    analysis.selected = tool;
    app.page = "analysis";
  };
  async function renameSim(s: Sim) {
    const name = await ask("Rename simulation", "Name", s.name);
    if (name?.trim()) await act("app_sim_edit", { simulation: s.index, key: "name", value: name.trim() });
  }
  function simItems(i: number): MenuItem[] {
    const s = sims[i];
    if (!s) return [];
    sel = i;
    return [
      { header: s.name },
      { label: "Run", off: running && "Running", run: () => runSims(false) },
      { label: opened.includes(s.index) ? "Hide details" : "Show details", run: () => (opened = flip(opened, s.index)) },
      { label: allOpen ? "Hide all details" : "Show details of all", run: () => (opened = allOpen ? [] : sims.map((x) => x.index)) },
      { label: "Video…", off: running && "Running", run: () => (video = true) },
      { label: "Rename…", run: () => renameSim(s) },
      { label: "Make its configuration active", run: () => selectConfig(s.configuration) },
      "-",
      { label: "Export flight data (CSV)", run: toAnalysis("export_flight_data") },
      { label: "Compare with an altimeter log", run: () => (app.page = "flightdata") },
      { label: "Monte Carlo dispersion", run: toAnalysis("monte_carlo") },
      "-",
      { label: "Delete", danger: true, run: () => deleteSim(s.index) },
    ];
  }
  $effect(() => {
    void ui.request;
    if (current && take("video")) video = true;
  });

  /** Start fresh: no simulations (configurations and motors stay). */
  async function clearSims() {
    const n = sims.length;
    if (!n) return;
    const sure = await confirmIt(
      "Delete all simulations",
      `All ${n} simulation${n === 1 ? "" : "s"} of this design, with their launch conditions and results, are deleted. Configurations and motors stay. This cannot be undone (until you save, opening the file again brings them back).`,
      `Delete ${n} simulation${n === 1 ? "" : "s"}`,
    );
    if (sure && (await act("app_clear", { what: "simulations" }))) {
      opened = [];
      compare = [];
    }
  }

  pageMenu(() => [
    { label: "New simulation", run: newSim },
    { label: "Delete all simulations…", danger: true, off: (!sims.length || running) && "No simulations", run: clearSims },
    { label: "Run the selected one", off: (!current || running) && "Nothing to run", run: () => runSims(false) },
    { label: "Run all", off: (!sims.length || running) && "Nothing to run", run: () => runSims(true) },
    { label: "Video of the selected flight…", off: !current && "No simulation", run: () => (video = true) },
  ]);
</script>

<div class="page">
  <div class="toolbar">
    <button class="btn" onclick={newSim}><Plus size={15} /> New</button>
    <button class="btn primary" disabled={!current || running} onclick={() => runSims(false)}><Play size={15} /> Run</button>
    <button class="btn" disabled={!sims.length || running} onclick={() => runSims(true)}><PlayCircle size={15} /> Run all</button>
    <button class="btn" disabled={!current} onclick={() => current && deleteSim(current.index)}><Trash2 size={15} /> Delete</button>
    <button class="btn" disabled={!sims.length || running} onclick={clearSims} title="Delete every simulation"><Eraser size={15} /> Delete all…</button>
    <button class="btn" disabled={!current || running} onclick={() => (video = true)} title="Video of the selected flight"><Clapperboard size={15} /> Video</button>
    {#if running}
      <RocketLoader size="small" />
      <div class="simbar"><ProgressBar value={simProg?.total ? simProg.progress / simProg.total : null}
        text={simProg?.message ?? "Running the simulations"} started={simStarted} /></div>
    {/if}
  </div>

  <Panel id="flights.list" icon={Rocket} title="Simulations" height={sizeOf("flights.list.h")}>
    <div class="list" class:sized={sizeOf("flights.list.h") !== undefined}>
      <table class="grid">
        <thead>
          <tr>
            <th class="exp">
              <button class="chev" class:open={allOpen} disabled={!sims.length} onclick={() => (opened = allOpen ? [] : sims.map((x) => x.index))}
                title={allOpen ? "Hide all details" : "Show all details"} aria-label="Show or hide all details"><ChevronRight size={14} /></button>
            </th>
            <th class="pl" title="Add to the plot">Plot</th>
            <th></th><th>Name</th><th>Configuration</th><th>Apogee</th><th>Max speed</th><th>Max accel.</th><th>Time to apogee</th>
            <th>Flight time</th><th>Ground hit</th><th title="Landing distance and direction from the pad">Lands from pad</th><th>Rail exit</th><th>Optimum delay</th>
          </tr>
        </thead>
        <tbody>
          {#each sims as s, i (s.index)}
            {@const st = STATUS[s.status] ?? ["none", s.status]}
            {@const isOpen = opened.includes(s.index)}
            <tr class:sel={i === sel} class:open={isOpen} onclick={() => (sel = i)} use:context={() => simItems(i)}>
              <td class="exp">
                <button class="chev" class:open={isOpen} aria-expanded={isOpen} aria-label="Details of {s.name}" title={isOpen ? "Hide details" : "Show details"}
                  onclick={(e) => { e.stopPropagation(); opened = flip(opened, s.index); }}><ChevronRight size={14} /></button>
              </td>
              <td class="pl">
                <input type="checkbox" aria-label="Plot {s.name}" checked={i === sel || compare.includes(s.index)} disabled={i === sel || !hasFlight(s)}
                  title={i === sel ? "Always on the plot" : hasFlight(s) ? "Add to the plot" : "Run it first"}
                  onclick={(e) => e.stopPropagation()} onchange={() => (compare = flip(compare, s.index))} />
              </td>
              <td><span class="dot {st[0]}" title={st[1]}></span></td>
              <td class="nm">
                {s.name}
                {#if s.results.problems?.length}
                  <span class="probs" title={s.results.problems.join("\n")}><TriangleAlert size={13} /></span>
                {/if}
              </td>
              <td>{s.configurationName}</td>
              <td class="num">{fmt(s.results.apogee, "DISTANCE")}</td>
              <td class="num">{fmt(s.results.maxVelocity, "VELOCITY")}{#if s.results.maxMach}<span class="muted mach">Mach {s.results.maxMach.toFixed(2)}</span>{/if}</td>
              <td class="num">{fmt(s.results.maxAcceleration, "ACCELERATION")}</td>
              <td class="num">{fmt(s.results.timeToApogee, "TIME", 3)}</td>
              <td class="num">{fmt(s.results.flightTime, "TIME", 3)}</td>
              <td class="num">{fmt(s.results.groundHitVelocity, "VELOCITY", 3)}</td>
              <td class="num">{landText(s.results)}</td>
              <td class="num">{fmt(s.results.railExitVelocity, "VELOCITY", 3)}</td>
              <td class="num">{fmt(s.results.optimumDelay, "TIME", 2)}</td>
            </tr>
            {#if isOpen}
              <tr class="detail" class:sel={i === sel} onclick={() => (sel = i)}>
                <td colspan="14">
                  <div class="dgrid">
                    <div><span class="dk">Status</span>{st[1]}</div>
                    <div><span class="dk">Wind</span>{windText(s.options)}</div>
                    <div><span class="dk">Rail</span>{fmt(s.options.rodLength, "LENGTH")}, {fmt(s.options.rodAngle, "ANGLE")} from vertical{s.options.launchIntoWind ? ", into the wind" : `, towards ${fmt(s.options.rodDirection, "ANGLE")}`}</div>
                    <div><span class="dk">Site</span>{fmt(s.options.launchAltitude, "DISTANCE")} above sea level, {num(s.options.latitude, 6)}°, {num(s.options.longitude, 6)}°</div>
                    <div><span class="dk">Air</span>{s.options.isaAtmosphere ? "Standard atmosphere" : `${fmt(s.options.temperature, "TEMPERATURE")}, ${fmt(s.options.pressure, "PRESSURE")}`}</div>
                    {#if hasFlight(s)}
                      <div><span class="dk">Flight</span>apogee {fmt(s.results.apogee, "DISTANCE")} at {fmt(s.results.timeToApogee, "TIME", 3)}, top speed {fmt(s.results.maxVelocity, "VELOCITY")}{s.results.maxMach ? ` (Mach ${s.results.maxMach.toFixed(2)})` : ""}, {fmt(s.results.maxAcceleration, "ACCELERATION")} peak</div>
                      <div><span class="dk">Rail exit</span>{fmt(s.results.railExitVelocity, "VELOCITY", 3)}</div>
                      <div><span class="dk">Landing</span>{fmt(s.results.groundHitVelocity, "VELOCITY", 3)} after {fmt(s.results.flightTime, "TIME", 3)}{s.results.landingDistance !== undefined ? `, ${landText(s.results, " of the pad")}` : ""}</div>
                    {:else}
                      <div><span class="dk">Flight</span>Not run yet</div>
                    {/if}
                  </div>
                  {#if s.results.problems?.length}
                    <ul class="dprobs">{#each s.results.problems as p}<li>{p}</li>{/each}</ul>
                  {/if}
                </td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
      {#if !sims.length}<p class="muted empty">No simulations.</p>{/if}
    </div>
  </Panel>
  {#if panelOpen("flights.list")}
    <Splitter id="flights.list.h" axis="y" min={96} max={() => window.innerHeight * 0.85} label="the simulations"
      measure={() => document.querySelector('[data-panel="flights.list"]')?.getBoundingClientRect().height ?? 200} />
  {/if}

  {#if current}
    <div class="bottom">
      <div class="formcol">
        <!-- One window, two tabs: the launch conditions of this flight, and the competition rules (the check flies the active configuration). -->
        <Panel id="flights.conditions" icon={tab === "rules" ? ShieldCheck : CloudSun} title={current.name} fill>
          <div class="tabs" role="tablist" aria-label="Conditions or rule check">
            <button role="tab" class:on={tab === "conditions"} aria-selected={tab === "conditions"} onclick={() => setTab("conditions")}>Conditions</button>
            <button role="tab" class:on={tab === "rules"} aria-selected={tab === "rules"} onclick={() => setTab("rules")}>
              Rule check
              {#if app.checking}<RocketLoader size="tiny" />{:else if rulesState}<span class="tdot {rulesState}" title={rulesState === "bad" ? "Fails" : rulesState === "warn" ? "Warnings" : "All pass"}></span>{/if}
            </button>
            {#if tab === "rules"}
              <button class="again" title="Check again" aria-label="Check the rules again" onclick={() => checkRules()}><RefreshCw size={14} /></button>
            {/if}
          </div>
          <div class="tabbody">
            {#if tab === "conditions"}
              {#if teamSite}
                <SiteNote site={teamSite} diffs={current.siteDiffers ?? []} others={sims.filter((s) => s.index !== current.index && s.siteDiffers?.length).length}
                  apply={useTeamSite} />
              {/if}
              <SimForm sim={current} {configs} />
            {:else if current.configuration === app.design?.selected}
              <RuleCheck />
            {:else}
              <p class="muted other">
                Rules are checked on the active configuration.
                <button class="btn" onclick={() => selectConfig(current.configuration)}>Make {current.configurationName} active</button>
              </p>
            {/if}
          </div>
        </Panel>
      </div>
      <FlightPlot {sims} {current} {plotKey} bind:compare />
    </div>
  {/if}
</div>

{#if video && current}<VideoDialog simulation={current.index} name={current.name} close={() => (video = false)} />{/if}

<style>
  .simbar {
    flex: 1;
    min-width: 220px;
    max-width: 420px;
  }
  .probs {
    color: var(--warn);
    vertical-align: -2px;
    margin-left: 3px;
  }
  .page {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    padding: var(--gap);
  }
  .toolbar {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .list {
    max-height: 70vh;
    height: auto;
    overflow: auto;
  }
  .list {
    min-height: 64px;
  }
  /* Dragged to a height (the handle under it): the table fills it and scrolls. */
  .list.sized {
    max-height: none;
    flex: 1;
    min-height: 0;
  }
  .list tr {
    cursor: default;
  }
  /* A name stays on one line: the table scrolls sideways in a narrow window rather than growing tall. */
  .nm {
    white-space: nowrap;
  }
  .exp {
    width: 22px;
    padding-right: 0;
  }
  .pl {
    width: 34px;
    text-align: center;
  }
  .chev {
    display: inline-flex;
    padding: 2px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--ink-3);
    cursor: pointer;
    transition: transform 0.12s;
  }
  .chev:hover:not(:disabled) {
    color: var(--ink);
    background: color-mix(in srgb, var(--ink-3) 15%, transparent);
  }
  .chev.open {
    transform: rotate(90deg);
  }
  tr.open > td {
    border-bottom-color: transparent;
  }
  .detail td {
    padding: 2px 14px 10px 58px;
    white-space: normal;
  }
  .dgrid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
    gap: 3px 24px;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .dk {
    display: inline-block;
    min-width: 62px;
    color: var(--ink-3);
  }
  .dprobs {
    margin: 6px 0 0;
    padding-left: 18px;
    font-size: calc(12.5px * var(--text));
    color: var(--warn);
  }
  .mach {
    margin-left: 6px;
  }
  .dot {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--line-strong);
  }
  .dot.good {
    background: var(--good);
  }
  .dot.warn {
    background: var(--warn);
  }
  .dot.bad {
    background: var(--bad);
  }
  .empty {
    padding: 8px 10px;
    margin: 0;
  }
  /* Nothing on the page shrinks: the simulations keep their height whatever opens below them. The windows under them
     fill the rest of the window (the page scrolls only when that is less than they need). */
  .page > :global(*) {
    flex: none;
  }
  .page > .bottom {
    flex: 1 0 auto;
    min-height: 460px;
    height: 0;
  }
  .bottom {
    display: flex;
    gap: var(--gap);
    align-items: stretch;
  }
  .formcol {
    width: 360px;
    flex: none;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .tabs {
    flex: none;
    display: flex;
    gap: 2px;
    padding: 6px 10px 0;
    border-bottom: 1px solid var(--line);
    position: sticky;
    top: 0;
    z-index: 2;
    background: var(--surface);
  }
  .tabs button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    background: transparent;
    padding: 6px 10px 7px;
    color: var(--ink-2);
    font-size: calc(12.5px * var(--text));
    font-weight: 600;
    cursor: pointer;
  }
  .tabs button:hover {
    color: var(--ink);
  }
  .tabs button.on {
    color: var(--ink);
    border-bottom-color: var(--select);
  }
  .tabs .again {
    margin-left: auto;
    align-self: center;
    padding: 4px;
    border-radius: 6px;
    color: var(--ink-3);
  }
  .tabs .again:hover {
    background: var(--surface-3);
  }
  .tdot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
  }
  .tdot.good {
    background: var(--good);
  }
  .tdot.warn {
    background: var(--warn);
  }
  .tdot.bad {
    background: var(--bad);
  }
  .tabbody {
    flex: 1 0 auto;
    display: flex;
    flex-direction: column;
  }
  .other {
    margin: 0;
    padding: 10px 12px;
    font-size: calc(12.5px * var(--text));
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }
  .bottom > :global(:last-child) {
    flex: 1;
    min-width: 0;
  }
</style>

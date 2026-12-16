<script lang="ts">
  import Splitter from "../Splitter.svelte";
  import { sizeOf } from "../panels.svelte";
  let pageEl: HTMLDivElement;
  let leftEl: HTMLDivElement;
  import { MapPinned, Play, Save, Trash2, FolderOpen, Wind, Clock } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { call, callWithProgress, ToolError, type Progress } from "../api";
  import { app, ask, confirmIt, report, run, toast } from "../state.svelte";
  import Panel from "../Panel.svelte";
  import RocketLoader from "../RocketLoader.svelte";
  import ProgressBar from "../ProgressBar.svelte";
  import QuantityInput from "../design/QuantityInput.svelte";
  import LaunchMap from "./LaunchMap.svelte";
  import FlightScrub from "./FlightScrub.svelte";
  import { loadPath, sample, type FlightPath } from "./flightPath";
  import { launch, type Plan } from "./store.svelte";
  import { pageMenu } from "../menu/menu.svelte";

  // Launch day planning: the design flown hundreds of times in the ensemble weather forecast for the site and hour,
  // and where it lands, on a satellite map.
  interface Sim {
    index: number;
    name: string;
    status?: string;
    options?: Record<string, any>;
  }
  interface Saved {
    name: string;
    savedAt?: string;
    design?: string;
    time?: string;
    verdict?: string;
  }

  let sims = $state<Sim[]>([]);
  let saved = $state<Saved[]>([]);
  let running = $state(false);
  let progress = $state<Progress | null>(null);
  let planStarted = $state(0);
  let error = $state("");

  // The days the forecast reaches (ECMWF 15, GEFS 10), from today on this computer's calendar.
  let days = $derived.by(() => {
    const out: { value: string; label: string }[] = [];
    const n = launch.model === "gfs" ? 10 : 15;
    const now = new Date();
    for (let i = 0; i < n; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const label = (i === 0 ? "Today, " : i === 1 ? "Tomorrow, " : "") + d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
      out.push({ value, label });
    }
    // A saved forecast for a day before today still plans that day.
    const kept = chosen?.date;
    if (kept && !out.some((d) => d.value === kept)) {
      const d = new Date(`${kept}T12:00:00`);
      out.unshift({ value: kept, label: d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" }) + " (saved forecast)" });
    }
    return out;
  });

  $effect(() => {
    if (!launch.day || !days.some((d) => d.value === launch.day)) launch.day = days[1]?.value ?? days[0].value;
  });

  async function load() {
    if (!app.design) return;
    const r = await call<{ simulations: Sim[] }>("app_sims", { designId: app.design.designId }).catch(() => null);
    sims = r?.simulations ?? [];
    if (!sims.some((s) => String(s.index) === launch.simulation)) launch.simulation = sims[0] ? String(sims[0].index) : "";
    await loadTeamSite();
    if (!launch.latitude && teamLat) launch.latitude = teamLat;
    if (!launch.longitude && teamLon) launch.longitude = teamLon;
    refreshSaved();
    refreshForecasts();
  }

  // The team's launch site (Standards): where the form starts, and where coordinates typed here can be kept for every
  // page (new simulations, the rule check, the forecast).
  let teamLat = $state(""), teamLon = $state(""), teamName = $state("");
  const given = (v: unknown) => (v === undefined || v === null || v === "" ? "" : String(v));
  async function loadTeamSite() {
    const s = await call<{ merged: { launchSite?: { name?: unknown; latitude?: unknown; longitude?: unknown } } }>("app_standards").catch(() => null);
    teamLat = given(s?.merged?.launchSite?.latitude);
    teamLon = given(s?.merged?.launchSite?.longitude);
    teamName = given(s?.merged?.launchSite?.name) || "the team's site";
  }
  const coord = (v: string) => Number(v.trim().replace(",", "."));
  let typedSite = $derived(
    launch.latitude.trim() !== "" && launch.longitude.trim() !== "" && Number.isFinite(coord(launch.latitude)) && Number.isFinite(coord(launch.longitude)),
  );
  let otherThanTeam = $derived(
    typedSite && (!teamLat || !teamLon || Math.abs(coord(launch.latitude) - Number(teamLat)) > 0.0005 || Math.abs(coord(launch.longitude) - Number(teamLon)) > 0.0005),
  );
  async function keepAsTeamSite() {
    const lat = coord(launch.latitude), lon = coord(launch.longitude);
    const ok = await run(() => call("app_set_standards", { patch: { launchSite: { latitude: lat, longitude: lon } } }));
    if (ok === undefined) return;
    await loadTeamSite();
    toast(`Saved as ${teamName}'s location: new simulations and the rule check use it`);
  }

  // Forecasts kept on this computer (each one downloaded for a plan), to plan again without internet.
  interface Fc {
    path: string;
    model: string;
    modelLabel: string;
    latitude: number;
    longitude: number;
    date: string;
    downloaded: string;
  }
  let forecasts = $state<Fc[]>([]);
  let chosen = $derived(forecasts.find((f) => f.path === launch.source));
  async function refreshForecasts() {
    const r = await call<{ forecasts: Fc[] }>("app_forecasts", {}).catch(() => null);
    forecasts = r?.forecasts ?? [];
  }
  function fcLabel(f: Fc): string {
    const when = new Date(f.downloaded).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    return `${f.model === "gfs" ? "NOAA GEFS" : "ECMWF"} · ${f.latitude.toFixed(3)}, ${f.longitude.toFixed(3)} · ${f.date || "next days"} · downloaded ${when}`;
  }
  async function pickSource(v: string) {
    if (v === "__file") {
      const r = await call<{ path: string | null }>("app_choose_file", { mode: "open", types: "json" }).catch(() => null);
      launch.source = r?.path ?? launch.source;
      return;
    }
    launch.source = v;
    const f = forecasts.find((x) => x.path === v);
    if (f) {
      // A saved forecast sets its own model and day; its site goes in the boxes if they are empty.
      launch.model = f.model;
      if (f.date) launch.day = f.date;
      if (!launch.latitude || !launch.longitude) {
        launch.latitude = String(f.latitude);
        launch.longitude = String(f.longitude);
      }
    }
  }

  async function refreshSaved() {
    const r = await call<{ plans: Saved[] }>("app_plans", {}).catch(() => null);
    saved = r?.plans ?? [];
  }

  $effect(() => {
    void app.design?.designId;
    untrack(load);
  });

  let site = $derived.by((): [number, number] | null => {
    const lat = Number(launch.latitude), lon = Number(launch.longitude);
    return launch.latitude !== "" && launch.longitude !== "" && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
  });
  let radius = $derived(Number(launch.radius));

  // The selected simulation's own flight, drawn on the map until a plan is made: from the pad in the boxes (else
  // from where the simulation itself was launched), in the simulation's own wind.
  let path = $state<FlightPath | null>(null);
  let time = $state(0);
  let pathTurn = 0;
  $effect(() => {
    const id = app.design?.designId, simIndex = launch.simulation;
    void app.revision;
    const mine = ++pathTurn;
    if (!id || simIndex === "") {
      path = null;
      return;
    }
    loadPath(id, Number(simIndex)).then((p) => {
      if (mine !== pathTurn) return;
      path = p;
      // The slider starts where the last parachute opens: the part of the flight the wind moves most.
      time = p ? p.t[p.deploys.length ? p.deploys[p.deploys.length - 1] : p.apogee] : 0;
    });
  });
  let simNow = $derived(sims.find((x) => String(x.index) === launch.simulation));
  let flight = $derived(path ? { path, pad: site ?? path.own ?? null } : null);
  let shownFlight = $derived(flight?.pad ? (flight as { path: FlightPath; pad: [number, number] }) : null);
  let wind = $derived(
    simNow?.options && Number.isFinite(simNow.options.windSpeed)
      ? { speed: simNow.options.windSpeed, from: simNow.options.windDirection ?? 0, turbulence: simNow.options.windTurbulence ?? 0 }
      : null,
  );
  let nowAt = $derived(path ? sample(path, time) : null);

  // A radius typed with its unit ("2 km", "1.5 mi") is turned into metres here, so the map can draw it.
  const LENGTHS: Record<string, number> = { m: 1, km: 1000, ft: 0.3048, mi: 1609.344, yd: 0.9144, nmi: 1852, in: 0.0254 };
  function setRadius(v: number | string) {
    if (typeof v === "number") return void (launch.radius = Number.isFinite(v) && v > 0 ? String(v) : "");
    const m = v.trim().replace(",", ".").match(/^([-+]?\d*\.?\d+)\s*([a-zA-Z]+)$/);
    const f = m ? LENGTHS[m[2].toLowerCase()] : undefined;
    if (m && f) launch.radius = String(Number(m[1]) * f);
    else toast(`Type the radius as a number, or with a unit: 2 km, 6000 ft, 1.5 mi (not "${v}")`, "error");
  }

  // "Fetching the forecast…" until the first flight lands, then how many are flown (the first is the forecast as is)
  // out of where the plan expects to stop: the total moves on a round at a time while the landing area settles.
  function progressText(p: Progress | null): string {
    if (!p || !p.progress) return p?.message ? p.message + "…" : "Fetching the forecast…";
    if (p.message && !/flights simulated/.test(p.message)) return p.message + "…";
    const flown = Math.max(0, p.progress - 1), expect = p.total ? Math.max(0, p.total - 1) : Number(launch.runs);
    return `Flown ${flown} of about ${expect} flights (at most ${launch.runs})`;
  }

  async function plan() {
    if (!app.design || running) return;
    if (!site) {
      error = "Give the launch site's latitude and longitude (decimal degrees), or set the launch site on the Standards page.";
      return;
    }
    error = "";
    running = true;
    progress = null;
    planStarted = performance.now();
    try {
      const args: Record<string, unknown> = {
        designId: app.design.designId,
        latitude: site[0],
        longitude: site[1],
        time: `${launch.day}T${launch.hour.padStart(2, "0")}:00`,
        model: launch.model,
        runs: Number(launch.runs),
        mapData: true,
      };
      if (launch.simulation !== "") args.simulation = launch.simulation;
      if (launch.source) args.ensembleJson = launch.source;
      if (launch.radius !== "") args.radius = launch.radius;
      launch.plan = await callWithProgress<Plan>("launch_planner", args, (p) => (progress = p));
      refreshForecasts(); // the one just downloaded is kept
      launch.from = "";
    } catch (e) {
      error = e instanceof ToolError ? e.message : String(e);
      report(e);
    } finally {
      running = false;
    }
  }

  async function savePlan() {
    if (!launch.plan) return;
    const suggested = `${(launch.plan.design ?? app.design?.name ?? "plan").replace(/[^A-Za-z0-9 -]/g, "").trim().slice(0, 40)} ${launch.plan.forecast.time.replace("T", " ").replace(":", "h")}`;
    const name = await ask("Save this launch plan", "Name (kept in the designs folder's plans/)", suggested);
    if (!name) return;
    const r = await run(() => call<{ saved: string }>("app_plans", { action: "save", name, plan: launch.plan }));
    if (r) {
      toast(`Saved ${r.saved}`);
      launch.from = r.saved;
      refreshSaved();
    }
  }

  async function openPlan(p: Saved) {
    const r = await run(() => call<{ saved: { plan: Plan } }>("app_plans", { action: "load", name: p.name }));
    if (r?.saved?.plan) {
      launch.plan = r.saved.plan;
      launch.from = p.name;
      launch.latitude = String(r.saved.plan.site.latitude);
      launch.longitude = String(r.saved.plan.site.longitude);
    }
  }

  async function deletePlan(p: Saved) {
    if (!(await confirmIt("Delete this plan", `${p.name} is deleted from the plans folder.`, "Delete"))) return;
    await run(() => call("app_plans", { action: "delete", name: p.name }));
    if (launch.from === p.name) launch.from = "";
    refreshSaved();
  }

  pageMenu(() => [
    { label: "Plan the launch", off: (!app.design || running) && "Running", run: plan },
    { label: "Save this plan…", off: !launch.plan && "Nothing planned yet", run: savePlan },
  ]);

  const SUMMARY: [string, string][] = [
    ["apogee", "Apogee"],
    ["landingAsIs", "Landing (forecast as is)"],
    ["farthestLanding", "Farthest landing"],
    ["flightTime", "Flight time"],
    ["topSpeed", "Top speed"],
    ["landingSpeed", "Landing speed"],
  ];
</script>

<div class="page" bind:this={pageEl} style:--left={sizeOf("launch.left.w") ? `min(${sizeOf("launch.left.w")}px, calc(100% - 400px))` : null}>
  <div class="col side" bind:this={leftEl}>
    <Panel id="launch.plan" icon={MapPinned} title="Launch planner">
      <div class="body">
        <p class="muted small">Your design flown hundreds of times in the ensemble weather forecast for the site and hour: where it lands, with the areas holding 50, 95 and 99% of the flights.</p>
        <div class="form">
          <label class="wide">Simulation
            <select class="select" bind:value={launch.simulation} disabled={!sims.length}>
              {#each sims as s (s.index)}<option value={String(s.index)}>{s.name}</option>{/each}
            </select>
          </label>
          <label>Latitude<input class="input" bind:value={launch.latitude} placeholder="48.4758" inputmode="decimal" /></label>
          <label>Longitude<input class="input" bind:value={launch.longitude} placeholder="-81.3305" inputmode="decimal" /></label>
          {#if otherThanTeam}
            <p class="wide sitenote">
              {teamLat && teamLon ? `Not ${teamName} (${teamLat}, ${teamLon}).` : "The team's site has no location yet."}
              <button class="linkbtn" onclick={keepAsTeamSite}>Make this the team's site</button>
              {#if teamLat && teamLon}· <button class="linkbtn" onclick={() => ((launch.latitude = teamLat), (launch.longitude = teamLon))}>Back to the team's</button>{/if}
            </p>
          {/if}
          <label>Day
            <select class="select" bind:value={launch.day}>
              {#each days as d (d.value)}<option value={d.value}>{d.label}</option>{/each}
            </select>
          </label>
          <label>Hour (site time)
            <select class="select" bind:value={launch.hour}>
              {#each Array.from({ length: 24 }, (_, h) => String(h)) as h (h)}<option value={h}>{h.padStart(2, "0")}:00</option>{/each}
            </select>
          </label>
          <label class="wide" title="A forecast downloaded once is kept on this computer: choose it to plan without internet, or when Open-Meteo's daily limit is used up">Forecast source
            <select class="select" value={launch.source} onchange={(e) => pickSource((e.target as HTMLSelectElement).value)}>
              <option value="">Download now (needs internet)</option>
              {#if forecasts.length}
                <optgroup label="Saved on this computer">
                  {#each forecasts as f (f.path)}<option value={f.path}>{fcLabel(f)}</option>{/each}
                </optgroup>
              {/if}
              {#if launch.source && !forecasts.some((f) => f.path === launch.source)}<option value={launch.source}>File: {launch.source.split(/[\\/]/).pop()}</option>{/if}
              <option value="__file">Open a forecast file (Open-Meteo JSON)…</option>
            </select>
          </label>
          <label class="wide">Forecast
            <select class="select" bind:value={launch.model} disabled={!!chosen}>
              <option value="ecmwf">ECMWF ensemble: 51 forecasts, winds at every height, 15 days</option>
              <option value="gfs">NOAA GEFS ensemble: 31 forecasts, 10 days</option>
            </select>
          </label>
          <label title="The plan stops sooner, from 150 flights on, once the landing area has settled">Flights, at most
            <select class="select" bind:value={launch.runs}>
              {#each ["100", "250", "500", "1000"] as n (n)}<option value={n}>{n}</option>{/each}
            </select>
          </label>
          <label for="launch-radius">Recovery area radius
            <QuantityInput id="launch-radius" value={launch.radius === "" || !Number.isFinite(radius) ? null : radius} dim="DISTANCE"
              commit={setRadius} />
          </label>
        </div>
        {#if !running}
          <p class="slow" role="note" title="The plan flies your rocket a few hundred times: longer for a higher flight, a design with many parts, stages or boosters that are each followed down, a slower computer, and the first time the day's forecast is downloaded. The count shows as it goes.">
            <Clock size={13} /><span>Takes seconds to a few minutes; fewer flights is quicker.</span></p>
        {/if}
        <div class="row">
          <button class="btn primary" disabled={!app.design || running} onclick={plan}><Play size={15} /> Plan the launch</button>
          <button class="btn" disabled={!launch.plan || running} onclick={savePlan}><Save size={15} /> Save plan</button>
          {#if running}<RocketLoader size="small" />{/if}
        </div>
        {#if running}
          <ProgressBar value={progress?.total ? Math.max(0, progress.progress - 1) / Math.max(1, progress.total - 1) : null}
            text={progressText(progress)} started={planStarted} />
        {/if}
        {#if error}<p class="error">{error}</p>{/if}

        {#if launch.plan}
          {@const p = launch.plan}
          <div class="verdict">{p.verdict}{#if launch.from}<span class="muted small"> (saved plan {launch.from})</span>{/if}</div>
          <div class="cards">
            {#each SUMMARY as [k, label] (k)}
              {#if p.summary[k]}<div class="card"><span>{label}</span><b>{p.summary[k]}</b></div>{/if}
            {/each}
          </div>
          {#if p.summary.apogeeRange}<p class="muted small">Apogee {p.summary.apogeeRange}.</p>{/if}
          {#each p.landing as a (a.branch)}
            <div class="stage">
              <b>{a.branch}</b>: lands around {a.centre}.
              {#each a.areas as r (r.percent)}<span class="ring">{r.percent}%: {r.size}</span>{/each}
              {#if a.beyondRadius}<div class="warn">{a.beyondRadius}</div>{/if}
            </div>
          {/each}
          {#if p.forecastSource && !p.forecastSource.startsWith("Downloaded")}<p class="{p.forecastSource.startsWith('Open-Meteo') ? 'warn' : 'muted small'}">{p.forecastSource}</p>{/if}
          {#if p.mostRuns}<p class="muted small">{p.runs} flights: the landing area had settled, so the rest of the {p.mostRuns} were not needed.</p>{/if}
          {#if p.failedRuns > 0}<p class="warn">{p.failedRuns} of {p.runs} flights did not complete.</p>{/if}
        {/if}
      </div>
    </Panel>

    {#if launch.plan}
      <Panel id="launch.winds" icon={Wind} title="Forecast winds">
        <div class="body">
          <p class="muted small">{launch.plan.forecast.model}, {launch.plan.forecast.time.replace("T", " at ")} ({launch.plan.forecast.timezone}). {launch.plan.forecast.note} Heights above the ground; wind from.</p>
          <table>
            <thead><tr><th>Height</th><th>Speed</th><th>Ensemble range</th><th>From</th></tr></thead>
            <tbody>
              {#each launch.plan.winds as w (w.height)}<tr><td>{w.height}</td><td>{w.speed}</td><td>{w.ensembleRange}</td><td>{w.from}</td></tr>{/each}
            </tbody>
          </table>
        </div>
      </Panel>
    {/if}

    <Panel id="launch.saved" icon={FolderOpen} title="Saved plans" initial={false}>
      <div class="body">
        {#if !saved.length}<p class="muted small">None yet. Save a plan to compare days, or to take it to the field.</p>{/if}
        {#each saved as s (s.name)}
          <div class="saved">
            <button class="link" onclick={() => openPlan(s)}>{s.name.replace(/\.json$/, "")}</button>
            <span class="muted small">{s.design ?? ""}{s.time ? `, ${s.time.replace("T", " ")}` : ""}</span>
            <button class="btn ghost icon" title="Delete this plan" onclick={() => deletePlan(s)}><Trash2 size={14} /></button>
          </div>
        {/each}
      </div>
    </Panel>
  </div>

  <div class="col mapcol">
    <Splitter id="launch.left.w" edge="start" min={300} max={() => pageEl.getBoundingClientRect().width - 400} hideBelow={1000}
      label="the planner and the map" measure={() => leftEl.getBoundingClientRect().width} />
    <div class="mapbox" class:scrubbed={!!shownFlight && !launch.plan}>
      <LaunchMap plan={launch.plan} {site} {radius} flight={shownFlight} {wind} now={nowAt} />
      {#if shownFlight && path && !launch.plan}<FlightScrub {path} bind:time />{/if}
    </div>
    {#if !site && !launch.plan && shownFlight}
      <p class="nosite">The pad is where this simulation was launched from. Type the site's latitude and longitude, or set the
        team's launch site on <button class="linkbtn" onclick={() => (app.page = "standards")}>Standards</button>, to plan there.</p>
    {:else if !site && !launch.plan}
      <p class="nosite">Type the site's latitude and longitude, or set the team's launch site on
        <button class="linkbtn" onclick={() => (app.page = "standards")}>Standards</button>: the map goes to the pad.</p>
    {/if}
    {#if launch.plan}
      <p class="muted small credit">Forecast: Open-Meteo (open-meteo.com, CC BY 4.0). {launch.plan.notes[0]}</p>
    {/if}
  </div>
</div>

<style>
  .mapcol {
    position: relative;
  }
  .mapbox {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .mapbox.scrubbed > :global(.map) {
    border-radius: var(--radius) var(--radius) 0 0;
  }
  .nosite {
    position: absolute;
    z-index: 2;
    top: 14px;
    left: 50%;
    transform: translateX(-50%);
    margin: 0;
    padding: 6px 12px;
    border-radius: var(--radius);
    background: var(--surface);
    box-shadow: 0 1px 6px rgb(0 0 0 / 0.25);
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
    max-width: calc(100% - 140px);
  }

  .page {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: var(--left, minmax(340px, 420px)) minmax(0, 1fr);
    gap: var(--gap);
    padding: var(--gap);
  }
  @media (max-width: 1000px) {
    .page {
      grid-template-columns: 1fr;
      overflow: auto;
    }
  }
  .col {
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }
  .side {
    overflow: auto;
  }
  .side > :global(*) {
    flex-shrink: 0; /* each panel its own height; the column scrolls */
  }
  .mapcol {
    min-height: 420px;
  }
  .body {
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .sitenote {
    margin: -2px 0 0;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
  }
  .linkbtn {
    border: 0;
    background: none;
    padding: 0;
    color: var(--select);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
  }
  .form {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px 10px;
  }
  .form label {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 3px;
    font-size: calc(12px * var(--text));
    color: var(--ink-2);
  }
  .form .wide {
    grid-column: 1 / -1;
  }
  .form label > input,
  .form label > select,
  .form label > :global(.q) {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .slow {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    color: var(--ink-3);
    font-size: calc(12px * var(--text));
    cursor: help;
  }
  .small {
    font-size: calc(12px * var(--text));
  }
  .error {
    margin: 0;
    color: var(--bad);
  }
  .warn {
    color: var(--warn);
  }
  .verdict {
    font-weight: 600;
  }
  .cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 8px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--surface-2, transparent);
  }
  .card span {
    color: var(--ink-3);
    font-size: calc(11px * var(--text));
  }
  .stage {
    font-size: calc(13px * var(--text));
    line-height: 1.6;
  }
  .ring {
    display: inline-block;
    margin-right: 8px;
    color: var(--ink-2);
  }
  table {
    border-collapse: collapse;
    font-size: calc(12px * var(--text));
  }
  th,
  td {
    padding: 3px 8px 3px 0;
    text-align: left;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }
  th {
    color: var(--ink-3);
    font-weight: 500;
  }
  .saved {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .saved .link {
    text-align: left;
  }
  .saved .small {
    flex: 1;
  }
  .credit {
    margin: 0;
  }
</style>

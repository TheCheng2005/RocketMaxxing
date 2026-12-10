<script lang="ts">
  import { FolderOpen, Upload, RefreshCw, FileText } from "@lucide/svelte";
  import { call } from "../api";
  import { app, run, openPath, toast } from "../state.svelte";
  import { analysis } from "../analysis/store.svelte";
  import { fmt, num, toShown, unitOf, pretty, type Dim } from "../units.svelte";
  import Plot from "../Plot.svelte";
  import AccuracyChart from "./AccuracyChart.svelte";
  import RocketLoader from "../RocketLoader.svelte";
  import { fd, type Library, type LogResult } from "./store.svelte";
  import { context, pageMenu, copyText, type MenuItem } from "../menu/menu.svelte";

  // After a flight: the altimeter log against the simulation. Past rockets: a folder of old designs and logs, with
  // how well apogee was predicted over the years.
  const CONDITIONS: [string, string][] = [
    ["windSpeed", "Wind"],
    ["launchAngle", "Rail angle"],
    ["launchSiteAltitude", "Site altitude"],
    ["temperature", "Temperature"],
  ];

  let log = $derived(fd.log && fd.log.designId === app.design?.designId ? fd.log : null);
  let logName = $derived(fd.path ? fd.path.split(/[\\/]/).pop() : "");
  let dragging = $state(false);

  async function browseLog() {
    try {
      const r = await call<{ path: string | null }>("app_choose_file", { mode: "open", types: "csv,txt" });
      if (r.path) {
        fd.path = r.path;
        fd.csv = null;
        await compare();
      }
    } catch {
      /* no file dialog here */
    }
  }
  async function dropped(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    const f = e.dataTransfer?.files?.[0];
    if (!f) return;
    fd.path = f.name;
    fd.csv = await f.text();
    await compare();
  }

  async function compare() {
    const d = app.design;
    if (!d || !fd.path.trim()) return;
    const args: Record<string, unknown> = { designId: d.designId, configuration: d.selected, ...(fd.csv !== null ? { csv: fd.csv } : { path: fd.path.trim() }) };
    if (fd.altitudeUnit) args.altitudeUnit = fd.altitudeUnit;
    for (const [k] of CONDITIONS) if (fd.conditions[k].trim()) args[k] = fd.conditions[k].trim();
    fd.comparing = true;
    try {
      await run(async () => {
        const r = await call<LogResult>("app_flight_log", args);
        fd.log = { ...r, designId: d.designId, path: fd.path.trim() };
        const ap = r.valuesSI?.find((v) => v.quantity === "Apogee");
        fd.logs = [
          { designId: d.designId, name: logName ?? fd.path, path: fd.path, csv: fd.csv, apogee: ap?.measured ?? null, simulated: ap?.simulated ?? null },
          ...fd.logs.filter((l) => !(l.designId === d.designId && l.path === fd.path)),
        ].slice(0, 12);
      });
    } finally {
      fd.comparing = false;
    }
  }
  function reopen(l: (typeof fd.logs)[number]) {
    fd.path = l.path;
    fd.csv = l.csv;
    compare();
  }
  $effect(() => {
    if (fd.autoCompare && app.design) {
      fd.autoCompare = false;
      compare();
    }
  });
  let myLogs = $derived(fd.logs.filter((l) => l.designId === app.design?.designId));

  async function browseFolder() {
    try {
      const r = await call<{ path: string | null }>("app_choose_file", { mode: "folder" });
      if (r.path) fd.folder = r.path;
    } catch {
      /* typed instead */
    }
  }
  async function scan() {
    fd.scanning = true;
    try {
      await run(async () => {
        fd.library = await call<Library>("app_library", fd.folder.trim() ? { folder: fd.folder.trim() } : {});
        fd.folder = fd.library.folder;
      });
    } finally {
      fd.scanning = false;
    }
  }
  function compareWith(path: string) {
    analysis.values.compare_designs = { ...(analysis.values.compare_designs ?? {}), baselinePath: path };
    analysis.selected = "compare_designs";
    app.page = "analysis";
  }

  const reveal = (path: string) => run(() => call("app_reveal", { path }));
  function designItems(d: { path: string; name: string }): MenuItem[] {
    return [
      { header: d.name },
      { label: "Open", run: () => openPath(d.path).then(() => (app.page = "design")) },
      { label: "Compare with the open design", off: !app.design && "No design open", run: () => compareWith(d.path) },
      { label: "Show in folder", run: () => reveal(d.path) },
      { label: "Copy path", run: () => copyText(d.path).then((ok) => ok && toast("Copied")) },
    ];
  }
  pageMenu(() => [
    { label: "Choose a log…", run: browseLog },
    { label: "Compare again", off: (!fd.path.trim() || fd.comparing) && "No log", run: compare },
    "-",
    { label: "Choose a folder…", run: browseFolder },
    { label: fd.library ? "Read again" : "Read the folder", off: fd.scanning && "Reading", run: scan },
  ]);

  let plot = $derived.by(() => {
    const s = log?.series;
    if (!s) return null;
    const show = (v: number | null) => (v === null ? null : toShown(v, "DISTANCE"));
    return {
      x: s.time,
      series: [
        { label: "Simulated", values: s.simulated.map(show), color: "#2563c9" },
        { label: "Measured", values: s.measured.map(show), color: "#d9480f" },
      ],
    };
  });
  const pct = (m: number | null, s: number | null) => (m === null || s === null || s === 0 ? null : (100 * (m - s)) / s);
  const signed = (p: number | null) => (p === null ? "–" : (p >= 0 ? "+" : "−") + num(Math.abs(p), 2) + "%");
  /** "Descent rate, drogue (90% to 60% of apogee)" -> "Drogue descent". */
  const short = (q: string) => {
    const b = q.split(" (")[0];
    return b.startsWith("Descent rate, ") ? b.slice(14, 15).toUpperCase() + b.slice(15) + " descent" : b;
  };

  let lib = $derived(fd.library);
  let matched = $derived((lib?.flights ?? []).filter((f) => f.design && f.predictedApogee));
  let bias = $derived.by(() => {
    if (!matched.length) return null;
    const errs = matched.map((f) => (100 * ((f.predictedApogee as number) - f.apogee)) / f.apogee);
    return errs.reduce((a, b) => a + b, 0) / errs.length;
  });
  let designs = $derived([...(lib?.designs ?? [])].sort((a, b) => b.year - a.year || a.name.localeCompare(b.name)));
  let flightsOf = (file: string) => (lib?.flights ?? []).filter((f) => f.design === file);
</script>

{#snippet dropzone(big: boolean)}
  <div class="drop" class:big class:over={dragging} role="button" tabindex="0" onclick={browseLog} onkeydown={(e) => e.key === "Enter" && browseLog()}
    ondragover={(e) => (e.preventDefault(), (dragging = true))} ondragleave={() => (dragging = false)} ondrop={dropped}>
    <Upload size={big ? 22 : 15} />
    <span>{big ? "Drop the altimeter log here, or click to choose it" : "Drop or choose another log"}</span>
    {#if big}<span class="muted small">CSV with time and altitude. An accelerometer column also separates thrust from drag.</span>{/if}
  </div>
{/snippet}

<div class="page">
  <div class="bar">
    <div class="seg" role="tablist">
      <button role="tab" class:on={fd.tab === "flight"} aria-selected={fd.tab === "flight"} onclick={() => (fd.tab = "flight")}>After a flight</button>
      <button role="tab" class:on={fd.tab === "past"} aria-selected={fd.tab === "past"} onclick={() => (fd.tab = "past")}>Past rockets</button>
    </div>
  </div>

  {#if fd.tab === "flight"}
    <div class="cols">
      <div class="main">
        {#if fd.comparing}
          <section class="card"><RocketLoader text="Comparing" /></section>
        {:else if log}
          <section class="card">
            <header><b>Measured vs simulated</b><span class="sub">{log.simulation}</span></header>
            <div class="tiles">
              {#each log.valuesSI ?? [] as v (v.quantity)}
                {@const p = pct(v.measured, v.simulated)}
                <div class="tile" title={v.quantity}>
                  <div class="k">{short(v.quantity)}</div>
                  <div class="v">{fmt(v.measured, v.dim as Dim)}</div>
                  <div class="d" class:off={p !== null && Math.abs(p) > 3}>{signed(p)} vs {fmt(v.simulated, v.dim as Dim)}</div>
                </div>
              {/each}
            </div>
            {#if plot}
              <div class="plot">
                <Plot x={plot.x} series={plot.series} xLabel="Time (s)" leftLabel={"Altitude (" + pretty(unitOf("DISTANCE").unit) + ")"} height={300} name="Flight log vs simulation" />
              </div>
            {/if}
            {#if log.dragFactorFit}
              <div class="fit"><b>Drag × {num(log.dragFactorFit, 3)}</b> matches the measured apogee{log.accelerometer?.thrustFactor ? " (apogee only; see the accelerometer fit)" : ""}.</div>
            {/if}
          </section>
          {#if log.accelerometer?.thrustFactor}
            {@const ac = log.accelerometer}
            <section class="card">
              <header><b>Accelerometer fit</b></header>
              <table class="grid">
                <tbody>
                  {#if ac.burnoutVelocity}<tr><td>Burnout speed</td><td class="n">{ac.burnoutVelocity.measured}</td><td class="n muted">{ac.burnoutVelocity.simulated} sim.</td></tr>{/if}
                  <tr><td>Thrust</td><td colspan="2">{ac.thrustFactor}</td></tr>
                  <tr><td>Drag</td><td colspan="2">{ac.dragFactor}</td></tr>
                  <tr><td>Coast drag</td><td colspan="2">{ac.coastDrag}</td></tr>
                  {#if ac.apogeeDifference}<tr><td>Apogee difference</td><td colspan="2">{ac.apogeeDifference}</td></tr>{/if}
                  {#each Object.entries(ac.climbRmsError ?? {}) as [k, v] (k)}<tr><td>Climb error, {k}</td><td colspan="2">{v} RMS</td></tr>{/each}
                </tbody>
              </table>
            </section>
          {/if}
          {#if log.notes?.length}
            <details class="notes">
              <summary>Notes</summary>
              <ul>{#each log.notes as n}<li>{n}</li>{/each}</ul>
            </details>
          {/if}
        {:else}
          <section class="card empty">{@render dropzone(true)}</section>
        {/if}
      </div>

      <div class="side">
        <section class="card">
          <header><b>Log</b></header>
          <div class="pad">
            {#if logName}
              <div class="file"><FileText size={16} /><span class="name" title={fd.path}>{logName}</span></div>
            {/if}
            <label class="row">
              <span>Altitude unit</span>
              <select class="select" bind:value={fd.altitudeUnit} onchange={() => log && compare()}>
                <option value="">From the header</option>
                <option value="ft">ft</option>
                <option value="m">m</option>
              </select>
            </label>
            {#if log}{@render dropzone(false)}{/if}
          </div>
        </section>
        <section class="card">
          <header><b>Conditions on the day</b><span class="sub">optional</span></header>
          <div class="pad">
            {#each CONDITIONS as [key, name] (key)}
              <label class="row"><span>{name}</span><input class="input" bind:value={fd.conditions[key]} placeholder="as simulated" /></label>
            {/each}
            <button class="btn" disabled={!fd.path.trim() || fd.comparing} onclick={compare}><RefreshCw size={14} /> Compare again</button>
          </div>
        </section>
        {#if myLogs.length}
          <section class="card">
            <header><b>Logs this session</b></header>
            <ul class="logs">
              {#each myLogs as l (l.path)}
                {@const p = pct(l.apogee, l.simulated)}
                <li><button class:on={l.path === fd.path} onclick={() => reopen(l)}>
                  <span class="name">{l.name}</span>
                  <span class="muted small">{fmt(l.apogee, "DISTANCE")} · {signed(p)}</span>
                </button></li>
              {/each}
            </ul>
          </section>
        {/if}
      </div>
    </div>
  {:else}
    <section class="card wide">
      <header>
        <input class="input folder" bind:value={fd.folder} placeholder={app.session?.workspace ?? "Folder"} aria-label="Folder" />
        <button class="btn" onclick={browseFolder}><FolderOpen size={14} /> Folder…</button>
        <button class="btn primary" disabled={fd.scanning} onclick={scan}>{fd.scanning ? "Reading…" : "Read"}</button>
      </header>
      <div class="pad">
        {#if fd.scanning}<RocketLoader text="Reading the folder" />{/if}
        {#if lib}
          <p class="summary">
            {lib.designs.length} design{lib.designs.length === 1 ? "" : "s"} · {lib.flights.length} log{lib.flights.length === 1 ? "" : "s"} ({matched.length} matched){#if bias !== null}
              · predictions {bias >= 0 ? "high" : "low"} by {num(Math.abs(bias), 3)}% on average{/if}
          </p>
          {#if matched.length}
            <AccuracyChart points={matched.map((f) => ({ measured: f.apogee, predicted: f.predictedApogee as number, label: `${f.year} ${f.log}` }))} />
          {/if}
          <table class="grid lib">
            <thead>
              <tr><th>Year</th><th>Design</th><th class="n">Diameter</th><th class="n">Mass</th><th>Motors</th><th class="n">Predicted</th><th class="n">Measured</th><th></th></tr>
            </thead>
            <tbody>
              {#each designs as d (d.path)}
                <tr class:err={!!d.error} use:context={() => designItems(d)}>
                  <td>{d.year}{d.yearFromPath ? "" : "*"}</td>
                  <td title={d.file}>{d.name}{#if d.error}<div class="errtext">{d.error}</div>{/if}</td>
                  <td class="n">{fmt(d.diameter, "LENGTH")}</td>
                  <td class="n">{fmt(d.launchMass, "MASS")}</td>
                  <td>{d.motors?.join(", ") || "–"}</td>
                  <td class="n">{fmt(d.predictedApogee, "DISTANCE")}</td>
                  <td class="n">{flightsOf(d.file).map((f) => fmt(f.apogee, "DISTANCE")).join(", ") || "–"}</td>
                  <td class="acts">
                    <button class="link" onclick={() => openPath(d.path).then(() => (app.page = "design"))}>Open</button>
                    {#if app.design}<button class="link" onclick={() => compareWith(d.path)}>Compare</button>{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
          {#if designs.some((d) => !d.yearFromPath)}<p class="muted small">* Year from the file date. Year folders (2024/) set it.</p>{/if}
          {#if lib.flights.some((f) => !f.design)}
            <p class="muted small">Unmatched logs: {lib.flights.filter((f) => !f.design).map((f) => f.log).join(", ")}. Name a log after its design or keep it in the design's folder.</p>
          {/if}
        {:else if !fd.scanning}
          <p class="muted">Choose the folder with past designs (.ork, .rkt) and their altimeter logs.</p>
        {/if}
      </div>
    </section>
  {/if}
</div>

<style>
  .page {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: var(--gap);
    display: flex;
    flex-direction: column;
    gap: var(--gap);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .seg {
    display: inline-flex;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--surface);
  }
  .seg button {
    border: 0;
    border-left: 1px solid var(--line);
    background: transparent;
    padding: 3px 14px;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .seg button:first-child {
    border-left: 0;
  }
  .seg button.on {
    background: var(--select-soft);
    color: var(--ink);
    font-weight: 600;
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(260px, 340px);
    gap: var(--gap);
    align-items: start;
  }
  @media (max-width: 1000px) {
    .cols {
      grid-template-columns: 1fr;
    }
  }
  .main,
  .side {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    min-width: 0;
  }
  .card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--line);
  }
  .sub {
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .pad {
    padding: 10px 14px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
    padding: 12px 14px 4px;
  }
  .tile .k {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
  }
  .tile .v {
    font-size: calc(19px * var(--text));
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  .tile .d {
    font-size: calc(12px * var(--text));
    color: var(--good, var(--ink-3));
    font-variant-numeric: tabular-nums;
  }
  .tile .d.off {
    color: var(--warn);
  }
  .plot {
    padding: 4px 10px;
  }
  .fit {
    padding: 10px 14px;
    border-top: 1px solid var(--line);
    background: var(--surface-2);
    border-radius: 0 0 var(--radius) var(--radius);
    font-size: calc(13px * var(--text));
  }
  .drop {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 8px;
    border: 1.5px dashed var(--line-strong, var(--line));
    border-radius: var(--radius);
    color: var(--ink-2);
    font-size: calc(12.5px * var(--text));
    cursor: pointer;
    text-align: center;
  }
  .drop.big {
    flex-direction: column;
    padding: 48px 20px;
    font-size: calc(14px * var(--text));
  }
  .drop:hover,
  .drop.over {
    border-color: var(--select);
    background: var(--select-soft);
  }
  .card.empty {
    padding: 14px;
  }
  .file {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--select);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--ink);
  }
  .row {
    display: grid;
    grid-template-columns: 110px 1fr;
    align-items: center;
    gap: 8px;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .pad > .btn {
    align-self: flex-start;
  }
  .logs {
    list-style: none;
    margin: 0;
    padding: 4px 0;
  }
  .logs button {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    border: 0;
    background: transparent;
    padding: 6px 14px;
    text-align: left;
    cursor: pointer;
  }
  .logs button:hover,
  .logs button.on {
    background: var(--surface-2);
  }
  .notes {
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
  }
  .notes summary {
    cursor: pointer;
  }
  .notes ul {
    margin: 4px 0 0;
    padding-left: 18px;
  }
  .wide header .folder {
    flex: 1;
    min-width: 0;
  }
  .summary {
    margin: 0;
  }
  .n {
    text-align: right;
    white-space: nowrap;
  }
  th {
    text-align: left;
    font-size: calc(12px * var(--text));
    font-weight: 600;
    color: var(--ink-3);
  }
  .lib td {
    font-size: calc(12.5px * var(--text));
  }
  tr.err td {
    color: var(--ink-3);
  }
  .errtext {
    font-size: calc(11.5px * var(--text));
    color: var(--bad);
  }
  .acts {
    white-space: nowrap;
  }
  .link {
    border: 0;
    background: transparent;
    color: var(--select);
    padding: 0 4px;
  }
  .small {
    font-size: calc(12px * var(--text));
    margin: 0;
  }
  p.muted {
    margin: 0;
  }
</style>

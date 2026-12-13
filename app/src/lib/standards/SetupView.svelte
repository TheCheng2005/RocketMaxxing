<script lang="ts">
  import ValueRow from "./ValueRow.svelte";
  import { at, isNote, isObject, type Json } from "./std";
  import type { StdData } from "./types";
  import { call } from "../api";
  import { act, app } from "../state.svelte";

  // Set up: the few things a team sets once a season, each card saying what is done and what a gap holds back.
  let { std, set, go }: { std: StdData; set: (path: string[], value: Json) => void; go: (section: string) => void } = $props();

  const m = (p: string[]) => at(std.merged, p);
  const given = (v: unknown) => v !== null && v !== undefined && v !== "";
  let ruleset = $derived(String(m(["ruleset"]) ?? "none"));

  let siteOk = $derived(given(m(["launchSite", "altitudeMsl"])) && given(m(["launchSite", "latitude"])) && given(m(["launchSite", "longitude"])));
  let missingSite = $derived(
    [!given(m(["launchSite", "altitudeMsl"])) && "altitude", !(given(m(["launchSite", "latitude"])) && given(m(["launchSite", "longitude"]))) && "location"].filter(Boolean).join(" and "),
  );
  let pins = $derived(Object.entries((m(["recovery", "shearPins"]) ?? {}) as Record<string, Json>).filter(([k]) => !isNote(k)));
  let harness = $derived(Object.entries((m(["recovery", "harness"]) ?? {}) as Record<string, Json>).filter(([k]) => !isNote(k)));
  let rated = $derived(harness.filter(([, v]) => isObject(v) && given(v.ratedLoad)).length);
  let circuits = $derived((m(["electronics", "power", "circuits"]) ?? []) as Record<string, Json>[]);
  let cameras = $derived((m(["electronics", "cameras"]) ?? []) as Record<string, Json>[]);
  let sensors = $derived((m(["electronics", "sensors"]) ?? []) as Record<string, Json>[]);
  const wh = (o: Record<string, Json>) => (Number(o.voltage) || 0) * (Number(o.capacityMah) || 0) / 1000;
  let energy = $derived([...circuits, ...cameras].reduce((a, o) => a + wh(o), 0));
  let altimeters = $derived(circuits.filter((c) => Number(c.pyroChannels) > 0).length);

  // The open design: its materials (with or without properties), the flutter result, simulations at another site.
  interface Used {
    material: string;
    parts: string[];
    key: string | null;
  }
  let used = $state<Used[]>([]);
  let elsewhere = $state(0);
  async function load() {
    if (!app.design) return void ((used = []), (elsewhere = 0));
    const id = app.design.designId;
    const [u, s] = await Promise.all([
      call<{ materials: Used[] }>("app_design_materials", { designId: id }).catch(() => null),
      call<{ simulations: { siteDiffers?: unknown[] }[] }>("app_sims", { designId: id }).catch(() => null),
    ]);
    used = u?.materials ?? [];
    elsewhere = s?.simulations.filter((x) => x.siteDiffers?.length).length ?? 0;
  }
  $effect(() => {
    void std.merged;
    void app.design?.designId;
    void app.revision;
    load();
  });
  async function useSiteEverywhere() {
    const r = await act("app_sim_team_site", {});
    if (r?.changed) await act("app_sim_run", {});
    load();
  }
  let flutter = $derived(app.checks?.checks?.find((c) => c.item.startsWith("Fin flutter margin")));
  const partsText = (ps: string[]) => (ps.length <= 2 ? ps.join(", ") : `${ps.slice(0, 2).join(", ")} +${ps.length - 2}`);
</script>

{#snippet head(title: string, ok: boolean, note = "Needs a value")}
  <div class="ch"><b>{title}</b><span class="pill" class:ok class:warn={!ok}>{ok ? "Done" : note}</span></div>
{/snippet}

<h2>Set up</h2>
<p class="lead">Set once a season.</p>

<div class="cards">
  <section class="card">
    {@render head("Competition", true)}
    <div class="rows">
      <label class="f"><span>Rule set</span>
        <select class="select" value={ruleset} onchange={(e) => set(["ruleset"], e.currentTarget.value)}>
          {#each std.ruleSets as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
          {#if !std.ruleSets.some((r) => r.id === ruleset)}<option value={ruleset}>{ruleset}</option>{/if}
        </select>
      </label>
      <label class="f"><span>Competition year</span>
        <input class="input" type="number" value={String(m(["competitionYear"]) ?? "")} onchange={(e) => set(["competitionYear"], e.currentTarget.value ? Number(e.currentTarget.value) : null)} />
      </label>
      <label class="f"><span>Category</span>
        <select class="select" value={m(["stagedCategory"]) ? "staged" : "single"} onchange={(e) => set(["stagedCategory"], e.currentTarget.value === "staged")}>
          <option value="single">Single stage</option><option value="staged">Staged</option>
        </select>
      </label>
    </div>
    <p class="why"><button class="link" onclick={() => go("rules")}>{app.checks?.checks?.length ?? 0} checks</button> follow from this.</p>
  </section>

  <section class="card" class:missing={!siteOk}>
    {@render head("Launch site", siteOk)}
    {#if !siteOk}<p class="blocks">No {missingSite}: flights use their own site{missingSite.includes("location") ? "; no forecast" : ""}.</p>{/if}
    <div class="tight">
      <ValueRow {std} {set} path={["launchSite", "name"]} label="Name" />
      <ValueRow {std} {set} path={["launchSite", "altitudeMsl"]} label="Altitude" sub="above sea level" />
      <ValueRow {std} {set} path={["launchSite", "latitude"]} label="Latitude" />
      <ValueRow {std} {set} path={["launchSite", "longitude"]} label="Longitude" />
    </div>
    {#if elsewhere > 0 && app.design}
      <p class="blocks">{elsewhere} of {app.design.name}'s simulations launch elsewhere. <button class="link" onclick={useSiteEverywhere}>Use this site</button></p>
    {/if}
  </section>

  <section class="card">
    {@render head("Rail and wind", given(m(["launchSite", "railLength"])))}
    <div class="tight">
      <ValueRow {std} {set} path={["launchSite", "railLength"]} label="Rail length" />
      <ValueRow {std} {set} path={["launchSite", "launchAngleFromVertical"]} label="Launch angle" sub="from vertical" />
      <ValueRow {std} {set} path={["launchSite", "designWindSpeed"]} label="Design wind" />
    </div>
  </section>

  <section class="card">
    {@render head("Recovery", pins.length > 0)}
    <div class="rows">
      {#each pins.slice(0, 2) as [n, p] (n)}<div class="f"><span>Shear pin</span><span>{n} · {isObject(p) ? p.strength : p}</span></div>{/each}
      <div class="f"><span>Packing factor</span><span>{m(["recovery", "packingFactor"])}</span></div>
      <div class="f"><span>Harness hardware</span><span>{#if rated}{rated} of {harness.length} rated{:else}<span class="nodata">no ratings yet</span>{/if}</span></div>
    </div>
    <p class="why"><button class="link" onclick={() => go("recovery")}>Recovery</button></p>
  </section>

  <section class="card">
    {@render head("Materials on this rocket", true)}
    <div class="rows">
      {#each used as u (u.material)}
        <div class="f"><span title={u.parts.join(", ")}>{partsText(u.parts)}</span><span>{u.material} {#if u.key}<span class="tag">data</span>{:else}<span class="nodata">no data</span>{/if}</span></div>
      {:else}
        <p class="muted small">Open a design to see its materials.</p>
      {/each}
    </div>
    <p class="why">{#if flutter}Fin flutter margin {flutter.value?.split(" ")[0]} (minimum {m(["structures", "flutterMinMargin"])}).{" "}{/if}<button class="link" onclick={() => go("structures")}>Structures</button></p>
  </section>

  <section class="card">
    {@render head("Electronics", circuits.length > 0)}
    <div class="rows">
      <div class="f"><span>Altimeters</span><span>{altimeters}</span></div>
      <div class="f"><span>Tracker</span><span>{m(["electronics", "radio", "frequencyMhz"])} MHz · {m(["electronics", "radio", "txPowerDbm"])} dBm</span></div>
      <div class="f"><span>Sensors</span><span>{sensors.length}</span></div>
      <div class="f"><span>Cameras</span><span>{cameras.length || "none"}</span></div>
      <div class="f"><span>Batteries</span><span>{circuits.length + cameras.length} · {energy.toFixed(1)} Wh</span></div>
    </div>
    <p class="why"><button class="link" onclick={() => go("electronics")}>Electronics</button></p>
  </section>
</div>

<style>
  h2 {
    font-size: calc(15px * var(--text));
    margin: 0 0 2px;
  }
  .lead {
    margin: 0 0 12px;
    color: var(--ink-2);
  }
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
    gap: 12px;
  }
  .card {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 10px 0 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .card.missing {
    box-shadow: inset 3px 0 0 var(--warn);
  }
  .ch {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 14px;
  }
  .pill {
    margin-left: auto;
    font-size: calc(11.5px * var(--text));
    border-radius: 10px;
    padding: 1px 9px;
    border: 1px solid var(--line);
  }
  .pill.ok {
    background: var(--good-soft, #e3f4ea);
    color: var(--good, #1f8a4c);
    border-color: transparent;
  }
  .pill.warn {
    background: var(--warn-soft);
    color: var(--warn);
    border-color: transparent;
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 0 14px;
  }
  .f {
    display: grid;
    grid-template-columns: 130px 1fr;
    gap: 8px;
    align-items: center;
    font-size: calc(13px * var(--text));
  }
  .f > span:first-child {
    color: var(--ink-2);
    font-size: calc(12.5px * var(--text));
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tight :global(.vrow) {
    grid-template-columns: 120px 1fr 0 28px;
    padding: 4px 14px;
    border-bottom: 0;
  }
  .tight :global(.vrow .used) {
    display: none;
  }
  .why,
  .blocks {
    margin: 0;
    padding: 0 14px;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
  }
  .blocks {
    color: var(--warn);
  }
  .link {
    border: 0;
    background: none;
    padding: 0;
    color: var(--select);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
  }
  .tag {
    font-size: calc(11px * var(--text));
    background: var(--select-soft);
    color: var(--select);
    border-radius: 4px;
    padding: 0 5px;
  }
  .nodata {
    font-size: calc(11px * var(--text));
    background: var(--warn-soft);
    color: var(--warn);
    border-radius: 4px;
    padding: 0 5px;
  }
  .small {
    font-size: calc(12px * var(--text));
    margin: 0;
  }
</style>

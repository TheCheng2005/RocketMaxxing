<script lang="ts">
  import { Plus, Trash2 } from "@lucide/svelte";
  import ValueRow from "./ValueRow.svelte";
  import { at, isObject, parse, type Json } from "./std";
  import type { StdData } from "./types";
  import { call } from "../api";
  import { app, run, toast } from "../state.svelte";

  // Structures: one row per material (the five property tables, keyed by name fragments such as
  // "fiberglass|g10", read as one), the materials the open rocket is made of, and the structural margins.
  let { std, set }: { std: StdData; set: (path: string[], value: Json) => void } = $props();

  const TABLES: [string, string, string][] = [
    ["youngsModulus", "Young's E", "18 GPa"],
    ["shearModulus", "Shear G", "2.9 GPa"],
    ["poissonRatio", "Poisson ν", "0.12"],
    ["strength", "Strength", "240 MPa"],
    ["maxServiceTemperature", "Max temp", "130 C"],
  ];
  interface Used {
    material: string;
    density: number;
    parts: string[];
    key: string | null;
  }
  interface Mine {
    type: string;
    name: string;
    density: number;
  }
  let used = $state<Used[]>([]);
  let mine = $state<Mine[]>([]);
  async function load() {
    const [u, m] = await Promise.all([
      app.design ? call<{ materials: Used[] }>("app_design_materials", { designId: app.design.designId }).catch(() => null) : null,
      call<{ materials: Mine[] }>("materials", {}).catch(() => null),
    ]);
    used = u?.materials ?? [];
    mine = (m?.materials ?? []).filter((x) => x.type === "bulk");
  }
  $effect(() => {
    void std.merged;
    void app.design?.designId;
    void app.revision;
    load();
  });

  const table = (t: string) => (at(std.merged, ["structures", t]) ?? {}) as Record<string, Json>;
  let keys = $derived([...new Set(TABLES.flatMap(([t]) => Object.keys(table(t))))]);
  const value = (t: string, k: string) => {
    const e = table(t)[k];
    return isObject(e) ? e.value : e;
  };
  const source = (k: string) => {
    for (const [t] of TABLES) {
      const e = table(t)[k];
      if (isObject(e) && e.source) return String(e.source);
    }
    return "";
  };
  /** "fiberglass|g10|fr4" -> ["Fiberglass", "g10, fr4"]. */
  function title(k: string): [string, string] {
    const [first, ...rest] = k.split("|").map((x) => x.replace(/ - $/, "").trim());
    const t = first.length <= 4 ? first.toUpperCase() : first[0].toUpperCase() + first.slice(1);
    return [t, rest.join(", ")];
  }
  const matches = (k: string, name: string) => k.toLowerCase().split("|").some((f) => f.trim() && name.toLowerCase().includes(f.trim()));
  const team = (k: string) => TABLES.some(([t]) => at(std.team, ["structures", t, k]) !== undefined);
  const builtIn = (k: string) => TABLES.some(([t]) => at(std.defaults, ["structures", t, k]) !== undefined);
  const on = (k: string) => used.filter((u) => u.key === k);
  const partsText = (ps: string[]) => (ps.length <= 2 ? ps.join(", ") : `${ps.slice(0, 2).join(", ")} +${ps.length - 2}`);

  let rows = $derived(
    [...keys].sort((a, b) => Number(on(b).length > 0) - Number(on(a).length > 0) || Number(team(b)) - Number(team(a))),
  );
  /** Materials on the rocket or of the team's own with no properties: listed so the gap shows. */
  let missing = $derived([
    ...used.filter((u) => !u.key).map((u) => ({ name: u.material, parts: u.parts, density: u.density, mine: false })),
    ...mine.filter((m) => !keys.some((k) => matches(k, m.name)) && !used.some((u) => u.material === m.name)).map((m) => ({ name: m.name, parts: [], density: m.density, mine: true })),
  ]);

  function change(t: string, k: string, text: string) {
    const e = table(t)[k];
    if (isObject(e) || e === undefined) set(["structures", t, k, "value"], parse(text, t === "poissonRatio" ? 0 : ""));
    else set(["structures", t, k], parse(text, e));
  }

  // Adding a material: its properties (and, with a density, the material itself for every part's list).
  let form = $state<Record<string, string> | null>(null);
  function startAdd(name = "") {
    form = { name, density: "", source: "", ...Object.fromEntries(TABLES.map(([t]) => [t, ""])) };
  }
  async function saveAdd() {
    if (!form?.name.trim()) return;
    const name = form.name.trim();
    const key = name.toLowerCase();
    if (form.density.trim()) {
      const r = await run(() => call("materials", { action: "add", type: "bulk", name, density: form!.density.trim() }), "Materials");
      if (!r) return;
      app.session = await call<any>("app_session").catch(() => app.session);
    }
    const patch: Record<string, Json> = {};
    for (const [t] of TABLES) {
      if (form[t].trim()) patch[t] = { [key]: { value: parse(form[t], t === "poissonRatio" ? 0 : ""), ...(form.source.trim() ? { source: form.source.trim() } : {}) } };
    }
    if (Object.keys(patch).length) set(["structures"], patch);
    toast(`${name} added`);
    form = null;
    load();
  }
  function remove(k: string) {
    set(["structures"], Object.fromEntries(TABLES.map(([t]) => [t, { [k]: null }])));
  }
</script>

<h2>Structures</h2>
<p class="lead">Material properties and structural margins.</p>

<div class="tools">
  <button class="btn primary" onclick={() => startAdd()}><Plus size={13} /> Add material</button>
</div>

{#if form}
  <form class="addform" onsubmit={(e) => (e.preventDefault(), saveAdd())}>
    <label class="wide">Name<input class="input" bind:value={form.name} placeholder="e.g. Team G10 layup" /></label>
    <label>Density<input class="input" bind:value={form.density} placeholder="1.85 g/cm3 (optional)" /></label>
    {#each TABLES as [t, label, ph] (t)}<label>{label}<input class="input" bind:value={form[t]} placeholder={ph} /></label>{/each}
    <label class="wide">Source<input class="input" bind:value={form.source} placeholder="coupon test, datasheet" /></label>
    <div class="acts">
      <button class="btn primary" disabled={!form.name.trim()}>Add</button>
      <button class="btn" type="button" onclick={() => (form = null)}>Cancel</button>
      <span class="muted small">With a density, it also appears in every part's material list.</span>
    </div>
  </form>
{/if}

<div class="scroll">
  <table class="grid mt" data-std="structures">
    <thead>
      <tr><th>Material</th><th>On this rocket</th>{#each TABLES as [, l] (l)}<th>{l}</th>{/each}<th>Source</th><th></th></tr>
    </thead>
    <tbody>
      {#each rows as k (k)}
        {@const [name, also] = title(k)}
        {@const o = on(k)}
        <tr class:team={team(k)}>
          <td class="nm"><b>{name}</b>{#if also}<div class="alias">{also}</div>{/if}</td>
          <td>{#each o as u (u.material)}<span class="used" title={u.parts.join(", ")}>{partsText(u.parts)}</span>{/each}</td>
          {#each TABLES as [t] (t)}
            {@const v = value(t, k)}
            <td><input class="input" class:empty={v === undefined || v === null || v === ""} value={v ?? ""} placeholder="—"
              onchange={(e) => change(t, k, e.currentTarget.value)} /></td>
          {/each}
          <td class="src" title={source(k)}>{source(k).split(/[;(]/)[0]}</td>
          <td class="acts">
            {#if team(k) && !builtIn(k)}<button class="tool-sm" title="Remove" onclick={() => remove(k)}><Trash2 size={13} /></button>{/if}
          </td>
        </tr>
      {/each}
      {#each missing as m (m.name)}
        <tr>
          <td class="nm"><b>{m.name}</b>{#if m.mine}<div class="alias">your material · {(m.density / 1000).toPrecision(3)} g/cm³</div>{/if}</td>
          <td>{#if m.parts.length}<span class="used" title={m.parts.join(", ")}>{partsText(m.parts)}</span>{/if}</td>
          <td colspan={TABLES.length + 1}><span class="nodata">no strength data</span> <button class="link" onclick={() => startAdd(m.name)}>Add</button></td>
          <td></td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<h3>Margins</h3>
<div class="box">
  <ValueRow {std} {set} path={["structures", "flutterMinMargin"]} label="Flutter margin" sub="flutter speed ÷ top speed, minimum" used="Fin flutter · Fin optimizer · Rule check" />
  <ValueRow {std} {set} path={["structures", "flutterConstant"]} label="Flutter constant" sub="NACA TN 4197" used="Fin flutter" />
  <ValueRow {std} {set} path={["structures", "loadSafetyFactor"]} label="Load safety factor" sub="fins and airframe" used="Fin stress · Airframe loads" />
</div>

<style>
  h2 {
    font-size: calc(15px * var(--text));
    margin: 0 0 2px;
  }
  h3 {
    font-size: calc(13px * var(--text));
    color: var(--ink-2);
    margin: 18px 0 6px;
  }
  .lead {
    margin: 0 0 10px;
    color: var(--ink-2);
  }
  .tools {
    margin-bottom: 8px;
  }
  .scroll {
    overflow: auto;
  }
  .mt td .input {
    width: 100%;
    min-width: 88px;
  }
  .mt .input.empty {
    border-style: dashed;
  }
  .nm {
    white-space: nowrap;
  }
  tr.team .nm b::after {
    content: "●";
    color: var(--select);
    font-size: calc(8px * var(--text));
    margin-left: 5px;
    vertical-align: middle;
    font-weight: 400;
  }
  .alias {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
  }
  .used {
    display: inline-block;
    font-size: calc(11.5px * var(--text));
    background: var(--select-soft);
    color: var(--select);
    border-radius: 4px;
    padding: 0 6px;
    white-space: nowrap;
  }
  .nodata {
    font-size: calc(11.5px * var(--text));
    background: var(--warn-soft);
    color: var(--warn);
    border-radius: 4px;
    padding: 0 6px;
  }
  .src {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
    max-width: 220px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .acts {
    width: 1%;
  }
  .link {
    border: 0;
    background: none;
    padding: 0;
    color: var(--select);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
    font-size: calc(12px * var(--text));
  }
  .box {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .addform {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 8px 10px;
    padding: 12px;
    margin-bottom: 10px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .addform label {
    display: flex;
    flex-direction: column;
    gap: 3px;
    font-size: calc(12px * var(--text));
    color: var(--ink-2);
  }
  .addform .wide {
    grid-column: span 2;
  }
  .addform .acts {
    grid-column: 1 / -1;
    display: flex;
    gap: 8px;
    align-items: center;
    width: auto;
  }
  .small {
    font-size: calc(12px * var(--text));
  }
</style>

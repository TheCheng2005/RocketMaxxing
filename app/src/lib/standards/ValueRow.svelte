<script lang="ts">
  import { RotateCcw } from "@lucide/svelte";
  import Tip from "../Tip.svelte";
  import { STD_HELP } from "../guide/content";
  import { at, parse, type Json } from "./std";
  import type { StdData } from "./types";

  // One team value: its name and meaning, the box to change it, what uses it, and the way back to the default.
  let {
    std,
    set,
    path,
    label,
    sub = "",
    used = "",
    options = null,
  }: {
    std: StdData;
    set: (path: string[], value: Json) => void;
    path: string[];
    label: string;
    sub?: string;
    used?: string;
    options?: [string, string][] | null;
  } = $props();

  let cur = $derived(at(std.merged, path));
  let def = $derived(at(std.defaults, path));
  let team = $derived(at(std.team, path) !== undefined);
  let help = $derived(STD_HELP[path.join(".")]);
  const shown = (v: Json | undefined) => (v === null || v === undefined ? "" : String(v));
</script>

<div class="vrow" class:team data-std={path.join(".")}>
  <div class="nm">
    <span>{label}{#if help}<Tip label="About {label}">{help}</Tip>{/if}</span>
    {#if sub}<small>{sub}</small>{/if}
  </div>
  <div class="ctl">
    {#if options}
      <select class="select" value={shown(cur)} onchange={(e) => set(path, e.currentTarget.value)}>
        {#each options as [v, l] (v)}<option value={v}>{l}</option>{/each}
      </select>
    {:else if typeof (cur ?? def) === "boolean"}
      <input type="checkbox" checked={!!cur} onchange={(e) => set(path, e.currentTarget.checked)} />
    {:else}
      <input class="input" value={shown(cur)} placeholder={def === null || def === undefined || def === "" ? "not set" : ""}
        onchange={(e) => set(path, parse(e.currentTarget.value, def))} />
    {/if}
  </div>
  <div class="used">{used}</div>
  <div class="who">
    {#if team}
      <button class="tool-sm" title="Back to the default ({shown(def) || 'not set'})" onclick={() => set(path, null)}><RotateCcw size={13} /></button>
    {/if}
  </div>
</div>

<style>
  .vrow {
    display: grid;
    grid-template-columns: minmax(180px, 34%) minmax(120px, 200px) 1fr 28px;
    gap: 10px;
    align-items: center;
    padding: 6px 12px;
    border-bottom: 1px solid var(--line);
  }
  .vrow:last-child {
    border-bottom: 0;
  }
  .nm {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .nm small {
    color: var(--ink-3);
    font-size: calc(11.5px * var(--text));
  }
  .vrow.team .nm > span::after {
    content: "●";
    color: var(--select);
    font-size: calc(8px * var(--text));
    margin-left: 5px;
    vertical-align: middle;
  }
  .ctl .input,
  .ctl .select {
    width: 100%;
  }
  .used {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
    min-width: 0;
  }
  @media (max-width: 900px) {
    .vrow {
      grid-template-columns: 1fr 160px 28px;
    }
    .used {
      display: none;
    }
  }
</style>

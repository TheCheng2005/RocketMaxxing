<script lang="ts">
  import { Plus, RotateCcw, Trash2 } from "@lucide/svelte";
  import type { Snippet } from "svelte";
  import { at, isObject, parse, type Json } from "./std";
  import type { StdData } from "./types";

  // A list of objects (battery circuits, cameras, sensors): one row each, the columns given, rows added and removed.
  // The whole list is written back on each change, as the team file keeps it.
  let {
    std,
    set,
    path,
    cols,
    blank,
    addLabel,
    extra,
    extraHead = "",
  }: {
    std: StdData;
    set: (path: string[], value: Json) => void;
    path: string[];
    /** [key, title, placeholder]. */
    cols: [string, string, string][];
    blank: Record<string, Json>;
    addLabel: string;
    extra?: Snippet<[Record<string, Json>]>;
    extraHead?: string;
  } = $props();

  let items = $derived((Array.isArray(at(std.merged, path)) ? at(std.merged, path) : []) as Json[]);
  let team = $derived(at(std.team, path) !== undefined);
  const shown = (v: Json | undefined) => (v === null || v === undefined ? "" : String(v));

  function change(i: number, key: string, text: string) {
    const was = isObject(items[i]) ? (items[i] as Record<string, Json>)[key] : null;
    // Empty cells are not kept in the file: a cell with no value yet reads a number as a number.
    set(path, items.map((x, j) => (j === i && isObject(x) ? { ...x, [key]: parse(text, typeof was === "string" ? was : 0) } : x)));
  }
</script>

<div class="scroll" data-std={path.join(".")}>
  <table class="grid lt">
    <thead><tr>{#each cols as [, t] (t)}<th>{t}</th>{/each}{#if extra}<th>{extraHead}</th>{/if}<th></th></tr></thead>
    <tbody>
      {#each items as item, i (i)}
        {@const o = (isObject(item) ? item : {}) as Record<string, Json>}
        <tr>
          {#each cols as [k, , ph] (k)}
            <td><input class="input" value={shown(o[k])} placeholder={ph} onchange={(e) => change(i, k, e.currentTarget.value)} /></td>
          {/each}
          {#if extra}<td class="extra">{@render extra(o)}</td>{/if}
          <td class="acts"><button class="tool-sm" title="Remove" onclick={() => set(path, items.filter((_, j) => j !== i))}><Trash2 size={13} /></button></td>
        </tr>
      {:else}
        <tr><td class="muted" colspan={cols.length + 2}>None.</td></tr>
      {/each}
    </tbody>
  </table>
</div>
<div class="add">
  <button class="btn" onclick={() => set(path, [...items, { ...blank }])}><Plus size={13} /> {addLabel}</button>
  {#if team}<button class="btn ghost" title="Back to the defaults" onclick={() => set(path, null)}><RotateCcw size={13} /> Defaults</button>{/if}
</div>

<style>
  .scroll {
    overflow: auto;
  }
  .lt td .input {
    width: 100%;
    min-width: 64px;
  }
  .extra {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .acts {
    width: 1%;
  }
  .add {
    display: flex;
    gap: 6px;
    margin-top: 6px;
  }
</style>

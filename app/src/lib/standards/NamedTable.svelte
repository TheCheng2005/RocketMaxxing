<script lang="ts">
  import { Plus, RotateCcw, Trash2 } from "@lucide/svelte";
  import { at, isNote, isObject, parse, type Json } from "./std";
  import type { StdData } from "./types";

  // A table whose rows the team names (shear pins by size, harness parts, measured bays): one input per column,
  // a new row by name, and back to the default or remove.
  let {
    std,
    set,
    path,
    head,
    cols,
    adding: placeholder,
  }: {
    std: StdData;
    set: (path: string[], value: Json) => void;
    path: string[];
    /** The name column's title. */
    head: string;
    /** [key, title, placeholder]; key "" for rows that are a single value rather than an object. */
    cols: [string, string, string][];
    adding: string;
  } = $props();

  let rows = $derived(Object.entries((isObject(at(std.merged, path)) ? at(std.merged, path) : {}) as Record<string, Json>).filter(([n]) => !isNote(n)));
  const teamHas = (p: string[]) => at(std.team, p) !== undefined;
  const isDefault = (n: string) => at(std.defaults, [...path, n]) !== undefined;
  const shown = (v: Json | undefined) => (v === null || v === undefined ? "" : String(v));
  let name = $state("");

  function cell(n: string, v: Json, key: string): Json | undefined {
    return key === "" ? v : isObject(v) ? v[key] : key === "value" ? v : undefined;
  }
  function change(n: string, v: Json, key: string, text: string) {
    if (key === "") return set([...path, n], parse(text, v));
    // {"value": "16 GPa"} rows may be written as the bare value: keep the object form when changing them.
    set([...path, n, key], parse(text, isObject(v) ? v[key] : null));
  }
  function add() {
    const n = name.trim();
    if (!n) return;
    const first = cols[0][0];
    set([...path, n], first === "" ? "" : { [first]: null });
    name = "";
  }
</script>

<table class="grid nt" data-std={path.join(".")}>
  <thead><tr><th>{head}</th>{#each cols as [, t] (t)}<th>{t}</th>{/each}<th></th></tr></thead>
  <tbody>
    {#each rows as [n, v] (n)}
      <tr class:team={teamHas([...path, n])}>
        <td class="key">{n}</td>
        {#each cols as [k, , ph] (k)}
          {@const c = cell(n, v, k)}
          <td><input class="input" class:empty={c === null || c === undefined || c === ""} value={shown(c)} placeholder={ph}
            onchange={(e) => change(n, v, k, e.currentTarget.value)} /></td>
        {/each}
        <td class="acts">
          {#if teamHas([...path, n])}
            <button class="tool-sm" title={isDefault(n) ? "Back to the default" : "Remove"} onclick={() => set([...path, n], null)}>
              {#if isDefault(n)}<RotateCcw size={13} />{:else}<Trash2 size={13} />{/if}
            </button>
          {/if}
        </td>
      </tr>
    {/each}
  </tbody>
</table>
<form class="add" onsubmit={(e) => (e.preventDefault(), add())}>
  <input class="input" placeholder={placeholder} bind:value={name} />
  <button class="btn" disabled={!name.trim()}><Plus size={13} /> Add</button>
</form>

<style>
  .nt td .input {
    width: 100%;
    min-width: 80px;
  }
  .nt .input.empty {
    border-style: dashed;
  }
  .key {
    font-weight: 600;
    white-space: nowrap;
  }
  tr.team .key::after {
    content: "●";
    color: var(--select);
    font-size: calc(8px * var(--text));
    margin-left: 5px;
    vertical-align: middle;
    font-weight: 400;
  }
  .acts {
    width: 1%;
  }
  .add {
    display: flex;
    gap: 6px;
    margin-top: 6px;
  }
  .add .input {
    max-width: 240px;
  }
</style>

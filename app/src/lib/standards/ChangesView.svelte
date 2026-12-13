<script lang="ts">
  import { RotateCcw } from "@lucide/svelte";
  import { at, isNote, isObject, type Json } from "./std";
  import type { StdData } from "./types";
  import { label } from "../analysis/text";

  // Changes: every value the team set, beside the default and its source.
  let { std, set }: { std: StdData; set: (path: string[], value: Json) => void } = $props();

  interface Change {
    path: string[];
    yours: Json;
    def: Json | undefined;
    source: string;
  }
  /** The team file's values, flattened; a {value, source} or {strength, source} row is one change. */
  function changes(team: Json, defaults: Json): Change[] {
    const out: Change[] = [];
    const walk = (node: Json, path: string[]) => {
      if (isObject(node)) {
        const src = typeof node.source === "string" ? node.source : "";
        for (const [k, v] of Object.entries(node)) {
          if (isNote(k)) continue;
          if (isObject(v)) walk(v, [...path, k]);
          else out.push({ path: [...path, k], yours: v, def: at(defaults, [...path, k]), source: src });
        }
      }
    };
    walk(team, []);
    return out;
  }
  let rows = $derived(changes(std.team, std.defaults));
  const shown = (v: Json | undefined) => (v === undefined || v === null ? "not set" : Array.isArray(v) ? `${v.length} item${v.length === 1 ? "" : "s"}` : String(v));
  const name = (p: string[]) => p.map((x, i) => (i === 0 ? label(x) : /[A-Z]/.test(x) && !x.includes(" ") ? label(x).toLowerCase() : x)).join(" · ");
</script>

<h2>Changes</h2>
<p class="lead">Values your team changed, with the default and source.</p>

{#if !rows.length}
  <div class="empty"><b>No changes.</b> All values are defaults.</div>
{:else}
  <table class="grid ch">
    <thead><tr><th>Value</th><th>Default</th><th>Yours</th><th>Source</th><th></th></tr></thead>
    <tbody>
      {#each rows as r (r.path.join("."))}
        <tr>
          <td>{name(r.path)}</td>
          <td class="muted num">{shown(r.def)}</td>
          <td class="num"><b>{shown(r.yours)}</b></td>
          <td class="src">{r.source}</td>
          <td class="acts"><button class="tool-sm" title="Back to the default" onclick={() => set(r.path, null)}><RotateCcw size={13} /></button></td>
        </tr>
      {/each}
    </tbody>
  </table>
{/if}

<style>
  h2 {
    font-size: calc(15px * var(--text));
    margin: 0 0 2px;
  }
  .lead {
    margin: 0 0 10px;
    color: var(--ink-2);
  }
  .empty {
    padding: 22px;
    text-align: center;
    background: var(--surface);
    border: 1px dashed var(--line);
    border-radius: var(--radius);
    color: var(--ink-2);
  }
  .ch {
    width: 100%;
  }
  .num {
    white-space: nowrap;
  }
  .src {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
  }
  .acts {
    width: 1%;
  }
</style>

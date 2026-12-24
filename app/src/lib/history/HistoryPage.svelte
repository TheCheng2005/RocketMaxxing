<script lang="ts">
  import { History, ShieldCheck, Pencil, Bot, FolderOpen, Save } from "@lucide/svelte";
  import { untrack } from "svelte";
  import { call } from "../api";
  import { app, act, run, toast, save, checkRules, checkTargets, openBackup } from "../state.svelte";
  import Panel from "../Panel.svelte";
  import { context, pageMenu, copyText, type MenuItem } from "../menu/menu.svelte";

  // The design's history grouped by save (unsaved changes on top), with undo on the edits this session can still
  // take back and each saved version a click away; the team standards' changes beside it.

  interface Event {
    id: string;
    time: string;
    kind: "edit" | "undo" | "redo" | "save" | "open" | "standards";
    by: string;
    design?: string;
    file?: string;
    what: string;
    steps?: number;
    version?: string;
  }
  interface Hist {
    kept: boolean;
    design?: string;
    unsaved?: boolean;
    undoable?: { what: string; when: string }[];
    events: Event[];
  }

  let h = $state<Hist | null>(null);
  let scope = $state<"design" | "all">("design");
  let query = $state("");
  let loading = $state(false);
  let older = $state(false);

  async function load() {
    loading = true;
    try {
      h = await call<Hist>("app_history", { ...(scope === "design" && app.design ? { designId: app.design.designId } : {}), limit: 1000 });
    } catch {
      h = null;
    } finally {
      loading = false;
    }
  }
  $effect(() => {
    void app.revision;
    void scope;
    void app.design?.designId;
    untrack(load);
  });
  let design = $derived(scope === "design" && !!app.design);

  /** Older entries were kept as tool calls: "Change component properties (changes=[{component:Fins,properties:{height:5 in}}])". */
  function words(w: string): string {
    const m = w.match(/component:([^,]+),properties:\{(.*)\}\}\]/);
    if (m) return `${m[1]}: ${m[2].split(",").map((p) => p.replace(":", " ")).join(", ")}`;
    const s = w.match(/^Set (.+?) of (.+) to (.+)$/);
    if (s) return `${s[2]}: ${s[1]} ${s[3]}`;
    return w.replace(/^app_/, "");
  }

  function time(iso: string): string {
    const d = new Date(iso), now = new Date();
    const t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === now.toDateString()) return t;
    return `${d.toLocaleDateString([], { day: "numeric", month: "short", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) })} ${t}`;
  }

  let events = $derived((h?.events ?? []).filter((e) => !query.trim() || `${e.what} ${e.design ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())));

  // Oldest to newest: which edits were undone (and not redone), and which this session can still undo.
  let marks = $derived.by(() => {
    const undone = new Set<string>();
    const applied: Event[] = [];
    let taken: Event[] = [];
    for (const e of [...(h?.events ?? [])].reverse()) {
      if (e.kind === "edit") {
        applied.push(e);
        taken = [];
      } else if (e.kind === "undo" || e.kind === "redo") {
        const n = e.steps ?? e.what.replace(/^(Undid|Redid): /, "").split("; ").length;
        for (let i = 0; i < n; i++) {
          const x = e.kind === "undo" ? applied.pop() : taken.pop();
          if (!x) break;
          if (e.kind === "undo") (undone.add(x.id), taken.push(x));
          else (undone.delete(x.id), applied.push(x));
        }
      }
    }
    // The session's undo list, newest first, matched to the newest edits still in place (an open of the design
    // already open starts no new session, so the list decides, not the journal's opens).
    const steps = new Map<string, number>();
    const list = h?.undoable ?? [];
    let j = 0;
    for (const e of h?.events ?? []) {
      if (j >= list.length) break;
      if (e.kind !== "edit" || undone.has(e.id)) continue;
      if (e.what !== list[j].what) break;
      steps.set(e.id, ++j);
    }
    return { undone, steps };
  });

  // This design's events by save: what changed before each save, newest first; opens folded into one line.
  // Each open loads the file afresh: edits made before an open and never saved were closed without saving.
  interface Group {
    save: Event | null;
    closed?: boolean;
    edits: Event[];
    opens: Event[];
  }
  let groups = $derived.by(() => {
    const out: Group[] = [];
    let cur: Group = { save: null, edits: [], opens: [] };
    let afterOpen = false;
    for (const e of events) {
      if (e.kind === "save") {
        out.push(cur);
        cur = { save: e, edits: [], opens: [] };
        afterOpen = false;
      } else if (e.kind === "open") {
        cur.opens.push(e);
        afterOpen = true;
      } else if (e.kind === "edit") {
        if (afterOpen) {
          out.push(cur);
          cur = { save: null, closed: true, edits: [], opens: [] };
          afterOpen = false;
        }
        cur.edits.push(e);
      }
    }
    out.push(cur);
    // Nothing unsaved: the opens since the last save join that save's group.
    if (!out[0].edits.length && out.length > 1) out[1].opens.unshift(...out.shift()!.opens);
    return out;
  });
  let shownGroups = $derived(older ? groups : groups.slice(0, 12));
  let standards = $derived(events.filter((e) => e.kind === "standards"));

  // Everything: by day, with each design's opens folded.
  let days = $derived.by(() => {
    const out: { day: string; rows: { e: Event; opens: number }[] }[] = [];
    for (const e of events) {
      if (e.kind === "undo" || e.kind === "redo") continue;
      const day = new Date(e.time).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
      if (!out.length || out[out.length - 1].day !== day) out.push({ day, rows: [] });
      const rows = out[out.length - 1].rows, last = rows[rows.length - 1];
      if (e.kind === "open" && last?.e.kind === "open" && last.e.design === e.design) last.opens++;
      else rows.push({ e, opens: 1 });
    }
    return out;
  });

  async function undoTo(steps: number) {
    const r = await act("undo", { steps });
    if (r) toast(steps === 1 ? "Undone" : `Undid ${steps} changes`);
  }
  async function openVersion(e: Event) {
    if (e.version) await openBackup(e.version);
  }
  async function putBack(e: Event, force = false) {
    const ok = await run(() => call("app_history_revert", { id: e.id, ...(force ? { force: true } : {}) }), "History");
    if (ok) {
      toast("Standards put back");
      checkRules();
      checkTargets();
      load();
    }
  }
  const byWho = (by: string) => (by === "you" ? "" : by);

  function eventItems(e: Event): MenuItem[] {
    return [
      e.kind === "standards" ? { label: "Put back", run: () => putBack(e) } : null,
      e.kind === "standards" ? { label: "Put back, with later changes", danger: true, run: () => putBack(e, true) } : null,
      e.version ? { label: "Open this version", run: () => openVersion(e) } : null,
      e.file ? { label: "Copy file path", run: () => copyText(e.file!).then((ok) => ok && toast("Copied")) } : null,
      { label: "Copy", run: () => copyText(`${new Date(e.time).toLocaleString()}  ${e.design ?? "Standards"}: ${words(e.what)}`).then((ok) => ok && toast("Copied")) },
    ].filter(Boolean) as MenuItem[];
  }
  pageMenu(() => [
    { label: "This design", checked: scope === "design", off: !app.design && "No design open", run: () => (scope = "design") },
    { label: "All designs", checked: scope === "all", run: () => (scope = "all") },
    { label: "Refresh", run: load },
  ]);
</script>

{#snippet edit(e: Event)}
  {@const undone = marks.undone.has(e.id)}
  {@const steps = marks.steps.get(e.id)}
  <li class:undone use:context={() => eventItems(e)}>
    <span class="t">{time(e.time)}</span>
    <span class="k">{#if e.by !== "you"}<Bot size={14} />{:else}<Pencil size={13} />{/if}</span>
    <span class="w">{words(e.what)}{#if byWho(e.by)}<span class="by">{byWho(e.by)}</span>{/if}</span>
    {#if undone}<span class="tag">undone</span>
    {:else if steps}
      <button class="btn small" onclick={() => undoTo(steps)} title={steps === 1 ? "Undo" : `Undo this and the ${steps - 1} newer`}>{steps === 1 ? "Undo" : "Undo to here"}</button>
    {/if}
  </li>
{/snippet}

{#snippet opens(list: Event[])}
  {#if list.length}
    <li class="opens"><span class="t"></span><span class="k"><FolderOpen size={13} /></span>
      <span class="w">Opened{list.length > 1 ? ` ${list.length} times` : ""} · {list.map((o) => time(o.time)).join(", ")}</span></li>
  {/if}
{/snippet}

<div class="page" data-tour="history" class:stale={loading}>
  <div class="bar">
    <div class="seg" role="group" aria-label="Whose history">
      <button class:on={scope === "design"} disabled={!app.design} onclick={() => (scope = "design")}>{app.design ? app.design.name : "This design"}</button>
      <button class:on={scope === "all"} onclick={() => (scope = "all")}>All designs</button>
    </div>
    <input class="input search" placeholder="Search" bind:value={query} aria-label="Search the history" />
  </div>

  {#if h && !h.kept}
    <p class="muted pad">History is kept by the desktop app.</p>
  {:else}
    <div class="cols">
      <div class="main">
        {#if design}
          {#each shownGroups as g (g.save?.id ?? (g.closed ? "closed-" + g.edits[0]?.id : "top"))}
            {#if g.closed}
              {@const kept = g.edits.filter((e) => !marks.undone.has(e.id)).length}
              <details class="card closedcard">
                <summary><b>Closed without saving</b><span class="sub">{kept} change{kept === 1 ? "" : "s"} · {time(g.edits[0].time)}</span></summary>
                <ul class="list closed">
                  {#each g.edits as e (e.id)}{@render edit(e)}{/each}
                  {@render opens(g.opens)}
                </ul>
              </details>
            {:else if !g.save}
              {#if g.edits.length || h?.unsaved}
                {@const n = g.edits.filter((e) => !marks.undone.has(e.id)).length}
                <section class="card unsaved">
                  <header>
                    <b>Not saved</b><span class="sub">{n} change{n === 1 ? "" : "s"}</span>
                    <span class="grow"></span>
                    {#if app.design?.canRedo}<button class="btn small" onclick={() => act("redo", {})}>Redo</button>{/if}
                    <button class="btn small primary" onclick={() => save()}><Save size={13} /> Save</button>
                  </header>
                  <ul class="list">
                    {#each g.edits as e (e.id)}{@render edit(e)}{/each}
                    {@render opens(g.opens)}
                    {#if !g.edits.length}<li class="muted"><span class="w">Changes from before this history began.</span></li>{/if}
                  </ul>
                </section>
              {/if}
            {:else}
              <section class="card">
                <header use:context={() => eventItems(g.save!)}>
                  <b>Saved {time(g.save.time)}</b><span class="sub">{g.save.file?.split(/[\\/]/).pop()}{g.save.what !== "Saved" ? ` · ${g.save.what}` : ""}</span>
                  <span class="grow"></span>
                  {#if g.save.version}<button class="btn small" onclick={() => openVersion(g.save!)}>Open this version</button>{/if}
                </header>
                {#if g.edits.length || g.opens.length}
                  <ul class="list">
                    {#each g.edits as e (e.id)}{@render edit(e)}{/each}
                    {@render opens(g.opens)}
                  </ul>
                {/if}
              </section>
            {/if}
          {:else}
            <p class="muted pad">No history yet.</p>
          {/each}
          {#if !older && groups.length > shownGroups.length}
            <button class="more" onclick={() => (older = true)}>Show {groups.length - shownGroups.length} older saves</button>
          {/if}
        {:else}
          {#each days as d (d.day)}
            <section class="card">
              <header><b>{d.day}</b></header>
              <ul class="list">
                {#each d.rows as { e, opens: n } (e.id)}
                  <li use:context={() => eventItems(e)}>
                    <span class="t">{new Date(e.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                    <span class="k">
                      {#if e.kind === "save"}<Save size={13} />{:else if e.kind === "open"}<FolderOpen size={13} />{:else if e.kind === "standards"}<ShieldCheck size={13} />{:else}<Pencil size={13} />{/if}
                    </span>
                    <span class="w"><b>{e.design ?? "Standards"}</b> {e.kind === "open" ? `Opened${n > 1 ? ` ${n} times` : ""}` : words(e.what)}</span>
                  </li>
                {/each}
              </ul>
            </section>
          {:else}
            <p class="muted pad">No history yet.</p>
          {/each}
        {/if}
      </div>

      {#if design}
        <div class="side">
          <Panel id="history.standards" icon={ShieldCheck} title="Team standards">
            {#if standards.length}
              <ul class="list">
                {#each standards as e (e.id)}
                  <li use:context={() => eventItems(e)}>
                    <span class="t">{time(e.time)}</span>
                    <span class="w">{e.what}</span>
                    <button class="btn small" onclick={() => putBack(e)}>Put back</button>
                  </li>
                {/each}
              </ul>
            {:else}
              <p class="muted pad">No changes.</p>
            {/if}
          </Panel>
        </div>
      {/if}
    </div>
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
  .page.stale {
    opacity: 0.75;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }
  .search {
    margin-left: auto;
    width: 220px;
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(280px, 380px);
    gap: var(--gap);
    align-items: start;
  }
  @media (max-width: 1000px) {
    .cols {
      grid-template-columns: 1fr;
    }
  }
  .main {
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
  .card.unsaved {
    box-shadow: inset 3px 0 0 var(--warn);
  }
  header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 14px;
    border-bottom: 1px solid var(--line);
  }
  .card:not(.unsaved) header {
    background: var(--surface-2);
    border-radius: var(--radius) var(--radius) 0 0;
  }
  .card > header:last-child {
    border-bottom: 0;
    border-radius: var(--radius);
  }
  .sub {
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .grow {
    flex: 1;
  }
  .pad {
    margin: 0;
    padding: 12px 14px;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .list li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: calc(var(--cell-y) * 0.7) 14px;
    border-bottom: 1px solid var(--line);
  }
  .list li:last-child {
    border-bottom: 0;
  }
  .t {
    flex: none;
    min-width: 4.4em;
    white-space: nowrap;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }
  .k {
    flex: none;
    display: inline-flex;
    color: var(--select);
  }
  .w {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .by {
    margin-left: 6px;
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
  }
  .closedcard summary {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 14px;
    cursor: pointer;
    color: var(--ink-2);
    list-style: none;
  }
  .closedcard summary::-webkit-details-marker {
    display: none;
  }
  .closedcard summary::before {
    content: "▸";
    color: var(--ink-3);
  }
  .closedcard[open] summary::before {
    content: "▾";
  }
  .closedcard[open] summary {
    border-bottom: 1px solid var(--line);
  }
  .closed li .w {
    color: var(--ink-3);
  }
  li.undone .w {
    color: var(--ink-3);
    text-decoration: line-through;
  }
  li.opens,
  li.opens .k {
    color: var(--ink-3);
    font-size: calc(12.5px * var(--text));
  }
  .tag {
    flex: none;
    font-size: calc(11px * var(--text));
    color: var(--ink-3);
    background: var(--surface-2);
    border-radius: 4px;
    padding: 0 6px;
  }
  .btn.small {
    height: calc(24px * var(--text));
    padding: 0 8px;
    font-size: calc(12px * var(--text));
    flex: none;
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
    padding: 3px 12px;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
    max-width: 18em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .seg button:first-child {
    border-left: 0;
  }
  .seg button.on {
    background: var(--select-soft);
    color: var(--ink);
    font-weight: 600;
  }
  .more {
    align-self: flex-start;
    border: 0;
    background: none;
    color: var(--select);
    text-decoration: underline;
    cursor: pointer;
    font-size: calc(12.5px * var(--text));
  }
  .side {
    min-width: 0;
  }
</style>

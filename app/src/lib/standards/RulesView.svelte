<script lang="ts">
  import { app, checkRules } from "../state.svelte";
  import { status } from "../analysis/text";
  import { plain } from "../issues/explain";

  // Rules: every limit the rule set puts on this design, its reference and this design's result; then what the
  // rules ask for that only the team can check, as a checklist kept on this computer.
  let filter = $state<"all" | "issues" | "hand">("all");
  let c = $derived(app.checks && app.checks.designId === app.design?.designId ? app.checks : null);
  const signs = (t: string) => plain(t).replace(/>=/g, "≥").replace(/<=/g, "≤");

  const GROUPS: [string, RegExp][] = [
    ["Launch", /launch angle|rail|thrust|wind|launch site/i],
    ["Stability", /stability|damping|length-to-diameter|static margin|mach|model/i],
    ["Recovery", /descent|deploy|dual-event|recovery|dress rehearsal|pop test/i],
    ["Structures", /flutter|rail button|structure|fin /i],
    ["Electronics", /avionics|electronics|power supply|altimeter|rf|battery/i],
  ];
  let groups = $derived.by(() => {
    const out = new Map<string, NonNullable<typeof c>["checks"]>();
    for (const x of c?.checks ?? []) {
      const s = status(x.status) || "info";
      if (filter === "issues" && s !== "fail" && s !== "warn") continue;
      const g = GROUPS.find(([, re]) => re.test(x.item))?.[0] ?? "Other";
      out.set(g, [...(out.get(g) ?? []), x]);
    }
    return [...GROUPS.map(([g]) => g), "Other"].filter((g) => out.get(g)?.length).map((g) => [g, out.get(g)!] as const);
  });

  // The hand checklist, ticked per rule set on this computer.
  const KEY = "rm.handChecks";
  let ticked = $state<Record<string, boolean>>(read());
  function read(): Record<string, boolean> {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? "{}");
    } catch {
      return {};
    }
  }
  function tick(item: string, on: boolean) {
    ticked = { ...ticked, [item]: on };
    try {
      localStorage.setItem(KEY, JSON.stringify(ticked));
    } catch {
      /* kept for this session only */
    }
  }
  let manual = $derived(c?.manualChecks ?? []);
  let done = $derived(manual.filter((m) => ticked[m]).length);
</script>

<h2>Rules</h2>
<p class="lead">{c?.ruleSet ?? "The rule set"}: limits, references and this design's result.</p>

<div class="tools">
  <div class="seg">
    <button class:on={filter === "all"} onclick={() => (filter = "all")}>All</button>
    <button class:on={filter === "issues"} onclick={() => (filter = "issues")}>Warnings and failures</button>
    <button class:on={filter === "hand"} onclick={() => (filter = "hand")}>By hand ({done}/{manual.length})</button>
  </div>
  <span class="grow"></span>
  <button class="btn" onclick={() => checkRules()} disabled={!app.design || app.checking}>{app.checking ? "Checking…" : "Check again"}</button>
</div>

{#if !app.design}
  <p class="muted">Open a design to see its results.</p>
{:else if c?.error}
  <p class="muted">{c.error}</p>
{:else if filter !== "hand"}
  {#each groups as [g, rows] (g)}
    <h3>{g}</h3>
    <table class="grid rules">
      <thead><tr><th class="w1">Rule</th><th class="w2">Limit</th><th class="w3">This design</th><th>Reference</th></tr></thead>
      <tbody>
        {#each rows ?? [] as x (x.item)}
          {@const s = status(x.status) || "info"}
          <tr>
            <td>{signs(x.item)}</td>
            <td>{x.requirement ? signs(x.requirement) : ""}</td>
            <td><span class="st {s}">{s.toUpperCase()}</span> {x.value ? signs(x.value) : ""}</td>
            <td class="ref">{x.ref ?? ""}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <p class="muted">{c ? "Nothing to show." : "Checking…"}</p>
  {/each}
{/if}

{#if filter !== "issues" && manual.length}
  <h3>By hand</h3>
  <ul class="hand">
    {#each manual as item (item)}
      <li><label><input type="checkbox" checked={!!ticked[item]} onchange={(e) => tick(item, e.currentTarget.checked)} /> <span>{item}</span></label></li>
    {/each}
  </ul>
{/if}

<style>
  h2 {
    font-size: calc(15px * var(--text));
    margin: 0 0 2px;
  }
  h3 {
    font-size: calc(13px * var(--text));
    color: var(--ink-2);
    margin: 16px 0 6px;
  }
  .lead {
    margin: 0 0 10px;
    color: var(--ink-2);
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .grow {
    flex: 1;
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
  }
  .seg button:first-child {
    border-left: 0;
  }
  .seg button.on {
    background: var(--select-soft);
    color: var(--ink);
    font-weight: 600;
  }
  .rules {
    width: 100%;
    table-layout: fixed;
  }
  .w1 {
    width: 26%;
  }
  .w2 {
    width: 32%;
  }
  .w3 {
    width: 26%;
  }
  .rules td {
    vertical-align: top;
    overflow-wrap: anywhere;
  }
  .ref {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
  }
  .st {
    display: inline-block;
    min-width: 40px;
    text-align: center;
    font-size: calc(10.5px * var(--text));
    font-weight: 600;
    padding: 0 5px;
    border-radius: 4px;
    background: var(--surface-2);
    color: var(--ink-3);
  }
  .st.pass {
    background: var(--good-soft, #e3f4ea);
    color: var(--good, #1f8a4c);
  }
  .st.warn {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .st.fail {
    background: var(--bad-soft);
    color: var(--bad);
  }
  .hand {
    list-style: none;
    margin: 0;
    padding: 0;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .hand li {
    padding: 6px 12px;
    border-bottom: 1px solid var(--line);
    font-size: calc(12.5px * var(--text));
  }
  .hand li:last-child {
    border-bottom: 0;
  }
  .hand label {
    display: flex;
    gap: 8px;
    align-items: flex-start;
  }
</style>

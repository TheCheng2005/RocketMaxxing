<script lang="ts">
  import { ChevronDown, ChevronRight, ChevronUp, X, RefreshCw, Bot } from "@lucide/svelte";
  import Splitter from "../Splitter.svelte";
  import RocketLoader from "../RocketLoader.svelte";
  import { isOpen, toggle, sizeOf } from "../panels.svelte";
  import { app, checkRules, select, toast, type Check, type Page } from "../state.svelte";
  import { status } from "../analysis/text";
  import { plain, explain } from "../issues/explain";
  import { analysis } from "../analysis/store.svelte";
  import { context, copyText, type MenuItem } from "../menu/menu.svelte";
  import { assistant, send, who } from "../assistant/assistant.svelte";
  import { RULE_HELP } from "../guide/content";
  import { targetNav } from "../targets/nav.svelte";

  // Rules: every limit the rule set puts on this design as one table, and a row's details beside it (or over it in a
  // narrow window); then what the rules ask for that only the team can check, as a checklist kept on this computer.
  type Level = "fail" | "warn" | "info" | "pass";
  type Row = Check & { key: string; s: Level; group: string };
  type Filter = "all" | "issues" | "hand";
  /** Opens another section of the Standards page ("setup"). */
  let { go: goSection }: { go: (section: string) => void } = $props();

  let filter = $state<Filter>("all");
  let selKey = $state<string | null>(null);
  let winEl = $state<HTMLDivElement>();
  let detailEl = $state<HTMLElement>();

  let c = $derived(app.checks && app.checks.designId === app.design?.designId ? app.checks : null);
  let failed = $derived(c?.error ? explain({ kind: "input", severity: "error", text: c.error }) : null);
  const signs = (t: string) => plain(t).replace(/>=/g, "≥").replace(/<=/g, "≤");
  /** The first reference ("R10.2.2" of "R10.2.2, R3.1.2; DTEG 2026 Supplement 4.1 (...)"), for the table. */
  const shortRef = (ref: string) => ref.split(/[,;(]/)[0].trim();

  const GROUPS: [string, RegExp][] = [
    ["Launch", /launch angle|rail departure|thrust|launch site|models' range/i],
    ["Stability", /stability|damping|length-to-diameter|static margin/i],
    ["Structures and speed", /flutter|rail button|mach|structure|fin /i],
    ["Recovery", /descent|deploy|dual-event|recovery|dress rehearsal|pop test/i],
    ["Electronics", /avionics|electronics|power supply|altimeter|rf|battery/i],
  ];
  const ORDER = [...GROUPS.map(([g]) => g), "Other"];
  let rows = $derived<Row[]>((c?.checks ?? []).map((x, i) => ({
    ...x, key: `${i}:${x.item}`, s: (status(x.status) || "info") as Level,
    item: signs(x.item), requirement: x.requirement ? signs(x.requirement) : x.requirement, value: x.value ? signs(x.value) : x.value,
    group: GROUPS.find(([, re]) => re.test(x.item))?.[0] ?? "Other",
  })));
  let counts = $derived.by(() => {
    const n: Record<Level, number> = { fail: 0, warn: 0, info: 0, pass: 0 };
    for (const r of rows) n[r.s]++;
    return n;
  });
  let grouped = $derived(ORDER.map((g) => ({ g, rows: rows.filter((r) => r.group === g && (filter !== "issues" || r.s === "fail" || r.s === "warn")) })).filter((x) => x.rows.length));
  let order = $derived(grouped.flatMap((x) => (isOpen("rules.group." + x.g) ? x.rows : [])));

  // The hand checklist, ticked per item on this computer.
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
  let manual = $derived((c?.manualChecks ?? []).map((m) => signs(m)));
  let done = $derived(manual.filter((m) => ticked[m]).length);

  // The selected row: a rule ("0:Rail departure velocity") or a hand check ("hand:<text>").
  let sel = $derived(selKey && !selKey.startsWith("hand:") ? rows.find((r) => r.key === selKey) ?? null : null);
  let selHand = $derived(selKey?.startsWith("hand:") ? selKey.slice(5) : null);
  let list = $derived<string[]>(filter === "hand" ? manual.map((m) => "hand:" + m) : order.map((r) => r.key));
  let pos = $derived(list.indexOf(selKey ?? ""));
  function openRow(key: string) {
    selKey = selKey === key ? null : key;
  }
  function step(d: 1 | -1) {
    if (!list.length) return;
    selKey = list[Math.max(0, Math.min(list.length - 1, pos < 0 ? 0 : pos + d))];
    queueMicrotask(() => document.querySelector(`.rules-win tr[data-key="${CSS.escape(selKey!)}"]`)?.scrollIntoView({ block: "nearest" }));
  }
  function keys(e: KeyboardEvent) {
    if (app.page !== "standards" || !selKey || e.defaultPrevented) return;
    if ((e.target as HTMLElement).closest("input, textarea, select, [contenteditable], .modal, .menu")) return;
    if (e.key === "Escape") {
      selKey = null;
      e.preventDefault();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      step(e.key === "ArrowDown" ? 1 : -1);
      e.preventDefault();
    }
  }
  function setFilter(f: Filter) {
    filter = f;
    if (selKey && !(f === "hand" ? selKey.startsWith("hand:") : !selKey.startsWith("hand:"))) selKey = null;
  }

  // ---- Where a row leads
  const PAGES: Record<string, string> = { flights: "Flights", motors: "Motors", standards: "Set up", design: "Design" };
  function whereTo(about?: string): string | null {
    if (!about) return null;
    const i = about.indexOf(":"), kind = about.slice(0, i), what = about.slice(i + 1);
    if (kind === "part") return "Design page: the part";
    if (kind === "page") return what === "standards" ? "Standards › Set up" : `${PAGES[what] ?? what} page`;
    if (kind === "analysis") return "Analysis";
    return null;
  }
  function actionLabel(about: string): string {
    const i = about.indexOf(":"), kind = about.slice(0, i), what = about.slice(i + 1);
    if (kind === "part") return "Show the part";
    if (kind === "page") return what === "standards" ? "Open Set up" : `Open ${PAGES[what] ?? what}`;
    return "Open the analysis";
  }
  function go(about: string) {
    const i = about.indexOf(":"), kind = about.slice(0, i), what = about.slice(i + 1);
    if (kind === "part") {
      app.page = "design";
      select(what);
    } else if (kind === "page") {
      if (what === "standards") goSection("setup");
      else app.page = what as Page;
    } else if (kind === "analysis") {
      analysis.selected = what;
      app.page = "analysis";
    }
  }
  const help = (r: Row) => RULE_HELP.find((h) => h.re.test(r.item));
  function toTarget(id: string) {
    targetNav.id = id;
    app.page = "targets";
  }
  const TARGET_NAME: Record<string, string> = { railExitVelocity: "Rail exit speed", thrustToWeight: "Thrust to weight", minStability: "Lowest stability",
    maxStability: "Highest stability", flutterMargin: "Fin flutter margin", maxMach: "Top Mach number", drogueDescentRate: "Drogue descent rate", mainDescentRate: "Main descent rate" };
  const WORD: Record<Level, string> = { fail: "Fail", warn: "Warn", info: "Info", pass: "Pass" };

  // ---- The assistant and the menus
  let canAsk = $derived(!!assistant.settings?.enabled);
  const line = (x: Row) => `${x.status}  ${x.item}${x.value ? ": " + x.value : ""}${x.requirement ? " (" + x.requirement + ")" : ""}${x.ref ? " [" + x.ref + "]" : ""}`;
  function ask(r: Row) {
    if (!canAsk) {
      assistant.open = true;
      return;
    }
    send(r.s === "fail" || r.s === "warn"
      ? `The rule check says ${WORD[r.s].toLowerCase()} on "${r.item}": ${r.value ?? ""} (limit: ${r.requirement ?? ""}${r.ref ? ", " + r.ref : ""}). What would fix it, smallest change first, with numbers? Do not change the design yet.`
      : `Explain the rule check's "${r.item}" on this design: ${r.value ?? ""} against ${r.requirement ?? ""}${r.ref ? " (" + r.ref + ")" : ""}.`, true);
  }
  function rowItems(r: Row): MenuItem[] {
    return [
      { header: r.item },
      r.about ? { label: actionLabel(r.about), run: () => go(r.about!) } : null,
      help(r)?.target ? { label: "Same number on Targets", run: () => toTarget(help(r)!.target!) } : null,
      { label: r.s === "fail" || r.s === "warn" ? `Ask ${who()} how to fix it` : `Ask ${who()} about it`, run: () => ask(r) },
      { label: "Copy this line", run: () => copyText(line(r)).then((ok) => ok && toast("Copied")) },
      "-",
      { label: "Copy all results", off: !rows.length && "No results yet", run: () => copyText([c?.ruleSet ?? "", ...rows.map(line), ...(manual.length ? ["", "To check by hand:", ...manual.map((m) => `- [${ticked[m] ? "x" : " "}] ${m}`)] : [])].join("\n")).then((ok) => ok && toast("Copied the rule check")) },
      { label: "Check again", run: () => checkRules() },
    ].filter(Boolean) as MenuItem[];
  }
</script>

<svelte:window onkeydown={keys} />

<div class="win rules-win" bind:this={winEl}>
  <header class="bar">
    <b>Rules</b>
    <span class="rs" title={c?.ruleSet}>{c?.ruleSet ?? ""}</span>
    <span class="sum">
      {#if app.checking}<RocketLoader size="tiny" />{/if}
      {#if c?.checks}
        <span><i class="dot fail"></i><b>{counts.fail}</b> fail</span>
        <span><i class="dot warn"></i><b>{counts.warn}</b> warn</span>
        <span><i class="dot pass"></i><b>{counts.pass}</b> pass</span>
        <span class="info"><i class="dot"></i><b>{counts.info}</b> info</span>
      {/if}
    </span>
  </header>

  <div class="panes">
    <section class="tbl" class:stale={app.checking} aria-label="Rules">
      <div class="tools">
        <div class="seg" role="tablist" aria-label="Show">
          <button role="tab" aria-selected={filter === "all"} class:on={filter === "all"} onclick={() => setFilter("all")}><span class="l">All</span> {rows.length}</button>
          <button role="tab" aria-selected={filter === "issues"} class:on={filter === "issues"} onclick={() => setFilter("issues")}><span class="l"><span class="long">Warnings and failures</span><span class="short">Issues</span></span> {counts.fail + counts.warn}</button>
          <button role="tab" aria-selected={filter === "hand"} class:on={filter === "hand"} onclick={() => setFilter("hand")}><span class="l"><span class="long">By hand</span><span class="short">Hand</span></span> {done}/{manual.length}</button>
        </div>
        <span class="grow"></span>
        <button class="btn" title="Check again" onclick={() => checkRules()} disabled={!app.design || app.checking}><RefreshCw size={14} /><span class="lbl">Check again</span></button>
      </div>

      <div class="scroll">
        {#if !app.design}
          <p class="empty">Open a design to see its results.</p>
        {:else if failed}
          <div class="empty"><b>Not checked.</b> {failed.text}</div>
        {:else if !c}
          <RocketLoader text="Checking the rules" />
        {:else if filter === "hand"}
          <table>
            <thead><tr><th class="c-dot"></th><th class="q">To check by hand</th><th class="c-chev"></th></tr></thead>
            <tbody>
              {#each manual as m (m)}
                <tr class="row" class:sel={selKey === "hand:" + m} data-key={"hand:" + m} tabindex="0" onclick={() => openRow("hand:" + m)}
                  onkeydown={(e) => (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && (e.preventDefault(), openRow("hand:" + m))}>
                  <td class="c-dot"><input type="checkbox" checked={!!ticked[m]} aria-label="Done" onclick={(e) => e.stopPropagation()} onchange={(e) => tick(m, e.currentTarget.checked)} /></td>
                  <td class="q" class:done={ticked[m]}>{m}</td>
                  <td class="c-chev"><ChevronRight size={14} /></td>
                </tr>
              {/each}
            </tbody>
          </table>
          <p class="foot">Ticks are kept on this computer.</p>
        {:else if !grouped.length}
          <p class="empty">{filter === "issues" ? "No warnings or failures." : "Nothing to show."}</p>
        {:else}
          <table>
            <thead>
              <tr>
                <th class="c-dot"></th>
                <th class="q">Rule</th>
                <th class="c-val">This design</th>
                <th class="c-lim">Limit</th>
                <th class="c-ref">Reference</th>
                <th class="c-st">Status</th>
                <th class="c-chev"></th>
              </tr>
            </thead>
            {#each grouped as x (x.g)}
              {@const gOpen = isOpen("rules.group." + x.g)}
              <tbody>
                <tr class="gh">
                  <td colspan="7">
                    <button onclick={() => toggle("rules.group." + x.g)} aria-expanded={gOpen}>
                      <span class="chev" class:shut={!gOpen}><ChevronDown size={13} /></span>{x.g}
                      {#if !gOpen}<span class="gc">{x.rows.length}</span>{/if}
                    </button>
                  </td>
                </tr>
                {#if gOpen}
                  {#each x.rows as r (r.key)}
                    <tr class="row {r.s}" class:sel={selKey === r.key} data-key={r.key} tabindex="0" aria-selected={selKey === r.key}
                      onclick={() => openRow(r.key)} onkeydown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), openRow(r.key))}
                      use:context={() => rowItems(r)}>
                      <td class="c-dot"><i class="dot {r.s === 'info' ? '' : r.s}" title={WORD[r.s]}></i></td>
                      <td class="q" title={r.item}>{r.item}</td>
                      <td class="c-val" title={r.value}><div class="cut v">{r.value ?? ""}</div></td>
                      <td class="c-lim" title={r.requirement}><div class="cut lim">{r.requirement ?? ""}</div></td>
                      <td class="c-ref">{#if r.ref}<span class="src" title={r.ref}>{shortRef(r.ref)}</span>{:else}<span class="muted">—</span>{/if}</td>
                      <td class="c-st"><span class="st {r.s}">{WORD[r.s]}</span></td>
                      <td class="c-chev"><ChevronRight size={14} /></td>
                    </tr>
                  {/each}
                {/if}
              </tbody>
            {/each}
          </table>
          <p class="foot">Checked against the active simulation after each edit. Rows with a number are also on the <button class="link" onclick={() => (app.page = "targets")}>Targets</button> page, with the team's own limits.</p>
        {/if}
      </div>
    </section>

    {#if sel || selHand}
      <Splitter id="rules.detail.w" grow={-1} min={320} max={() => (winEl?.getBoundingClientRect().width ?? 1100) - 420} hideBelow={1100}
        label="the details" measure={() => detailEl?.getBoundingClientRect().width ?? 400} />
      <aside class="detail" bind:this={detailEl} style:--dw={sizeOf("rules.detail.w") ? `${sizeOf("rules.detail.w")}px` : null} aria-label="Rule details">
        <div class="dh">
          {#if sel}<i class="dot {sel.s === 'info' ? '' : sel.s}"></i>{/if}
          <span class="pos">{pos + 1} of {list.length}</span><span class="grow"></span>
          <button class="ib" title="Previous (↑)" aria-label="Previous" disabled={pos <= 0} onclick={() => step(-1)}><ChevronUp size={15} /></button>
          <button class="ib" title="Next (↓)" aria-label="Next" disabled={pos >= list.length - 1} onclick={() => step(1)}><ChevronDown size={15} /></button>
          <button class="ib" title="Close (Esc)" aria-label="Close" onclick={() => (selKey = null)}><X size={15} /></button>
        </div>
        {#if sel}
          {@const h = help(sel)}
          <div class="db">
            <div class="kicker">{sel.group}</div>
            <div class="ttl"><h2>{sel.item}</h2><span class="st {sel.s}">{WORD[sel.s]}</span></div>
            {#if sel.value}<div class="big" class:long={sel.value.length > 28}>{sel.value}</div>{/if}
            <dl class="facts">
              <div class="wide"><dt>Limit</dt><dd>{sel.requirement || "—"}</dd></div>
              <div class="wide"><dt>Reference</dt><dd>{sel.ref || "—"}</dd></div>
              <div><dt>Where to change it</dt><dd>{whereTo(sel.about) ?? "—"}</dd></div>
              <div><dt>Same number on Targets</dt><dd>{#if h?.target}<button class="link" onclick={() => toTarget(h.target!)}>{TARGET_NAME[h.target]}</button>{:else}—{/if}</dd></div>
            </dl>
            {#if h}
              <h3>Why it matters</h3>
              <p class="t">{h.why}</p>
              <h3>What changes it</h3>
              <p class="t">{h.changes}</p>
            {/if}
          </div>
          <div class="acts">
            {#if sel.about}<button class="btn" class:primary={sel.s === "fail" || sel.s === "warn"} onclick={() => go(sel.about!)}>{actionLabel(sel.about)}</button>{/if}
            <button class="btn" onclick={() => ask(sel)}><Bot size={14} />Ask {canAsk ? who() : "the assistant"}</button>
            <span class="grow"></span>
            <button class="link" onclick={() => copyText(line(sel)).then((ok) => ok && toast("Copied"))}>Copy</button>
          </div>
        {:else if selHand}
          <div class="db">
            <div class="kicker">To check by hand</div>
            <p class="hand">{selHand}</p>
            <label class="tick"><input type="checkbox" checked={!!ticked[selHand]} onchange={(e) => tick(selHand!, e.currentTarget.checked)} /> Checked</label>
            <p class="t muted">No simulation can show this one: the team checks it on the rocket or in its documents. Ticks are kept on this computer.</p>
          </div>
        {/if}
      </aside>
    {/if}
  </div>
</div>

<style>
  /* One window: a title strip, then the table and the details as panes split by a line. */
  .win {
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg, 8px);
    overflow: hidden;
    container: win / inline-size;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 6px 14px;
    flex-wrap: wrap;
    padding: 6px 12px;
    min-height: 38px;
    box-sizing: border-box;
    background: var(--surface-2);
    border-bottom: 1px solid var(--line);
  }
  .rs {
    flex: 1 1 120px;
    min-width: 0;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sum {
    display: flex;
    align-items: center;
    gap: 14px;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
    white-space: nowrap;
  }
  .sum b {
    color: var(--ink);
    font-weight: 600;
  }
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-right: 6px;
    vertical-align: 1px;
    box-shadow: inset 0 0 0 1.5px var(--line-strong, var(--line));
  }
  .dot.fail {
    background: var(--bad);
    box-shadow: none;
  }
  .dot.warn {
    background: var(--warn);
    box-shadow: none;
  }
  .dot.pass {
    background: var(--good);
    box-shadow: none;
  }
  .panes {
    flex: 1;
    min-height: 0;
    display: flex;
    position: relative;
  }
  .panes :global(.splitter.x) {
    margin: 0 calc(-0.5 * var(--gap));
  }
  .tbl {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    container: rtbl / inline-size;
  }
  .tbl.stale .scroll {
    opacity: 0.75;
  }
  .tools {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 41px;
    box-sizing: border-box;
    padding: 8px 10px;
    border-bottom: 1px solid var(--line);
  }
  .grow {
    flex: 1;
  }
  .seg {
    display: inline-flex;
    border: 1px solid var(--line);
    border-radius: 6px;
    overflow: hidden;
    flex: none;
  }
  .seg button {
    border: 0;
    background: transparent;
    padding: 3px 10px;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
    white-space: nowrap;
  }
  .seg button + button {
    border-left: 1px solid var(--line);
  }
  .seg button.on {
    background: var(--surface-3);
    color: var(--ink);
    font-weight: 600;
  }
  .short {
    display: none;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }
  .btn.primary {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--surface);
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--surface-2);
    text-align: left;
    font-size: calc(11.5px * var(--text));
    font-weight: 600;
    color: var(--ink-3);
    padding: 6px 10px;
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
  }
  td {
    padding: 7px 10px;
    border-bottom: 1px solid var(--surface-3);
    white-space: nowrap;
    vertical-align: middle;
  }
  /* The rule's name takes what the other columns leave and is cut short rather than push them out. */
  .q {
    width: 100%;
    max-width: 0;
    min-width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 500;
  }
  .q.done {
    color: var(--ink-3);
    text-decoration: line-through;
  }
  .cut {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .cut.v {
    max-width: 22cqw;
    font-variant-numeric: tabular-nums;
  }
  .cut.lim {
    max-width: 24cqw;
    color: var(--ink-2);
  }
  .c-dot {
    width: 18px;
    padding-right: 0;
  }
  .c-chev {
    width: 18px;
    padding-left: 0;
    color: var(--ink-3);
  }
  .src {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-2);
    background: var(--surface-2);
    border: 1px solid var(--surface-3);
    border-radius: 4px;
    padding: 0 5px;
    display: inline-block;
    max-width: 120px;
    overflow: hidden;
    text-overflow: ellipsis;
    vertical-align: middle;
  }
  .muted {
    color: var(--ink-3);
  }
  .st {
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .st.fail {
    color: var(--bad);
    font-weight: 600;
  }
  .st.warn {
    color: var(--warn);
    font-weight: 600;
  }
  tr.row {
    cursor: pointer;
  }
  tr.row:hover td {
    background: var(--surface-2);
  }
  tr.row:focus-visible {
    outline: 2px solid var(--select);
    outline-offset: -2px;
  }
  tr.row.sel td {
    background: var(--select-soft);
  }
  tr.row.sel td:first-child {
    box-shadow: inset 3px 0 0 var(--select);
  }
  tr.gh td {
    padding: 0;
    background: var(--surface-2);
  }
  tr.gh button {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    border: 0;
    background: transparent;
    padding: 5px 10px;
    text-align: left;
    font-size: calc(11.5px * var(--text));
    font-weight: 600;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--ink-3);
  }
  .chev {
    display: inline-grid;
    transition: transform 0.12s;
  }
  .chev.shut {
    transform: rotate(-90deg);
  }
  .gc {
    font-weight: 400;
    text-transform: none;
  }
  .foot {
    margin: 8px 12px 12px;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
  }
  .empty {
    padding: 14px;
    color: var(--ink-2);
  }
  .link {
    border: 0;
    padding: 0;
    background: none;
    font: inherit;
    color: var(--select);
    text-decoration: underline;
    cursor: pointer;
  }

  /* Columns drop as the table narrows: the status word (the dot carries it), the reference, the limit, the value. */
  @container rtbl (max-width: 820px) {
    .c-st,
    .c-chev {
      display: none;
    }
  }
  @container rtbl (max-width: 680px) {
    .c-ref {
      display: none;
    }
    .seg .long {
      display: none;
    }
    .seg .short {
      display: inline;
    }
    .cut.v {
      max-width: 30cqw;
    }
  }
  @container rtbl (max-width: 540px) {
    .c-lim,
    .tools .lbl {
      display: none;
    }
  }
  @container rtbl (max-width: 400px) {
    .c-val,
    .seg .l {
      display: none;
    }
  }

  .detail {
    flex: none;
    width: var(--dw, 400px);
    max-width: calc(100% - 420px);
    min-width: 300px;
    display: flex;
    flex-direction: column;
    border-left: 1px solid var(--line);
    background: var(--surface);
    overflow: hidden;
  }
  /* A narrow window: the details open over the table instead of squeezing it. */
  @container win (max-width: 820px) {
    .detail {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 5;
      width: min(var(--dw, 400px), calc(100% - 120px));
      max-width: none;
      min-width: 0;
      box-shadow: -8px 0 24px rgba(0, 0, 0, 0.14);
    }
  }
  .dh {
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 41px;
    box-sizing: border-box;
    padding: 7px 10px;
    border-bottom: 1px solid var(--line);
  }
  .pos {
    font-size: calc(12.5px * var(--text));
    font-weight: 600;
  }
  .ib {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: transparent;
    color: var(--ink-2);
  }
  .ib:hover:not(:disabled) {
    background: var(--surface-3);
    color: var(--ink);
  }
  .ib:disabled {
    opacity: 0.4;
  }
  .db {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 14px 16px;
  }
  .kicker {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .ttl {
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 4px 10px;
    margin-top: 2px;
  }
  .ttl h2 {
    margin: 0;
    font-size: calc(16px * var(--text));
    font-weight: 600;
  }
  .big {
    margin-top: 8px;
    font-size: calc(24px * var(--text));
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .big.long {
    font-size: calc(14px * var(--text));
    font-weight: 500;
    line-height: 1.45;
  }
  .facts {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin: 14px 0 0;
    border: 1px solid var(--surface-3);
    border-radius: 8px;
  }
  .facts div {
    padding: 8px 10px;
    min-width: 0;
    border-bottom: 1px solid var(--surface-3);
  }
  .facts div.wide {
    grid-column: 1 / -1;
  }
  .facts div:not(.wide):nth-of-type(3) {
    border-right: 1px solid var(--surface-3);
  }
  .facts div:nth-last-child(-n + 2) {
    border-bottom: 0;
  }
  .facts dt {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
  }
  .facts dd {
    margin: 1px 0 0;
    font-size: calc(12.5px * var(--text));
    overflow-wrap: anywhere;
  }
  h3 {
    margin: 16px 0 6px;
    font-size: calc(12.5px * var(--text));
    font-weight: 600;
  }
  .t {
    margin: 0;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .hand {
    margin: 6px 0 12px;
    font-size: calc(14px * var(--text));
    line-height: 1.45;
  }
  .tick {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
    font-weight: 600;
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 10px 16px;
    border-top: 1px solid var(--surface-3);
  }
</style>

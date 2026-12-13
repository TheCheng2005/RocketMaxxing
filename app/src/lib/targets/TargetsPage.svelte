<script lang="ts">
  import { untrack } from "svelte";
  import { ChevronDown, ChevronRight, ChevronUp, X, RefreshCw, Bot, Download } from "@lucide/svelte";
  import Splitter from "../Splitter.svelte";
  import RocketLoader from "../RocketLoader.svelte";
  import { isOpen, toggle, sizeOf } from "../panels.svelte";
  import { app, checkTargets, setTargets, toast, type Target } from "../state.svelte";
  import { editNum, fmt, num, readNum, toShown, unitOf, pretty, type Dim } from "../units.svelte";
  import { plain, explain } from "../issues/explain";
  import { context, pageMenu, copyText, type MenuItem } from "../menu/menu.svelte";
  import { analysis } from "../analysis/store.svelte";
  import { assistant, send, who } from "../assistant/assistant.svelte";
  import { call } from "../api";
  import { TARGET_HELP } from "../guide/content";
  import { stdNav } from "../standards/nav.svelte";
  import { targetNav } from "./nav.svelte";

  // Every number of the flight against the team's targets and the competition's limits, as one table. A row opens its
  // details beside the table (or over it on a narrow window); the table drops its less needed columns as it narrows.

  const GROUPS: { id: string; title: string; ids: string[] }[] = [
    { id: "flight", title: "Flight", ids: ["apogee", "maxVelocity", "maxMach", "timeToApogee", "flightTime"] },
    { id: "launch", title: "Off the rail", ids: ["railExitVelocity", "thrustToWeight", "maxAcceleration"] },
    { id: "stability", title: "Stability and structure", ids: ["minStability", "maxStability", "flutterMargin"] },
    { id: "recovery", title: "Recovery and landing", ids: ["drogueDescentRate", "mainDescentRate", "groundHitVelocity", "landingDistance"] },
    { id: "mass", title: "Mass", ids: ["liftoffMass"] },
  ];

  type Filter = "all" | "limits" | "issues";
  let filter = $state<Filter>("all");
  let selId = $state<string | null>(null);
  let pageEl = $state<HTMLDivElement>();
  let detailEl = $state<HTMLElement>();

  let t = $derived(app.targets && app.targets.designId === app.design?.designId ? app.targets : null);
  let all = $derived(t?.targets ?? []);

  // Asked for by another page (Standards › Rules: "Same number on Targets").
  $effect(() => {
    if (targetNav.id) {
      filter = "all";
      selId = targetNav.id;
      targetNav.id = null;
    }
  });

  $effect(() => {
    const id = app.design?.designId;
    if (id && untrack(() => app.targets?.designId !== id)) checkTargets();
  });

  // ---- What each row is held to: the team's target, the rule's limits, or both (the one with less room decides).
  type Limit = { src: "team" | "rule"; min?: number; max?: number; status: string; marginSI?: number; pct?: number; margin?: string };
  const RANK: Record<string, number> = { FAIL: 3, WARN: 2, PASS: 1 };

  function teamLimit(r: Target): Limit | null {
    if (!r.status || (r.minSI === undefined && r.maxSI === undefined)) return null;
    return { src: "team", min: r.minSI, max: r.maxSI, status: r.status, marginSI: r.marginSI, pct: r.marginPercent ? +r.marginPercent : undefined, margin: r.margin };
  }
  function ruleLimit(r: Target): Limit | null {
    const u = r.rule;
    if (!u) return null;
    return { src: "rule", min: u.minSI, max: u.maxSI, status: u.status, marginSI: u.marginSI, pct: u.marginPercent ? +u.marginPercent : undefined, margin: u.margin };
  }
  function binding(r: Target): Limit | null {
    const ls = [teamLimit(r), ruleLimit(r)].filter((l): l is Limit => !!l);
    ls.sort((a, b) => (RANK[b.status] ?? 0) - (RANK[a.status] ?? 0) || (a.pct ?? Infinity) - (b.pct ?? Infinity));
    return ls[0] ?? null;
  }
  /** FAIL, WARN, PASS; GOAL (a goal only), NA (does not apply or not known), FIX (cannot be read), NONE. */
  function overall(r: Target): string {
    if (r.invalid) return "FIX";
    const b = binding(r);
    if (b && RANK[b.status]) return b.status;
    if (r.goalSI !== undefined) return "GOAL";
    if (r.status === "INFO" || b) return "NA";
    return "NONE";
  }
  const WORD: Record<string, string> = { FAIL: "Missed", WARN: "Close", PASS: "Met", GOAL: "Goal", NA: "n/a", FIX: "Fix", NONE: "" };
  const lvl = (s: string) => ({ FAIL: "fail", WARN: "warn", PASS: "pass", FIX: "fail" })[s] ?? "none";

  const dimOf = (r: Target) => (r.dim ?? null) as Dim | null;
  const suffix = (r: Target) => (/Stability$/.test(r.id) ? "cal" : "");
  function shown(r: Target, si: number | null | undefined): string {
    if (si === null || si === undefined) return "–";
    const d = dimOf(r);
    return d ? fmt(si, d) : num(si) + (suffix(r) ? " " + suffix(r) : "");
  }
  function unit(r: Target): string {
    const d = dimOf(r);
    return d ? pretty(unitOf(d).unit) : suffix(r);
  }
  function req(r: Target, l: { min?: number; max?: number } | null): string {
    if (!l) return r.goalSI !== undefined ? `goal ${shown(r, r.goalSI)}` : "";
    if (l.min !== undefined && l.max !== undefined) return range(r, l.min, l.max);
    if (l.min !== undefined) return `≥ ${shown(r, l.min)}`;
    if (l.max !== undefined) return `≤ ${shown(r, l.max)}`;
    return "";
  }
  /** "15.24–45.72 m/s": the unit once. */
  function range(r: Target, a: number, b: number): string {
    const lo = shown(r, a), hi = shown(r, b);
    const u = hi.match(/\s\S+$/)?.[0];
    return u && lo.endsWith(u) ? `${lo.slice(0, -u.length)}–${hi}` : `${lo} – ${hi}`;
  }
  function signed(r: Target, si: number | undefined): string {
    if (si === undefined) return "";
    return (si < 0 ? "−" : "+") + shown(r, Math.abs(si));
  }
  const pctText = (p: number | undefined) => (p === undefined || !isFinite(p) ? "" : `${p < 0 ? "−" : "+"}${Math.abs(p) >= 10 ? Math.round(Math.abs(p)) : Math.abs(p).toFixed(1)}%`);
  /** The rule's first reference ("R10.2.2" of "R10.2.2, R3.1.2; DTEG 2026 Supplement 4.1 (...)"), for the table. */
  const shortRef = (ref: string) => ref.split(/[,;(]/)[0].trim();
  const srcName = (r: Target, l: Limit) => (l.src === "rule" ? shortRef(r.rule!.ref) : r.from ? "Team default" : "Team");

  // ---- Rows, groups, counts
  let status = $derived(new Map(all.map((r) => [r.id, overall(r)])));
  let counts = $derived.by(() => {
    const n = { FAIL: 0, WARN: 0, PASS: 0, NONE: 0, limits: 0 };
    for (const r of all) {
      const s = status.get(r.id)!;
      if (s in n) n[s as "FAIL"]++;
      else if (s !== "FIX") n.NONE++;
      if (binding(r) || r.goalSI !== undefined) n.limits++;
    }
    return n;
  });
  function shownRow(r: Target): boolean {
    const s = status.get(r.id)!;
    if (filter === "issues") return s === "FAIL" || s === "WARN" || s === "FIX";
    if (filter === "limits") return !!binding(r) || r.goalSI !== undefined || !!r.invalid;
    return true;
  }
  let grouped = $derived.by(() => {
    const placed = new Set(GROUPS.flatMap((g) => g.ids));
    const groups = [...GROUPS, { id: "other", title: "Other", ids: all.filter((r) => !placed.has(r.id)).map((r) => r.id) }];
    return groups
      .map((g) => ({ ...g, rows: g.ids.map((id) => all.find((r) => r.id === id)).filter((r): r is Target => !!r && shownRow(r)) }))
      .filter((g) => g.rows.length);
  });
  /** The rows in the order shown, for stepping with the arrows (folded groups are skipped). */
  let order = $derived(grouped.flatMap((g) => (isOpen("targets.group." + g.id) ? g.rows : [])));
  let sel = $derived(selId ? all.find((r) => r.id === selId) ?? null : null);

  function open(r: Target) {
    selId = selId === r.id ? null : r.id;
  }
  function step(d: 1 | -1) {
    if (!order.length) return;
    const i = order.findIndex((r) => r.id === selId);
    selId = order[Math.max(0, Math.min(order.length - 1, i < 0 ? 0 : i + d))].id;
    queueMicrotask(() => document.querySelector(`tr[data-id="${selId}"]`)?.scrollIntoView({ block: "nearest" }));
  }
  function keys(e: KeyboardEvent) {
    if (app.page !== "targets" || !selId || e.defaultPrevented) return;
    const el = e.target as HTMLElement;
    if (el.closest("input, textarea, select, [contenteditable], .modal, .menu")) return;
    if (e.key === "Escape") {
      selId = null;
      e.preventDefault();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      step(e.key === "ArrowDown" ? 1 : -1);
      e.preventDefault();
    }
  }

  // ---- Editing the team's limits
  function boxed(r: Target, key: "min" | "max" | "goal"): string {
    if (r.from && key === "min") return "";
    const si = r[`${key}SI` as const];
    if (si === undefined || si === null) return "";
    const d = dimOf(r);
    return editNum(d ? toShown(si, d) : si);
  }
  let bad = $state<string | null>(null);
  async function change(r: Target, key: "min" | "max" | "goal", el: HTMLInputElement) {
    // 1,5 is a decimal comma; 9,500 a thousands separator (the box shows 10,000 for ten thousand).
    const v = readNum(el.value);
    const d = dimOf(r);
    const value = v === "" ? null : /[a-z]/i.test(v) || !d ? v : `${v} ${unitOf(d).unit}`;
    if (await setTargets({ [r.id]: { [key]: value } })) bad = null;
    else {
      el.value = boxed(r, key);
      bad = `${r.id}.${key}`;
    }
  }
  function now(r: Target): string | null {
    if (r.valueSI === null || r.valueSI === undefined) return null;
    const d = dimOf(r);
    return d ? `${toShown(r.valueSI, d).toPrecision(6).replace(/\.?0+$/, "")} ${unitOf(d).unit}` : String(r.valueSI);
  }
  const setNow = (r: Target, key: "min" | "max" | "goal") => setTargets({ [r.id]: { [key]: now(r) } });
  const hasTeam = (r: Target) => !r.from && (r.minSI !== undefined || r.maxSI !== undefined || r.goalSI !== undefined || !!r.invalid);
  const clear = (r: Target) => setTargets({ [r.id]: { min: null, goal: null, max: null } });

  // ---- Words for the details
  function verdict(r: Target): string {
    const b = binding(r);
    if (r.invalid) return "The team's value cannot be read.";
    if (!b) {
      if (r.goalSI !== undefined && r.fromGoal) return `${r.fromGoal} from the goal of ${shown(r, r.goalSI)}.`;
      return r.valueSI === null || r.valueSI === undefined ? "" : "No limit set. Type one below to track it.";
    }
    if (b.marginSI === undefined) return b.src === "rule" ? "The rule's limits are below; this flight does not give the number." : "";
    const v = (b.src === "rule" ? r.rule!.valueSI : undefined) ?? r.valueSI ?? 0;
    const atMin = b.min !== undefined && (b.max === undefined || v - b.min <= b.max - v);
    const m = b.marginSI;
    const dir = atMin ? (m >= 0 ? "above" : "below") : m >= 0 ? "under" : "over";
    const who_ = b.src === "rule" ? `rule ${shortRef(r.rule!.ref)}` : r.from ? "the team default" : "the team";
    const short = b.pct !== undefined && m < 0 ? `, ${Math.abs(b.pct).toFixed(Math.abs(b.pct) >= 10 ? 0 : 1)}% short` : "";
    let s = `${shown(r, Math.abs(m))} ${dir} the ${atMin ? "minimum" : "maximum"} of ${shown(r, atMin ? b.min : b.max)} (${who_}${short}).`;
    const u = r.rule;
    if (b.src === "rule" && b.status === "WARN" && b.marginSI !== undefined && b.marginSI >= 0 && u) {
      if (u.softMinSI !== undefined && r.valueSI! < (u.minSI ?? -Infinity)) s = `${u.margin}; allowed with a detailed stability analysis.`;
      else if (u.recommendedMinSI !== undefined && (u.valueSI ?? r.valueSI!) < u.recommendedMinSI) s += ` Below the recommended ${shown(r, u.recommendedMinSI)}.`;
      else if (u.recommendedMaxSI !== undefined && (u.valueSI ?? r.valueSI!) > u.recommendedMaxSI) s += ` Above the recommended ${shown(r, u.recommendedMaxSI)}.`;
      else s += ` Within ${5}% of the limit.`;
    }
    if (b.src === "team" && r.goalSI !== undefined && r.fromGoal) s += ` ${r.fromGoal} from the goal.`;
    return s;
  }
  function recommended(r: Target): string {
    const u = r.rule;
    if (!u) return "";
    if (u.recommendedMinSI !== undefined && u.recommendedMaxSI !== undefined) return range(r, u.recommendedMinSI, u.recommendedMaxSI);
    if (u.recommendedMinSI !== undefined) return `≥ ${shown(r, u.recommendedMinSI)}`;
    if (u.recommendedMaxSI !== undefined) return `≤ ${shown(r, u.recommendedMaxSI)}`;
    return "";
  }
  function unreadable(r: Target): string {
    const x = plain(r.invalid ?? "").replace(new RegExp(`^${r.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+`), "").replace(/\s*Fix it on the Targets page.*$/, "");
    return x.charAt(0).toUpperCase() + x.slice(1) + " Type a new value to replace it.";
  }
  const groupOf = (r: Target) => GROUPS.find((g) => g.ids.includes(r.id))?.title ?? "Other";
  function goTo(a: { tool?: string; page?: string }) {
    if (a.tool) {
      analysis.selected = a.tool;
      app.page = "analysis";
    } else if (a.page) app.page = a.page as typeof app.page;
  }
  function allRules() {
    stdNav.section = "rules";
    app.page = "standards";
  }

  // ---- The assistant
  let failed = $derived(t?.error ? explain({ kind: "input", severity: "error", text: t.error }) : null);
  let issues = $derived(all.filter((r) => ["FAIL", "WARN"].includes(status.get(r.id)!)));
  let canAsk = $derived(!!assistant.settings?.enabled);
  function line(r: Target): string {
    const b = binding(r);
    return `${r.label.toLowerCase()} ${shown(r, r.valueSI)}${b ? ` (needs ${req(r, b)}, ${srcName(r, b)})` : ""}`;
  }
  function askAbout(r?: Target) {
    if (!canAsk) {
      assistant.open = true;
      return;
    }
    if (r) {
      const s = status.get(r.id);
      send(s === "FAIL" || s === "WARN"
        ? `How can we meet the ${line(r)} target? ${verdict(r)} Suggest design changes with numbers, smallest first; do not change the design yet.`
        : `What sets the ${r.label.toLowerCase()} (${shown(r, r.valueSI)}) on this design, and what would change it most?`, true);
      return;
    }
    const missed = issues.filter((x) => status.get(x.id) === "FAIL"), close = issues.filter((x) => status.get(x.id) === "WARN");
    send(`Which design changes would ${missed.length ? `meet the targets we miss (${missed.map(line).join("; ")})` : ""}${missed.length && close.length ? " and " : ""}${close.length ? `give more room on the ones that are close (${close.map(line).join("; ")})` : ""} without breaking the others? Numbers please, smallest change first; do not change the design yet.`, true);
  }

  // ---- Export and menus
  function tableText(): string {
    const rows = all.map((r) => {
      const b = binding(r);
      return `| ${r.label} | ${r.valueSI === null ? r.value : shown(r, r.valueSI)} | ${b ? srcName(r, b) : ""} | ${req(r, b)} | ${b ? signed(r, b.marginSI) : ""} | ${WORD[status.get(r.id)!] ?? ""} |`;
    });
    return [`# Targets: ${app.design?.name ?? ""}`, "", `Flight: ${t?.simulation ?? ""}${app.checks?.ruleSet ? `. Rules: ${app.checks.ruleSet}` : ""}.`, "",
      "| Quantity | Predicted | Source | Requirement | Margin | Status |", "|---|---|---|---|---|---|", ...rows, ""].join("\n");
  }
  async function exportMd() {
    try {
      const r = await call<{ path: string; folderName: string }>("app_export", { name: `Targets ${app.design?.name ?? ""}.md`.replace(/\s+\.md$/, ".md"), text: tableText() });
      toast(`Saved in ${r.folderName}: ${r.path.split(/[\\/]/).pop()}`);
    } catch (e) {
      toast(String((e as Error).message ?? e));
    }
  }
  function rowItems(r: Target): MenuItem[] {
    const v = now(r);
    return [
      { header: r.label },
      { label: `Goal = now (${shown(r, r.valueSI)})`, off: !v && "No value yet", run: () => setNow(r, "goal") },
      { label: "Minimum = now", off: !v && "No value yet", run: () => setNow(r, "min") },
      { label: "Maximum = now", off: !v && "No value yet", run: () => setNow(r, "max") },
      { label: "Clear the team's target", off: !hasTeam(r) && "Nothing set", danger: true, run: () => clear(r) },
      "-",
      { label: ["FAIL", "WARN"].includes(status.get(r.id)!) ? `Ask ${who()} how to meet it` : `Ask ${who()} about it`, run: () => askAbout(r) },
      { label: "Copy this line", run: () => copyText(`${r.label}: ${shown(r, r.valueSI)} ${WORD[status.get(r.id)!] ?? ""}`.trim()).then((ok) => ok && toast("Copied")) },
      ...pageItems(),
    ];
  }
  function pageItems(): MenuItem[] {
    return [
      { label: "Check again", run: () => checkTargets() },
      { label: "Show all", checked: filter === "all", run: () => (filter = "all") },
      { label: "Show those with a limit", checked: filter === "limits", run: () => (filter = "limits") },
      { label: "Show missed or close", checked: filter === "issues", run: () => (filter = "issues") },
      { label: `Ask ${who()} about the missed or close`, off: !issues.length && "Nothing missed or close", run: () => askAbout() },
      { label: "Export as Markdown", off: !t?.targets && "Not checked yet", run: exportMd },
      { label: "Copy all targets", off: !t?.targets && "Not checked yet", run: () => copyText(tableText()).then((ok) => ok && toast("Copied the targets")) },
      { label: "All competition rules (Standards)", run: allRules },
    ];
  }
  pageMenu(pageItems);
</script>

<svelte:window onkeydown={keys} />

<div class="page" bind:this={pageEl}>
  <div class="win">
  <header class="bar">
    <div class="ctx">
      <span class="sim" title={t?.simulation}>{t?.simulation ?? "Targets"}{#if t?.stage} · {t.stage}{/if}</span>
      {#if app.checks?.ruleSet}<span class="rs" title={app.checks.ruleSet}>{app.checks.ruleSet.split(":")[0]}</span>{/if}
    </div>
    <div class="sum">
      {#if app.targeting}<RocketLoader size="tiny" />{/if}
      {#if t?.targets}
        <span><i class="dot fail"></i><b>{counts.FAIL}</b> missed</span>
        <span><i class="dot warn"></i><b>{counts.WARN}</b> close</span>
        <span><i class="dot pass"></i><b>{counts.PASS}</b> met</span>
        <span class="nt"><i class="dot none"></i><b>{counts.NONE}</b> no target</span>
      {/if}
      <button class="tool-md" title="Check again" aria-label="Check again" onclick={() => checkTargets()}><RefreshCw size={14} /></button>
    </div>
  </header>

  <div class="wrap" class:has-detail={!!sel}>
    <section class="tbl" class:stale={app.targeting} aria-label="Targets">
      <div class="tools">
        <div class="seg" role="tablist" aria-label="Show">
          <button role="tab" aria-selected={filter === "all"} class:on={filter === "all"} onclick={() => (filter = "all")}><span class="l">All</span> {all.length}</button>
          <button role="tab" aria-selected={filter === "limits"} class:on={filter === "limits"} onclick={() => (filter = "limits")}><span class="l"><span class="long">With a limit</span><span class="short">Limits</span></span> {counts.limits}</button>
          <button role="tab" aria-selected={filter === "issues"} class:on={filter === "issues"} onclick={() => (filter = "issues")}><span class="l"><span class="long">Missed or close</span><span class="short">Issues</span></span> {counts.FAIL + counts.WARN}</button>
        </div>
        <span class="grow"></span>
        {#if issues.length}
          <button class="btn" title={canAsk ? `Ask ${who()} which changes would fix the missed and close targets` : "Set up the AI assistant to ask about the targets"} onclick={() => askAbout()}>
            <Bot size={14} /><span class="lbl">Ask {canAsk ? who() : "the assistant"}</span>
          </button>
        {/if}
        <button class="btn" title="Save the table as Markdown for a design review" disabled={!t?.targets} onclick={exportMd}><Download size={14} /><span class="lbl">Export</span></button>
      </div>

      <div class="scroll">
        {#if !t}
          <RocketLoader text="Flying the design to measure it against the targets" />
        {:else if failed}
          <div class="empty">
            <div><b>Not checked.</b> {failed.text}</div>
            {#if failed.causes.length}<ul>{#each failed.causes as cause}<li>{cause}</li>{/each}</ul>{/if}
            <div class="acts">
              {#if /motor/i.test(failed.text)}<button class="btn" onclick={() => (app.page = "motors")}>Choose a motor</button>{/if}
              <button class="btn" onclick={() => checkTargets()}>Check again</button>
            </div>
          </div>
        {:else}
          {#if t.unknownTargets?.length}
            <div class="note warnbox">
              The standards file has targets this page does not know: {t.unknownTargets.join(", ")}. They are not checked; fix or remove them
              on the <button class="link" onclick={() => (app.page = "standards")}>Standards</button> page or in the file.
            </div>
          {/if}
          {#if !grouped.length}
            <p class="empty">{filter === "issues" ? "Nothing missed or close." : "No limits set yet: choose a row and type one."}</p>
          {:else}
            <table>
              <thead>
                <tr>
                  <th class="c-dot"></th>
                  <th class="q">Quantity</th>
                  <th class="n">Predicted</th>
                  <th class="c-src">Source</th>
                  <th class="n c-req">Requirement</th>
                  <th class="n c-mg">Margin</th>
                  <th class="n c-pct">%</th>
                  <th class="c-st">Status</th>
                  <th class="c-chev"></th>
                </tr>
              </thead>
              {#each grouped as g (g.id)}
                {@const gOpen = isOpen("targets.group." + g.id)}
                <tbody>
                  <tr class="gh">
                    <td colspan="9">
                      <button onclick={() => toggle("targets.group." + g.id)} aria-expanded={gOpen}>
                        <span class="chev" class:shut={!gOpen}><ChevronDown size={13} /></span>{g.title}
                        {#if !gOpen}<span class="gc">{g.rows.length}</span>{/if}
                      </button>
                    </td>
                  </tr>
                  {#if gOpen}
                    {#each g.rows as r (r.id)}
                      {@const s = status.get(r.id) ?? "NONE"}
                      {@const b = binding(r)}
                      <tr
                        class="row {lvl(s)}"
                        class:sel={selId === r.id}
                        class:unset={s === "NONE"}
                        data-id={r.id}
                        tabindex="0"
                        aria-selected={selId === r.id}
                        onclick={() => open(r)}
                        onkeydown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), open(r))}
                        use:context={() => rowItems(r)}
                      >
                        <td class="c-dot"><i class="dot {lvl(s)}" title={WORD[s]}></i></td>
                        <td class="q">
                          <span class="ql">{r.label}</span>
                          {#if r.invalid}<span class="qn bad">Cannot be read</span>{/if}
                        </td>
                        <td class="n v">{#if r.valueSI === null || r.valueSI === undefined}<span class="why">{r.value}</span>{:else}{shown(r, r.valueSI)}{/if}</td>
                        <td class="c-src">{#if b}<span class="src" class:team={b.src === "team"} title={b.src === "rule" ? r.rule!.ref : undefined}>{srcName(r, b)}</span>{#if b.src === "rule" && teamLimit(r)}<span class="src team plus" title="The team's target also applies">+ Team</span>{/if}{:else}<span class="muted">—</span>{/if}</td>
                        <td class="n c-req">{#if b || r.goalSI !== undefined}{req(r, b)}{#if b?.src === "rule" && r.rule?.value}<sup title="The rule reads {r.rule.value}: {r.rule.note ?? ''}">*</sup>{/if}{:else}<span class="muted">—</span>{/if}</td>
                        <td class="n c-mg mg {b ? lvl(b.status) : ''}">{#if b?.marginSI !== undefined}{signed(r, b.marginSI)}{:else if r.goalSI !== undefined && r.fromGoal}{r.fromGoal}{:else}<span class="muted">—</span>{/if}</td>
                        <td class="n c-pct muted">{pctText(b?.pct)}</td>
                        <td class="c-st"><span class="st {lvl(s)}">{#if s === "NONE"}<span class="add">Set target</span>{:else}{WORD[s]}{/if}</span></td>
                        <td class="c-chev"><ChevronRight size={14} /></td>
                      </tr>
                    {/each}
                  {/if}
                </tbody>
              {/each}
            </table>
          {/if}
          <p class="foot">
            {#if t.PROBLEMS?.length}<span class="warnline">{t.PROBLEMS.map(plain).join(" ")}</span>{/if}
            Close: met by less than 5%, or outside the rule's recommended range. Team targets are kept in the standards file, so
            {canAsk ? who() : "the assistant"} reads the same ones. <button class="link" onclick={allRules}>All competition rules</button>
          </p>
        {/if}
      </div>
    </section>

    {#if sel}
      {@const s = status.get(sel.id) ?? "NONE"}
      {@const b = binding(sel)}
      {@const u = sel.rule}
      {@const help = TARGET_HELP[sel.id]}
      {@const i = order.findIndex((r) => r.id === sel.id)}
      <Splitter id="targets.detail.w" grow={-1} min={320} max={() => (pageEl?.getBoundingClientRect().width ?? 1200) - 460} hideBelow={1000}
        label="the details" measure={() => detailEl?.getBoundingClientRect().width ?? 420} />
      <aside class="detail" bind:this={detailEl} style:--dw={sizeOf("targets.detail.w") ? `${sizeOf("targets.detail.w")}px` : null} aria-label="{sel.label} details">
        <div class="dh">
          <i class="dot {lvl(s)}"></i><span class="pos">{i + 1} of {order.length}</span><span class="grow"></span>
          <button class="ib" title="Previous (↑)" aria-label="Previous" disabled={i <= 0} onclick={() => step(-1)}><ChevronUp size={15} /></button>
          <button class="ib" title="Next (↓)" aria-label="Next" disabled={i >= order.length - 1} onclick={() => step(1)}><ChevronDown size={15} /></button>
          <button class="ib" title="Close (Esc)" aria-label="Close" onclick={() => (selId = null)}><X size={15} /></button>
        </div>
        <div class="db">
          <div class="kicker">{groupOf(sel)}</div>
          <div class="ttl"><h2>{sel.label}</h2>{#if WORD[s]}<span class="st {lvl(s)}">{WORD[s]}</span>{/if}</div>
          <div class="big">{#if sel.valueSI === null || sel.valueSI === undefined}<span class="why">{sel.value}</span>{:else}{shown(sel, sel.valueSI)}{/if}</div>
          {#if verdict(sel)}<p class="verdict {b ? lvl(b.status) : ''}">{verdict(sel)}</p>{/if}
          {#if sel.invalid}<p class="verdict fail">{unreadable(sel)}</p>{/if}
          {#if sel.note}<p class="sub">{plain(sel.note)}</p>{/if}

          <dl class="facts">
            <div><dt>Requirement</dt><dd>{b ? req(sel, b) : sel.goalSI !== undefined ? req(sel, null) : "None"}</dd></div>
            <div><dt>Source</dt><dd class="small">{b ? (b.src === "rule" ? `Rule ${u?.ref}` : sel.from ? "Team default" : "Team target") : "—"}</dd></div>
            <div><dt>Margin</dt><dd class={b ? lvl(b.status) : ""}>{b?.marginSI !== undefined ? `${signed(sel, b.marginSI)}${b.pct !== undefined ? ` (${pctText(b.pct)})` : ""}` : "—"}</dd></div>
            <div><dt>In this flight</dt><dd class="small">{sel.when ?? "—"}</dd></div>
          </dl>

          <h3>Limits</h3>
          <div class="lims">
            <span></span><span class="h">Minimum</span><span class="h">Goal</span><span class="h">Maximum</span>
            <span class="who">Team{#if unit(sel)}<em>{unit(sel)}</em>{/if}</span>
            {#each ["min", "goal", "max"] as const as key (key)}
              <input
                class="input"
                class:bad={bad === `${sel.id}.${key}`}
                value={boxed(sel, key)}
                placeholder={sel.from && key === "min" ? boxed({ ...sel, from: undefined }, "min") : "—"}
                aria-label="{sel.label} {key === 'min' ? 'minimum' : key === 'max' ? 'maximum' : 'goal'}"
                onchange={(e) => change(sel, key, e.target as HTMLInputElement)}
                onkeydown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              />
            {/each}
            {#if now(sel)}
              <span></span>
              {#each ["min", "goal", "max"] as const as key (key)}
                <button class="link now" onclick={() => setNow(sel, key)}>= now</button>
              {/each}
            {/if}
            {#if u}
              <span class="who" title={u.ref}>{shortRef(u.ref)}</span>
              <span class="rv">{u.minSI !== undefined ? shown(sel, u.minSI) : "—"}</span>
              <span class="rv muted">—</span>
              <span class="rv">{u.maxSI !== undefined ? shown(sel, u.maxSI) : "—"}</span>
            {/if}
          </div>
          {#if u}
            <p class="sub">
              {#if recommended(sel)}The rule recommends {recommended(sel)}. {/if}{#if u.value}The rule reads {u.value}. {/if}{u.note ?? ""}
            </p>
          {:else}
            <p class="sub">{sel.from ? "The team default comes from the Standards page; a minimum typed here replaces it." : "No competition rule limits this number."}</p>
          {/if}

          {#if help}
            <h3>What changes it</h3>
            <p class="changes">{help.changes}</p>
          {/if}
        </div>
        <div class="acts">
          {#each help?.actions ?? [] as a, k (a.label)}
            <button class="btn" class:primary={k === 0 && (s === "FAIL" || s === "WARN")} onclick={() => goTo(a)}>{a.label}</button>
          {/each}
          <button class="btn" onclick={() => askAbout(sel)}><Bot size={14} />Ask {canAsk ? who() : "the assistant"}</button>
          <span class="grow"></span>
          {#if hasTeam(sel)}<button class="link" onclick={() => clear(sel)}>Clear target</button>{/if}
        </div>
      </aside>
    {/if}
  </div>
  </div>
</div>

<style>
  .page {
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    padding: var(--gap);
  }
  /* One window: a title strip, then the table and the details as panes split by a line, not separate cards. */
  .win {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius-lg, 8px);
    overflow: hidden;
  }
  .bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 16px;
    min-width: 0;
    padding: 6px 12px;
    background: var(--surface-2);
    border-bottom: 1px solid var(--line);
  }
  .ctx {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
    flex: 1 1 200px;
  }
  .sim {
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
  }
  .rs {
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 0;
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
    font-weight: 600;
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }
  .dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    margin-right: 6px;
    vertical-align: 1px;
    background: transparent;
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

  /* The table and the details side by side; on a narrow window the details sit over the table. */
  .wrap {
    flex: 1;
    min-height: 0;
    display: flex;
    position: relative;
  }
  /* The resize handle sits on the line between the panes. */
  .wrap :global(.splitter.x) {
    margin: 0 calc(-0.5 * var(--gap));
  }
  .tbl {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    container: tbl / inline-size;
  }
  .tbl.stale .scroll {
    opacity: 0.75;
  }
  .tools {
    display: flex;
    align-items: center;
    min-height: 41px;
    box-sizing: border-box;
    gap: 8px;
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
    vertical-align: middle;
    white-space: nowrap;
  }
  .n {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  th.n {
    text-align: right;
  }
  /* The quantity takes what the other columns leave and cuts its words short rather than push them out. */
  .q {
    width: 100%;
    max-width: 0;
    min-width: 128px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ql {
    font-weight: 500;
  }
  .qn {
    margin-left: 8px;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
  }
  .qn.bad {
    color: var(--bad);
  }
  .v {
    font-weight: 600;
  }
  .unset .ql,
  .unset .v {
    font-weight: 400;
    color: var(--ink-2);
  }
  sup {
    color: var(--ink-3);
    cursor: help;
  }
  .why {
    font-weight: 400;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
  }
  .c-dot {
    width: 18px;
    padding-right: 0;
  }
  .c-chev {
    width: 18px;
    color: var(--ink-3);
    padding-left: 0;
  }
  .c-st {
    width: 1%;
  }
  .src {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-2);
    background: var(--surface-2);
    border: 1px solid var(--surface-3);
    border-radius: 4px;
    padding: 0 5px;
  }
  .src.team {
    color: var(--select);
    background: var(--select-soft);
    border-color: transparent;
  }
  .src.plus {
    margin-left: 4px;
  }
  .muted {
    color: var(--ink-3);
  }
  .mg.fail,
  .st.fail {
    color: var(--bad);
  }
  .mg.warn,
  .st.warn {
    color: var(--warn);
  }
  .st {
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .st.fail,
  .st.warn {
    font-weight: 600;
  }
  .add {
    color: var(--select);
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
    white-space: normal;
  }
  .warnline {
    display: block;
    margin-bottom: 4px;
    color: var(--warn);
  }
  .empty {
    padding: 14px;
    color: var(--ink-2);
  }
  .note.warnbox {
    margin: 8px 10px;
    padding: 6px 10px;
    border-radius: var(--radius);
    background: var(--warn-soft);
    font-size: calc(12.5px * var(--text));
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

  /* Columns drop as the table narrows, least needed first: the note under the name and the status word (the dot
     and the margin carry it), then the source (it is in the details), the %, the margin, and the requirement. */
  @container tbl (max-width: 860px) {
    .c-st,
    .c-chev {
      display: none;
    }
  }
  @container tbl (max-width: 720px) {
    .c-src {
      display: none;
    }
    .seg .long {
      display: none;
    }
    .seg .short {
      display: inline;
    }
  }
  @container tbl (max-width: 600px) {
    .c-pct {
      display: none;
    }
    .tools .lbl {
      display: none;
    }
  }
  @container tbl (max-width: 470px) {
    .c-mg {
      display: none;
    }
    .seg .l {
      display: none;
    }
  }
  @container tbl (max-width: 360px) {
    .c-req {
      display: none;
    }
  }

  .detail {
    flex: none;
    width: var(--dw, 420px);
    max-width: calc(100% - 440px);
    min-width: 300px;
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border-left: 1px solid var(--line);
    overflow: hidden;
    container: det / inline-size;
  }
  /* A narrow window: the details slide over the table instead of squeezing it. */
  @media (max-width: 1000px) {
    .detail {
      position: absolute;
      top: 0;
      right: 0;
      bottom: 0;
      z-index: 5;
      width: min(var(--dw, 420px), calc(100% - 150px));
      max-width: none;
      min-width: 0;
      box-shadow: -8px 0 24px rgba(0, 0, 0, 0.14);
    }
  }
  .dh {
    display: flex;
    align-items: center;
    min-height: 41px;
    box-sizing: border-box;
    gap: 4px;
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
    font-size: calc(17px * var(--text));
    font-weight: 600;
  }
  .big {
    margin-top: 8px;
    font-size: calc(28px * var(--text));
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .verdict {
    margin: 2px 0 0;
    font-size: calc(13px * var(--text));
  }
  .verdict.fail {
    color: var(--bad);
  }
  .verdict.warn {
    color: var(--warn);
  }
  .sub {
    margin: 6px 0 0;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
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
  .facts div:nth-child(odd) {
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
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    overflow-wrap: anywhere;
  }
  .facts dd.small {
    font-weight: 400;
    font-size: calc(12.5px * var(--text));
  }
  .facts dd.fail {
    color: var(--bad);
  }
  .facts dd.warn {
    color: var(--warn);
  }
  h3 {
    margin: 16px 0 6px;
    font-size: calc(12.5px * var(--text));
    font-weight: 600;
  }
  .lims {
    display: grid;
    grid-template-columns: minmax(60px, auto) repeat(3, minmax(0, 1fr));
    gap: 6px 8px;
    align-items: center;
  }
  .lims .h {
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
  }
  .lims .who {
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
    white-space: nowrap;
  }
  .lims .who em {
    font-style: normal;
    color: var(--ink-3);
    margin-left: 5px;
    font-size: calc(11.5px * var(--text));
  }
  .lims .input {
    width: 100%;
    min-width: 0;
    text-align: right;
  }
  .lims .input.bad {
    border-color: var(--bad);
    box-shadow: 0 0 0 2px var(--bad-soft);
  }
  .lims .now {
    justify-self: end;
    font-size: calc(11.5px * var(--text));
    text-decoration: none;
  }
  .lims .rv {
    text-align: right;
    font-size: calc(12.5px * var(--text));
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .changes {
    margin: 0;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 10px 16px;
    border-top: 1px solid var(--surface-3);
  }
  .btn.primary {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--surface);
  }
  /* A narrow details panel: the facts one per line. */
  @container det (max-width: 360px) {
    .facts {
      grid-template-columns: 1fr;
    }
    .facts div:nth-child(odd) {
      border-right: 0;
    }
    .facts div:nth-last-child(2) {
      border-bottom: 1px solid var(--surface-3);
    }
  }
</style>

<script lang="ts">
  import { stdNav } from "./nav.svelte";
  import { onMount } from "svelte";
  import { call } from "../api";
  import { app, run, toast, checkRules, checkTargets } from "../state.svelte";
  import { at, isNote, isObject, patchFor, type Json } from "./std";
  import type { StdData } from "./types";
  import { ui } from "../search/ui.svelte";
  import { ui as searchUi, take } from "../search/ui.svelte";
  import { pageMenu } from "../menu/menu.svelte";
  import { reducedMotion } from "../prefs.svelte";
  import SetupView from "./SetupView.svelte";
  import RulesView from "./RulesView.svelte";
  import StructuresView from "./StructuresView.svelte";
  import RecoveryView from "./RecoveryView.svelte";
  import ElectronicsView from "./ElectronicsView.svelte";
  import ChangesView from "./ChangesView.svelte";

  // The team's standards: the rules it competes under, its launch site, and the data and factors every check uses.
  // Only what the team changes goes into its file (openrocket-mcp.json), which Claude reads too.
  let std = $state<StdData | null>(null);
  async function load() {
    std = (await run(() => call<StdData>("app_standards"))) ?? null;
  }
  onMount(load);

  async function set(path: string[], value: Json) {
    const ok = await run(() => call("app_set_standards", { patch: patchFor(path, value) }));
    await load();
    if (ok && app.design) {
      checkRules();
      checkTargets();
    }
  }

  type Section = "setup" | "rules" | "structures" | "recovery" | "electronics" | "changes";
  let section = $state<Section>("setup");
  function go(s: string) {
    section = s as Section;
    document.querySelector(".std-content")?.scrollTo({ top: 0 });
  }

  // Header numbers.
  const given = (v: unknown) => v !== null && v !== undefined && v !== "";
  let setupDone = $derived.by(() => {
    if (!std) return [0, 6];
    const m = (p: string[]) => at(std!.merged, p);
    const ok = [true, ["altitudeMsl", "latitude", "longitude"].every((k) => given(m(["launchSite", k]))), given(m(["launchSite", "railLength"])),
      Object.keys((m(["recovery", "shearPins"]) ?? {}) as object).some((k) => !isNote(k)), true,
      ((m(["electronics", "power", "circuits"]) ?? []) as unknown[]).length > 0];
    return [ok.filter(Boolean).length, ok.length];
  });
  let counts = $derived.by(() => {
    const n = { fail: 0, warn: 0, pass: 0 };
    const c = app.checks && app.checks.designId === app.design?.designId ? app.checks.checks ?? [] : [];
    for (const x of c) {
      const s = x.status.toLowerCase();
      if (s in n) n[s as keyof typeof n]++;
    }
    return n;
  });
  let changed = $derived.by(() => {
    let n = 0;
    const walk = (node: Json) => {
      if (isObject(node)) for (const [k, v] of Object.entries(node)) if (!isNote(k)) isObject(v) ? walk(v) : n++;
    };
    walk(std?.team ?? null);
    return n;
  });
  let rulesetName = $derived(std ? std.ruleSets.find((r) => r.id === at(std!.merged, ["ruleset"]))?.name ?? String(at(std.merged, ["ruleset"]) ?? "none") : "");
  let rulesetShort = $derived(rulesetName.split(":")[0]);

  const MENU: [string | null, Section, string][] = [
    [null, "setup", "Set up"],
    [null, "rules", "Rules"],
    ["Team data", "structures", "Structures"],
    ["Team data", "recovery", "Recovery"],
    ["Team data", "electronics", "Electronics"],
    ["Review", "changes", "Changes"],
  ];
  const SECTION_OF: Record<string, Section> = {
    competition: "setup", ruleset: "setup", competitionYear: "setup", stagedCategory: "setup", launchSite: "setup",
    structures: "structures", recovery: "recovery", electronics: "electronics",
  };

  // Asked for by another page (Targets: "All rules").
  $effect(() => {
    if (stdNav.section) {
      go(stdNav.section);
      stdNav.section = null;
    }
  });

  // Asked for from the search ("recovery.shearPins"): open its section and show the value.
  $effect(() => {
    void searchUi.request;
    if (!std) return;
    const r = take("standard");
    if (!r?.detail) return;
    go(SECTION_OF[r.detail.split(".")[0]] ?? "setup");
    setTimeout(() => {
      const parts = r.detail!.split(".");
      let el: HTMLElement | null = null;
      for (let n = parts.length; n > 0 && !el; n--) el = document.querySelector(`[data-std="${parts.slice(0, n).join(".")}"]`);
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: reducedMotion() ? "auto" : "smooth" });
      el.classList.remove("found");
      void el.offsetWidth;
      el.classList.add("found");
      (el.querySelector("input, select") as HTMLElement | null)?.focus({ preventScroll: true });
    }, 200);
  });

  /** The standards for a design review, as Markdown in the Downloads folder. */
  async function exportReview() {
    if (!std) return;
    const m = (p: string[]) => at(std!.merged, p);
    const lines = [`# Team standards`, "", `Rule set: ${rulesetName}`, `Competition year: ${m(["competitionYear"]) ?? "–"}`, ""];
    const site = (k: string) => m(["launchSite", k]) ?? "not set";
    lines.push("## Launch site", "", `${site("name")}: altitude ${site("altitudeMsl")}, ${site("latitude")}, ${site("longitude")}; rail ${site("railLength")}, angle ${site("launchAngleFromVertical")}, design wind ${site("designWindSpeed")}`, "");
    const rows: string[] = [];
    const walk = (node: Json, path: string[]) => {
      if (!isObject(node)) return;
      for (const [k, v] of Object.entries(node)) {
        if (isNote(k)) continue;
        if (isObject(v)) walk(v, [...path, k]);
        else rows.push(`| ${[...path, k].join(".")} | ${String(at(std!.defaults, [...path, k]) ?? "–")} | ${Array.isArray(v) ? `${v.length} items` : String(v)} |`);
      }
    };
    walk(std.team, []);
    lines.push("## Changed from the defaults", "");
    if (rows.length) lines.push("| Value | Default | Ours |", "|---|---|---|", ...rows);
    else lines.push("None: every value is the default.");
    const r = await run(() => call<{ path: string; folderName: string }>("app_export", { name: "Team standards.md", text: lines.join("\n") + "\n" }));
    if (r) toast(`Saved in ${r.folderName}: ${r.path.split(/[\\/]/).pop()}`);
  }

  pageMenu(() => [
    { header: "Go to" },
    ...MENU.map(([, id, name]) => ({ label: name, run: () => go(id) })),
    "-",
    { label: "Export for design review", off: !std && "Loading", run: exportReview },
    { label: "Show the standards file", off: !std?.fileExists && "Not written yet: change a value first", run: () => std && run(() => call("app_reveal", { path: std!.file })) },
    { label: "Guide to the standards", run: () => (ui.guide = "standards") },
  ]);
</script>

<div class="page" data-tour="standards">
  {#if std}
    <div class="head">
      <span class="pill" title={rulesetName}>{rulesetShort}</span>
      <span class="pill" class:warn={setupDone[0] < setupDone[1]} class:ok={setupDone[0] === setupDone[1]}>Set up {setupDone[0]} of {setupDone[1]}</span>
      {#if app.design}<span class="pill" class:warn={counts.fail + counts.warn > 0}>{app.design.name}: {counts.fail} fail · {counts.warn} warn · {counts.pass} pass</span>{/if}
      <span class="grow"></span>
      <span class="muted small">{changed} value{changed === 1 ? "" : "s"} changed</span>
      <button class="btn" disabled={!std.fileExists} onclick={() => run(() => call("app_reveal", { path: std!.file }))}>Show file</button>
      <button class="btn primary" onclick={exportReview}>Export for design review</button>
    </div>
    <div class="body">
      <nav class="sub" aria-label="Standards sections">
        {#each MENU as [group, id, name], i (id)}
          {#if group && group !== MENU[i - 1]?.[0]}<div class="grp">{group}</div>{/if}
          <button class:on={section === id} onclick={() => go(id)}>
            {name}
            {#if id === "setup"}<span class="n">{setupDone[0]}/{setupDone[1]}</span>{/if}
            {#if id === "rules" && app.design}<span class="n">{counts.fail ? `${counts.fail} fail` : `${counts.warn} warn`}</span>{/if}
            {#if id === "changes"}<span class="n">{changed}</span>{/if}
          </button>
        {/each}
      </nav>
      <div class="std-content" class:fill={section === "rules"}>
        {#if section === "setup"}<SetupView {std} {set} {go} />
        {:else if section === "rules"}<RulesView {go} />
        {:else if section === "structures"}<StructuresView {std} {set} />
        {:else if section === "recovery"}<RecoveryView {std} {set} />
        {:else if section === "electronics"}<ElectronicsView {std} {set} />
        {:else}<ChangesView {std} {set} />{/if}
      </div>
    </div>
  {:else}
    <p class="muted pad">Reading the standards…</p>
  {/if}
</div>

<style>
  .page {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .head {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 10px;
    padding: 8px var(--gap);
    background: var(--surface);
    border-bottom: 1px solid var(--line);
  }
  .pill {
    font-size: calc(12.5px * var(--text));
    border: 1px solid var(--line);
    background: var(--surface-2);
    border-radius: 12px;
    padding: 2px 10px;
    white-space: nowrap;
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
  .grow {
    flex: 1;
  }
  .small {
    font-size: calc(12px * var(--text));
  }
  .body {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 190px minmax(0, 1fr);
  }
  .sub {
    background: var(--surface);
    border-right: 1px solid var(--line);
    padding: 8px;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .sub .grp {
    font-size: calc(11px * var(--text));
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--ink-3);
    padding: 12px 8px 4px;
  }
  .sub button {
    display: flex;
    align-items: center;
    gap: 8px;
    border: 0;
    background: transparent;
    padding: 6px 8px;
    border-radius: var(--radius);
    color: var(--ink-2);
    text-align: left;
    cursor: pointer;
    font-size: calc(13px * var(--text));
  }
  .sub button:hover {
    background: var(--surface-2);
  }
  .sub button.on {
    background: var(--select-soft);
    color: var(--ink);
    font-weight: 600;
  }
  .n {
    margin-left: auto;
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
    font-weight: 400;
  }
  .std-content {
    overflow: auto;
    padding: 14px 18px 40px;
  }
  .std-content > :global(*) {
    max-width: 1200px;
  }
  /* Rules is one window that fills the space and scrolls inside. */
  .std-content.fill {
    overflow: hidden;
    display: flex;
    min-height: 0;
    padding: var(--gap);
  }
  .std-content.fill > :global(*) {
    max-width: none;
  }
  .pad {
    padding: 12px;
  }
  :global([data-std].found) {
    animation: found 1.6s ease-out;
    border-radius: 6px;
  }
  @keyframes -global-found {
    0%,
    40% {
      background: var(--select-soft);
      box-shadow: 0 0 0 2px var(--select);
    }
  }
  @media (max-width: 800px) {
    .body {
      grid-template-columns: 1fr;
    }
    .sub {
      flex-direction: row;
      flex-wrap: wrap;
      border-right: 0;
      border-bottom: 1px solid var(--line);
    }
    .sub .grp {
      display: none;
    }
  }
</style>

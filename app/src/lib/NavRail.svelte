<script lang="ts">
  import { House, Rocket, Flame, ChartSpline, MapPinned, FileChartLine, Target, BookOpenCheck, ClipboardCheck, LifeBuoy, History } from "@lucide/svelte";
  import { app, toast, type Page } from "./state.svelte";
  import { call } from "./api";
  import { updates, checkNow } from "./updates.svelte";
  import { ui } from "./search/ui.svelte";
  import { openMenu } from "./menu/menu.svelte";
  import { designTour, pagesTour } from "./tour/tours";
  import { keys } from "./keys";
  import { openReport } from "./report/report.svelte";

  // Help, at the foot of the rail: the Guide's parts, the tour and the shortcuts, one click away.
  function help(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    openMenu(r.right + 6, r.top - 326, [
      { header: "Help and tips" },
      { label: "Getting started", run: () => (ui.guide = "start") },
      { label: "What each page is for", run: () => (ui.guide = "pages") },
      { label: "Which analysis do I need?", run: () => (ui.guide = "analyses") },
      { label: "The team standards, explained", run: () => (ui.guide = "standards") },
      { label: "Shortcuts and tips", shortcut: "?", run: () => (ui.guide = "tips") },
      { label: "Tour of the Design page", off: !app.design && "Open a design first", run: () => designTour() },
      { label: "Tour of the other pages", off: !app.design && "Open a design first", run: () => pagesTour() },
      "-",
      { label: "Search for anything", shortcut: keys("K"), run: () => (ui.search = true) },
      "-",
      { label: "Report a problem or an idea…", run: () => openReport() },
      { label: "Check for updates…", off: updates.checking && "Checking", run: () => checkNow() },
      {
        label: `About RocketMaxxing ${app.session?.version ?? ""}: licences`,
        off: !app.session?.notices && "Only in the built app",
        run: () => call("app_reveal", { path: app.session!.notices, open: true }).catch((e) => toast(String(e?.message ?? e))),
      },
    ]);
  }

  const pages: { id: Page; label: string; hint: string; icon: typeof Rocket }[] = [
    { id: "home", label: "Start", hint: "Recent files and examples", icon: House },
    { id: "design", label: "Design", hint: "Rocket design", icon: Rocket },
    { id: "motors", label: "Motors", hint: "Motors & configuration", icon: Flame },
    { id: "flights", label: "Flights", hint: "Flight simulations", icon: ChartSpline },
    { id: "launch", label: "Launch", hint: "Launch planner: where it lands in the forecast", icon: MapPinned },
    { id: "targets", label: "Targets", hint: "The team's targets and the competition rules", icon: Target },
    { id: "standards", label: "Standards", hint: "Rule set, launch site, safety factors, ratings and materials", icon: BookOpenCheck },
    { id: "analysis", label: "Analysis", hint: "Rule check, recovery, structures, studies", icon: ClipboardCheck },
    { id: "flightdata", label: "Flight data", hint: "Altimeter logs and past rockets", icon: FileChartLine },
    { id: "history", label: "History", hint: "What changed since the last save, what can be undone, and everything that happened", icon: History },
  ];
</script>

<nav>
  {#each pages as p, i (p.id)}
    {@const Icon = p.icon}
    <button
      class:on={app.page === p.id}
      disabled={p.id !== "home" && p.id !== "history" && !app.design}
      title={`${p.hint} (${keys(String(i + 1))})`}
      onclick={() => (app.page = p.id)}
    >
      <Icon size={24} strokeWidth={1.7} />
      <span>{p.label}</span>
    </button>
  {/each}
  <button class="help" title="Help (?)" onclick={help}>
    <LifeBuoy size={24} strokeWidth={1.7} />
    <span>Help</span>
  </button>
</nav>

<style>
  nav {
    width: 72px;
    flex: none;
    display: flex;
    flex-direction: column;
    background: var(--chrome);
    border-right: 1px solid var(--chrome-line);
    overflow-y: auto;
    scrollbar-width: none;
  }
  button {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 10px 0 8px;
    border: 0;
    border-left: 3px solid transparent;
    background: transparent;
    color: var(--chrome-ink-2);
    font-size: calc(11.5px * var(--text));
  }
  button:hover:not(:disabled) {
    background: var(--chrome-2);
    color: var(--chrome-ink);
  }
  .help {
    margin-top: auto;
    border-top: 1px solid var(--chrome-line);
  }
  button.on {
    border-left-color: var(--chrome-mark);
    background: var(--chrome-3);
    color: var(--chrome-ink);
    font-weight: 600;
  }
  button:disabled {
    opacity: 0.35;
  }
  /* A short window (the app goes down to 600 px): every page and Help still fit. */
  @media (max-height: 740px) {
    button {
      gap: 1px;
      padding: 4px 0 3px;
    }
  }
</style>

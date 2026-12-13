<script lang="ts" module>
  export interface TeamSite {
    name: string;
    altitude?: string;
    location?: string;
    railLength?: string;
    launchAngle?: string;
    missing: string[];
  }
  export interface SiteDiff {
    field: string;
    label: string;
    simulation: string;
    team: string;
  }
</script>

<script lang="ts">
  import { MapPin, Check } from "@lucide/svelte";
  import { app } from "../state.svelte";

  // Whether the selected simulation launches from the team's site (Standards), and the one click that makes it so.
  // Designs keep their own launch conditions, so an older file or OpenRocket's default site (Cape Canaveral at sea
  // level) can fly from somewhere else without anyone noticing.
  let {
    site,
    diffs,
    others,
    apply,
  }: { site: TeamSite; diffs: SiteDiff[]; others: number; apply: (all: boolean) => void } = $props();

  const missing = $derived(site.missing.join(" and "));
</script>

<div class="site" class:warn={diffs.length || site.missing.length}>
  <MapPin size={14} />
  <div class="text">
    {#if diffs.length}
      <p>
        This simulation launches from a different place than the team's site, <b>{site.name}</b>:
        {#each diffs as d, i (d.field)}{i ? "; " : ""}{d.label} {d.simulation} <span class="muted">(team {d.team})</span>{/each}.
      </p>
      <div class="acts">
        <button class="btn sm" onclick={() => apply(false)}>Use the team's site</button>
        {#if others > 0}<button class="btn sm" onclick={() => apply(true)}>All {others + 1} simulations</button>{/if}
      </div>
    {/if}
    {#if site.missing.length}
      <p class:gap={diffs.length > 0}>
        The team's site has no {missing} yet{#if !diffs.length}, so this flight uses its own{/if}. Set it once on
        <button class="link" onclick={() => (app.page = "standards")}>Standards</button> and new simulations, the launch
        planner and the rule check all use it.
      </p>
    {:else if !diffs.length}
      <p class="ok"><Check size={13} /> Launches from the team's site, <b>{site.name}</b>: {site.altitude}, {site.location}.</p>
    {/if}
  </div>
</div>

<style>
  .site {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    margin: 8px 10px 4px;
    padding: 7px 10px;
    border-radius: var(--radius);
    background: var(--surface-2);
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .site.warn {
    background: var(--warn-soft);
  }
  .site > :global(svg) {
    flex: none;
    margin-top: 2px;
    color: var(--ink-3);
  }
  .site.warn > :global(svg) {
    color: var(--warn);
  }
  .text {
    min-width: 0;
  }
  p {
    margin: 0;
  }
  .gap {
    margin-top: 6px;
  }
  .ok :global(svg) {
    vertical-align: -2px;
    color: var(--ok, #1f8a4c);
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }
  .sm {
    height: 24px;
    padding: 0 8px;
    font-size: calc(12px * var(--text));
  }
  .link {
    border: 0;
    background: none;
    padding: 0;
    color: var(--select);
    text-decoration: underline;
    cursor: pointer;
    font: inherit;
  }
</style>

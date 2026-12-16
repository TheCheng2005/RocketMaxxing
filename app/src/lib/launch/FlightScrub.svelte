<script lang="ts">
  import { Play, Pause } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { compass, sample, type FlightPath } from "./flightPath";
  import { fmt } from "../units.svelte";

  // A time slider under the map: drag it, or play the flight, and the marker on the map follows the rocket. Lift-off,
  // apogee, each parachute opening and landing are marked on it.
  let { path, time = $bindable(0) }: { path: FlightPath; time?: number } = $props();

  let end = $derived(path.t[path.land]);
  let at = $derived(sample(path, time));
  /** The whole flight plays in about 12 s, whatever its length. */
  const PLAY_SECONDS = 12;

  let playing = $state(false);
  let raf = 0, last = 0;
  function frame(ts: number) {
    if (!playing) return;
    const dt = last ? (ts - last) / 1000 : 0;
    last = ts;
    time = Math.min(end, time + (dt * end) / PLAY_SECONDS);
    if (time >= end) playing = false;
    else raf = requestAnimationFrame(frame);
  }
  function toggle() {
    if (playing) return stop();
    if (time >= end) time = 0;
    playing = true;
    last = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    playing = false;
    cancelAnimationFrame(raf);
  }
  onDestroy(stop);

  let marks = $derived.by(() => {
    const p = path;
    const out: { t: number; label: string; short: boolean }[] = [{ t: 0, label: "Lift-off", short: false }, { t: p.t[p.apogee], label: "Apogee", short: false }];
    p.deploys.forEach((i, k) => {
      if (Math.abs(p.t[i] - p.t[p.apogee]) < 0.5) return;
      const what = p.deploys.length === 1 ? "Parachute" : k === p.deploys.length - 1 ? "Main opens" : "Drogue opens";
      out.push({ t: p.t[i], label: what, short: false });
    });
    out.push({ t: end, label: "Landing", short: false });
    return out;
  });
  const pct = (t: number) => `${Math.max(0, Math.min(100, (t / Math.max(1e-9, end)) * 100))}%`;
  // A label that would touch the one before it is left as a tick (its name shows on hover). Measured in pixels, so a
  // narrow map keeps fewer names. Landing always keeps its name.
  let trackW = $state(600);
  let shown = $derived.by(() => {
    const W = Math.max(1, trackW), n = marks.length;
    const span = (k: number): [number, number] => {
      const w = marks[k].label.length * 6.6 + 10, x = (marks[k].t / Math.max(1e-9, end)) * W;
      return k === 0 ? [0, w] : k === n - 1 ? [W - w, W] : [x - w / 2, x + w / 2];
    };
    const keep = marks.map(() => false);
    let prevEnd = -Infinity, prevK = -1;
    for (let k = 0; k < n; k++) {
      const [a, b] = span(k);
      if (a >= prevEnd + 4) {
        keep[k] = true;
        prevEnd = b;
        prevK = k;
      } else if (k === n - 1 && prevK >= 0) {
        keep[prevK] = false;
        keep[k] = true;
      }
    }
    return keep;
  });
</script>

<div class="scrub">
  <button class="btn icon play" onclick={toggle} title={playing ? "Pause" : "Play the flight"} aria-label={playing ? "Pause" : "Play the flight"}>
    {#if playing}<Pause size={15} />{:else}<Play size={15} />{/if}
  </button>
  <div class="track" bind:clientWidth={trackW}>
    <input type="range" min="0" max={end} step="any" value={time} aria-label="Time in the flight"
      oninput={(e) => { stop(); time = Number((e.target as HTMLInputElement).value); }} style:--at={pct(time)} />
    {#each marks as m, k (k)}
      <i class="tick" style:left={pct(m.t)} title="{m.label}, {fmt(m.t, 'TIME', 3)}"></i>
      {#if shown[k]}<span class="tl" class:first={k === 0} class:last={k === marks.length - 1} style:left={pct(m.t)}>{m.label}</span>{/if}
    {/each}
  </div>
  <div class="read">
    <b>{fmt(at.t, "TIME", 3)}</b>
    <span>{fmt(Math.max(0, at.alt), "DISTANCE", 3)} up</span>
    <span>{fmt(Math.abs(at.vz), "VELOCITY", 3)} {at.vz >= 0 ? "up" : "down"}</span>
    <span>{fmt(Math.hypot(at.east, at.north), "DISTANCE", 3)}{Math.hypot(at.east, at.north) >= 1 ? ` ${compass(at.east, at.north)}` : ""} of the pad</span>
  </div>
</div>

<style>
  .scrub {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 12px 22px;
    border: 1px solid var(--line);
    border-top: 0;
    border-radius: 0 0 var(--radius) var(--radius);
    background: var(--surface);
    min-width: 0;
  }
  .play {
    flex: none;
    border-radius: 50%;
  }
  .track {
    position: relative;
    flex: 1;
    min-width: 120px;
    margin: 0 8px;
  }
  input[type="range"] {
    width: 100%;
    margin: 0;
    height: 18px;
    background: transparent;
    appearance: none;
    position: relative;
    z-index: 1;
    cursor: pointer;
  }
  input[type="range"]::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(to right, var(--select) var(--at), var(--surface-3) var(--at));
  }
  input[type="range"]::-moz-range-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(to right, var(--select) var(--at), var(--surface-3) var(--at));
  }
  input[type="range"]::-webkit-slider-thumb {
    appearance: none;
    width: 16px;
    height: 16px;
    margin-top: -6px;
    border-radius: 50%;
    background: var(--surface);
    border: 2px solid var(--select);
    box-shadow: 0 1px 3px rgb(0 0 0 / 30%);
  }
  input[type="range"]::-moz-range-thumb {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--surface);
    border: 2px solid var(--select);
  }
  .tick {
    position: absolute;
    top: 3px;
    width: 2px;
    height: 12px;
    margin-left: -1px;
    background: var(--ink-3);
    pointer-events: auto;
  }
  .tl {
    position: absolute;
    top: 19px;
    transform: translateX(-50%);
    font-size: calc(11px * var(--text));
    color: var(--ink-3);
    white-space: nowrap;
    pointer-events: none;
  }
  .tl.first {
    transform: none;
  }
  .tl.last {
    transform: translateX(-100%);
  }
  .read {
    display: flex;
    flex-wrap: wrap;
    gap: 0 10px;
    justify-content: flex-end;
    font-variant-numeric: tabular-nums;
    color: var(--ink-2);
    font-size: calc(12.5px * var(--text));
    flex: 0 1 auto;
    min-width: 0;
  }
  .read b {
    color: var(--ink);
  }
</style>

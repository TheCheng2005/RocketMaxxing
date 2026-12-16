<script lang="ts">
  import { fmt, num } from "../units.svelte";

  // A motor's thrust curve on its card: thrust against time, with the peak and the end of the curve labelled. Light: a
  // few dozen points as one SVG path that stretches with the card.
  let { time, thrust, height = 120 }: { time: number[]; thrust: number[]; height?: number } = $props();

  const W = 400;
  const PAD = { l: 6, r: 6, t: 18, b: 18 };
  let tMax = $derived(Math.max(...time, 1e-9));
  let fMax = $derived(Math.max(...thrust, 1e-9));
  const x = (t: number) => PAD.l + (t / tMax) * (W - PAD.l - PAD.r);
  let y = $derived((f: number) => PAD.t + (1 - f / fMax) * (height - PAD.t - PAD.b));
  let line = $derived(time.map((t, i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(thrust[i]).toFixed(1)}`).join(""));
  let area = $derived(line + `L${x(time[time.length - 1]).toFixed(1)},${y(0).toFixed(1)}L${x(time[0]).toFixed(1)},${y(0).toFixed(1)}Z`);
</script>

{#if time.length > 1}
  <figure class="curve" aria-label="Thrust curve: peak {fmt(fMax, 'FORCE')} over {num(tMax, 3)} s">
    <svg viewBox="0 0 {W} {height}" preserveAspectRatio="none" style:height="{height}px" role="img">
      <line class="base" x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} />
      <path class="area" d={area} />
      <path class="line" d={line} vector-effect="non-scaling-stroke" />
    </svg>
    <!-- Labels outside the stretched drawing, so the text is never squashed. -->
    <span class="lbl top">Peak {fmt(fMax, "FORCE")}</span>
    <span class="lbl left">0 s</span>
    <span class="lbl right">{num(tMax, 3)} s</span>
  </figure>
{/if}

<style>
  .curve {
    position: relative;
    margin: 0;
    min-width: 0;
  }
  svg {
    display: block;
    width: 100%;
  }
  .base {
    stroke: var(--line-strong);
    stroke-width: 1;
    vector-effect: non-scaling-stroke;
  }
  .area {
    fill: color-mix(in srgb, #e8590c 16%, transparent);
  }
  .line {
    fill: none;
    stroke: #e8590c;
    stroke-width: calc(2 * var(--plot-line, 1));
    stroke-linejoin: round;
  }
  .lbl {
    position: absolute;
    font-size: calc(11px * var(--text));
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .top {
    top: 0;
    left: 6px;
  }
  .left {
    bottom: 0;
    left: 6px;
  }
  .right {
    bottom: 0;
    right: 6px;
  }
</style>

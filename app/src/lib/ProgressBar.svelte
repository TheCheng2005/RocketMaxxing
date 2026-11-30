<script lang="ts">
  import { onDestroy, untrack } from "svelte";

  // How far a long run has got: a bar filled to the share done (from the engine's own count of flights, frames or
  // simulations), what it is doing, and the time left, worked out from how fast it has been going lately. When the
  // total is not known (a download, a solver running), the bar moves without a share and the time so far shows.
  let { value = null, text = "", started }: {
    /** The share done, 0 to 1; null when it cannot be known. */
    value?: number | null;
    /** What it is doing: "120 of 500 flights simulated", "Running CalculiX". */
    text?: string;
    /** When the run started (performance.now()). */
    started: number;
  } = $props();

  let now = $state(performance.now());
  const tick = setInterval(() => (now = performance.now()), 500);
  onDestroy(() => clearInterval(tick));

  // The bar never goes back (a total that grows would pull it back) and holds short of full until the run ends.
  let shown = $state(0);
  let samples: [number, number][] = [];
  let eta = $state<number | null>(null);
  $effect(() => {
    const v = value;
    if (v === null || !Number.isFinite(v)) return;
    untrack(() => advance(v));
  });
  let etaAt = 0; // when eta was worked out
  function advance(v: number) {
    const f = Math.max(shown, Math.min(0.98, Math.max(0, v)));
    const t = performance.now();
    if (f <= shown && samples.length) return; // nothing new (the same answer again, or a total that grew)
    samples.push([t, f]);
    shown = f;
    // The rate over the last ten seconds or so (the first seconds run slower while the engine warms up).
    while (samples.length > 2 && t - samples[1][0] > 10000) samples.shift();
    const [t0, f0] = samples[0];
    const rate = (f - f0) / Math.max(1, t - t0);
    const raw = rate > 0 ? (1 - f) / rate : null;
    if (raw === null || f < 0.03 || t - started < 2000) return;
    // Blended with the last estimate, counted down to now, so it does not jump about.
    const before = eta === null ? null : Math.max(0, eta - (t - etaAt));
    eta = before === null ? raw : 0.6 * before + 0.4 * raw;
    etaAt = t;
  }

  // Counting down between answers, so the time left does not freeze.
  let left = $derived(eta === null ? null : Math.max(0, eta - (now - etaAt)));

  function dur(ms: number): string {
    const s = Math.round(ms / 1000);
    if (s < 60) return `${s} s`;
    const m = Math.floor(s / 60);
    return m < 60 ? `${m} min ${String(s % 60).padStart(2, "0")} s` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
  }
  function about(ms: number): string {
    const s = ms / 1000;
    if (s < 5) return "a few seconds left";
    if (s < 60) return `about ${Math.ceil(s / 5) * 5} s left`;
    if (s < 3600) return `about ${Math.round(s / 60)} min left`;
    return `about ${(s / 3600).toFixed(1)} h left`;
  }
  let known = $derived(value !== null && Number.isFinite(value));
</script>

<div class="progress">
  <div class="track" role="progressbar" aria-label={text || "Working"} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={known ? Math.round(shown * 100) : undefined} class:unknown={!known}>
    <div class="fill" style:width={known ? `${shown * 100}%` : undefined}></div>
  </div>
  <div class="line">
    <span class="what">{text || "Working…"}</span>
    <span class="nums">
      {#if known}<b>{Math.round(shown * 100)}%</b>{/if}
      {#if known && left !== null}<span>{about(left)}</span>{:else}<span>{dur(now - started)}</span>{/if}
    </span>
  </div>
</div>

<style>
  .progress {
    display: flex;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
    width: 100%;
  }
  .track {
    position: relative;
    height: 6px;
    border-radius: 3px;
    background: var(--surface-3);
    overflow: hidden;
  }
  .fill {
    height: 100%;
    border-radius: 3px;
    background: var(--select);
    transition: width 0.35s ease-out;
  }
  /* No share known: a segment sweeping across. */
  .unknown .fill {
    position: absolute;
    width: 30%;
    animation: sweep 1.4s ease-in-out infinite;
  }
  @keyframes sweep {
    0% {
      left: -30%;
    }
    100% {
      left: 100%;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .unknown .fill {
      animation: none;
      left: 0;
      width: 100%;
      opacity: 0.35;
    }
  }
  .line {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: calc(12px * var(--text));
    color: var(--ink-2);
  }
  .what {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .nums {
    display: flex;
    gap: 10px;
    flex: none;
    font-variant-numeric: tabular-nums;
  }
  .nums b {
    color: var(--ink);
  }
</style>

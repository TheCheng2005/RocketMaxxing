<script lang="ts">
  import { onMount } from "svelte";
  import L from "leaflet";
  import "leaflet/dist/leaflet.css";
  import { tileUrl } from "../api";
  import type { Plan } from "./store.svelte";
  import { compass, offset, type FlightPath } from "./flightPath";
  import { fmt, toShown, toSi } from "../units.svelte";

  // The launch plan on a map: satellite imagery (or the street map), the pad, the landing areas holding 50, 95 and 99%
  // of the flights, every landing, and the flight in the forecast as it stands. Tiles come through the app, which keeps
  // them, so a site looked at once still shows at the field without internet.
  // Before a plan is made, the selected simulation's own flight (in its own wind): its path from the pad, where it
  // reaches apogee, opens each parachute and lands, with rings at round distances from the pad.
  let {
    plan,
    site,
    radius = NaN,
    flight = null,
    wind = null,
    now = null,
  }: {
    plan: Plan | null;
    site: [number, number] | null;
    radius?: number;
    flight?: { path: FlightPath; pad: [number, number] } | null;
    /** The simulation's wind: speed (m/s), direction it comes from (radians), turbulence (0 to 1). */
    wind?: { speed: number; from: number; turbulence: number } | null;
    /** Where the time slider has the rocket, east and north of the pad (m). */
    now?: { east: number; north: number } | null;
  } = $props();

  let host: HTMLDivElement;
  let map: L.Map | null = null;
  let layer: L.LayerGroup | null = null;
  let nowLayer: L.LayerGroup | null = null;
  let labelLayer: L.LayerGroup | null = null;
  let legendEl: HTMLDivElement | null = null;
  let windEl: HTMLDivElement | null = null;
  let ready = $state(false);

  // Colours that read on satellite imagery and on the street map.
  const RING = { 50: "#34d399", 95: "#f8fafc", 99: "#f87171" } as Record<number, string>;
  const TRACK = "#60a5fa";
  const DOT = "#facc15";
  const PATH = "#fb7a2f";
  // How each part of the flight is drawn: powered and coasting up, under the first parachute, under the last.
  const DASH = { up: undefined, drogue: "9 7", main: "1.5 7" } as const;

  onMount(() => {
    map = L.map(host, { preferCanvas: true, zoomControl: true, attributionControl: true, worldCopyJump: true });
    const satellite = L.tileLayer(tileUrl("satellite"), {
      maxZoom: 19,
      attribution: "Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    });
    const street = L.tileLayer(tileUrl("map"), { maxZoom: 19, attribution: "© OpenStreetMap contributors" });
    satellite.addTo(map);
    L.control.layers({ Satellite: satellite, Map: street }, undefined, { position: "topright" }).addTo(map);
    L.control.scale({ imperial: true, metric: true }).addTo(map);
    const legend = new L.Control({ position: "bottomright" });
    legend.onAdd = () => (legendEl = L.DomUtil.create("div", "legend") as HTMLDivElement);
    legend.addTo(map);
    const windBox = new L.Control({ position: "topleft" });
    windBox.onAdd = () => (windEl = L.DomUtil.create("div", "windbox") as HTMLDivElement);
    windBox.addTo(map);
    layer = L.layerGroup().addTo(map);
    nowLayer = L.layerGroup().addTo(map);
    labelLayer = L.layerGroup().addTo(map);
    map.on("zoomend resize", () => labelPad && placeLabels());
    map.setView(site ?? [45, -80], site ? 13 : 4);
    const ro = new ResizeObserver(() => map?.invalidateSize());
    ro.observe(host);
    ready = true;
    return () => {
      ro.disconnect();
      map?.remove();
      map = null;
      ready = false;
    };
  });

  /** Two rings at round distances (in the distance unit shown), both inside the farthest the flight goes. */
  function rings(farthest: number): number[] {
    const shown = toShown(Math.max(farthest, 1), "DISTANCE");
    const want = shown / 2;
    const p = 10 ** Math.floor(Math.log10(want));
    const step = [10, 5, 2.5, 2, 1].map((k) => k * p).find((s) => s <= want) ?? p;
    return [step, 2 * step].map((v) => toSi(v, "DISTANCE"));
  }
  // The flight's labels are placed once the map is fitted, and again after each zoom: each takes the first side of its
  // point (its own, the other, right, left) where it touches no label already placed, so none sit on top of another.
  // Ring labels then go where their ring is on screen, clear of the others and away from the flight's line.
  type Side = "top" | "bottom" | "right" | "left";
  let pointLabels: { at: [number, number]; text: string; prefer: Side; gap: number }[] = [];
  let ringLabels: { r: number; text: string }[] = [];
  let away = 0;
  let labelPad: [number, number] | null = null;
  let measureCtx: CanvasRenderingContext2D | null = null;
  function textW(t: string) {
    measureCtx ??= document.createElement("canvas").getContext("2d");
    if (!measureCtx) return t.length * 7;
    measureCtx.font = `600 12px ${getComputedStyle(host).fontFamily}`;
    return measureCtx.measureText(t).width;
  }
  type Box = [number, number, number, number];
  const hits = (a: Box, b: Box) => a[0] < b[2] + 3 && b[0] < a[2] + 3 && a[1] < b[3] + 2 && b[1] < a[3] + 2;
  function boxAt(x: number, y: number, w: number, h: number, side: Side | "center", gap: number): Box {
    const g = gap + 6; // Leaflet keeps a tooltip 6 px further out than its offset (room for its pointer)
    if (side === "top") return [x - w / 2, y - g - h, x + w / 2, y - g];
    if (side === "bottom") return [x - w / 2, y + g, x + w / 2, y + g + h];
    if (side === "right") return [x + g, y - h / 2, x + g + w, y + h / 2];
    if (side === "left") return [x - g - w, y - h / 2, x - g, y + h / 2];
    return [x - w / 2, y - h / 2, x + w / 2, y + h / 2];
  }
  const OFFSET: Record<Side, (g: number) => [number, number]> = {
    top: (g) => [0, -g], bottom: (g) => [0, g], right: (g) => [g, 0], left: (g) => [-g, 0],
  };
  const OTHER: Record<Side, Side> = { top: "bottom", bottom: "top", right: "left", left: "right" };
  function placeLabels() {
    if (!map || !labelLayer || !labelPad) return;
    labelLayer.clearLayers();
    const size = { x: host.clientWidth, y: host.clientHeight }, H = 20;
    const placed: Box[] = [];
    const inView = (b: Box) => b[0] >= 4 && b[1] >= 4 && b[2] <= size.x - 4 && b[3] <= size.y - 4;
    // The pad's own label sits to its left.
    const pp = map.latLngToContainerPoint(labelPad);
    placed.push(boxAt(pp.x, pp.y, textW("Pad") + 16, H, "left", 8));
    // No label covers a point of the flight (or the pad).
    for (const at of [labelPad, ...pointLabels.map((l) => l.at)]) {
      const q = map.latLngToContainerPoint(at);
      placed.push([q.x - 8, q.y - 8, q.x + 8, q.y + 8]);
    }
    for (const l of pointLabels) {
      const q = map.latLngToContainerPoint(l.at), w = textW(l.text) + 16;
      const order: Side[] = [l.prefer, OTHER[l.prefer], "right", "left"];
      const side = order.find((sd) => { const b = boxAt(q.x, q.y, w, H, sd, l.gap); return inView(b) && !placed.some((o) => hits(o, b)); }) ?? l.prefer;
      placed.push(boxAt(q.x, q.y, w, H, side, l.gap));
      const lb = label(l.text, side, OFFSET[side](l.gap));
      L.tooltip(lb.opts).setLatLng(l.at).setContent(lb.text).addTo(labelLayer);
    }
    const view = map.getBounds().pad(-0.06);
    for (const { r, text } of ringLabels) {
      const w = textW(text) + 16;
      for (const turn of [60, -60, 90, -90, 120, -120, 35, -35, 150, -150, 180]) {
        const b = ((away + turn) * Math.PI) / 180;
        const at = offset(labelPad, r * Math.sin(b), r * Math.cos(b));
        if (!view.contains(at)) continue;
        const q = map.latLngToContainerPoint(at), box = boxAt(q.x, q.y, w, H, "center", 0);
        if (placed.some((o) => hits(o, box))) continue;
        placed.push(box);
        const lb = label(text, "center", [0, 0], "fl-lbl ring");
        L.tooltip(lb.opts).setLatLng(at).setContent(lb.text).addTo(labelLayer);
        break;
      }
    }
  }

  const label = (text: string, dir: L.Direction, off: [number, number], cls = "fl-lbl") =>
    ({ text, opts: { permanent: true, direction: dir, offset: off, className: cls, interactive: false } as L.TooltipOptions });

  function drawFlight(f: { path: FlightPath; pad: [number, number] }, bounds: L.LatLngExpression[]) {
    const p = f.path;
    const pt = (i: number) => offset(f.pad, p.east[i], p.north[i]);
    const span = (a: number, b: number) => {
      const out: [number, number][] = [];
      for (let i = a; i <= b; i++) out.push(pt(i));
      return out;
    };
    const last = p.deploys.length ? p.deploys[p.deploys.length - 1] : p.land;
    // Up to apogee; then under the first parachute; then under the last.
    const upTo = Math.max(p.apogee, 1);
    const parts: [L.LatLngExpression[], string | undefined][] = [[span(0, upTo), DASH.up]];
    if (p.deploys.length > 1 && last > upTo) parts.push([span(upTo, last), DASH.drogue], [span(last, p.land), DASH.main]);
    else parts.push([span(upTo, p.land), p.deploys.length ? DASH.main : DASH.drogue]);
    let farthest = 0, fi = 0;
    for (let i = 0; i <= p.land; i++) {
      const d = Math.hypot(p.east[i], p.north[i]);
      if (d > farthest) [farthest, fi] = [d, i];
    }
    away = (Math.atan2(p.east[fi], p.north[fi]) * 180) / Math.PI;
    ringLabels = [];
    for (const r of rings(farthest)) {
      L.circle(f.pad, { radius: r, color: "#fff", weight: 1.2, opacity: 0.75, dashArray: "4 6", fill: false, interactive: false }).addTo(layer!);
      ringLabels.push({ r, text: fmt(r, "DISTANCE", 3) });
    }
    for (const [pts, dash] of parts) {
      if (pts.length < 2) continue;
      L.polyline(pts, { color: "#000", weight: 6.5, opacity: 0.35, dashArray: dash, interactive: false }).addTo(layer!);
      L.polyline(pts, { color: PATH, weight: 4, opacity: 1, dashArray: dash, interactive: false }).addTo(layer!);
      pts.forEach((q) => bounds.push(q));
    }
    const dot = (i: number, r = 5) => L.circleMarker(pt(i), { radius: r, color: "#fff", weight: 2, fillColor: PATH, fillOpacity: 1 }).addTo(layer!);
    // Landing first: it is the one the team looks for, so it gets its own side whatever else is near.
    const d = Math.hypot(p.east[p.land], p.north[p.land]);
    pointLabels = [{ at: pt(p.land), text: `Lands ${fmt(d, "DISTANCE", 3)} ${compass(p.east[p.land], p.north[p.land])}`, prefer: "top", gap: 10 }];
    p.deploys.forEach((i, k) => {
      const what = p.deploys.length === 1 ? "Parachute opens" : k === p.deploys.length - 1 ? "Main opens" : "Drogue opens";
      // The opening at apogee is already marked there.
      if (Math.abs(i - p.apogee) <= 2) return;
      pointLabels.push({ at: pt(i), text: `${what} at ${fmt(p.alt[i], "DISTANCE", 3)}`, prefer: "bottom", gap: 8 });
      dot(i);
    });
    pointLabels.push({ at: pt(p.apogee), text: `Apogee ${fmt(p.alt[p.apogee], "DISTANCE")}`, prefer: "top", gap: 8 });
    dot(p.apogee);
    dot(p.land, 7);
    labelPad = f.pad;
  }

  $effect(() => {
    const p = plan, r = radius, f = flight;
    const s: [number, number] | null = p ? [p.site.latitude, p.site.longitude] : site ?? f?.pad ?? null;
    if (!ready || !map || !layer) return;
    layer.clearLayers();
    labelLayer?.clearLayers();
    labelPad = null;
    const bounds: L.LatLngExpression[] = [];
    if (!p && f) drawFlight(f, bounds);
    if (s) {
      L.circleMarker(s, { radius: 7, color: "#fff", weight: 3, fillColor: "#0f172a", fillOpacity: 1 })
        .bindTooltip("Pad", { direction: "left", offset: [-8, 0], permanent: !p && !!f, className: !p && f ? "fl-lbl" : "" })
        .addTo(layer);
      bounds.push(s);
      if (Number.isFinite(r) && r > 0) {
        L.circle(s, { radius: r, color: "#fbbf24", weight: 2, dashArray: "6 6", fill: false }).bindTooltip("Recovery area").addTo(layer);
      }
    }
    if (p) {
      for (const a of p.landing) {
        for (const pt of a.points) {
          L.circleMarker(pt, { radius: 2.5, color: "#422006", weight: 0.5, fillColor: DOT, fillOpacity: 0.85 }).addTo(layer);
        }
        for (const ring of [...a.areas].reverse()) {
          L.polygon(ring.polygon, {
            color: RING[ring.percent] ?? "#fff",
            weight: ring.percent === 95 ? 3 : 2,
            dashArray: ring.percent === 99 ? "8 6" : undefined,
            fill: false,
          })
            .bindTooltip(`${ring.percent}% of ${a.branch} landings: ${ring.size}`, { sticky: true })
            .addTo(layer);
          ring.polygon.forEach((q) => bounds.push(q));
        }
      }
      for (const t of p.forecastAsIs?.tracks ?? []) {
        const ground = t.path.map((q) => [q[0], q[1]] as [number, number]);
        L.polyline(ground, { color: TRACK, weight: 2.5, opacity: 0.95 }).addTo(layer);
        ground.forEach((q) => bounds.push(q));
        L.circleMarker([t.apogee[0], t.apogee[1]], { radius: 5, color: "#0f172a", weight: 1.5, fillColor: TRACK, fillOpacity: 1 })
          .bindTooltip(`${t.branch}: apogee ${Math.round(t.apogee[2])} m above the pad`, { direction: "top" })
          .addTo(layer);
        if (t.landing) {
          L.circleMarker(t.landing, { radius: 5, color: "#0f172a", weight: 1.5, fillColor: "#f8fafc", fillOpacity: 1 })
            .bindTooltip(`${t.branch} lands here in the forecast as is (${t.landingFromPad ?? ""})`, { direction: "top" })
            .addTo(layer);
        }
      }
    }
    // The flight's labels sit above and below its line: room is kept for them, and for the wind box and the legend.
    if (bounds.length > 1)
      map.fitBounds(L.latLngBounds(bounds), !p && f ? { paddingTopLeft: [60, 110], paddingBottomRight: [60, 130], maxZoom: 17, animate: false } : { padding: [30, 30], maxZoom: 16 });
    else if (s) map.setView(s, Math.max(map.getZoom(), 12));
    if (!p && f) placeLabels();
  });

  // The rocket where the time slider has it.
  $effect(() => {
    const n = now, f = flight;
    if (!ready || !nowLayer) return;
    nowLayer.clearLayers();
    if (!n || !f || plan) return;
    const at = offset(f.pad, n.east, n.north);
    L.circleMarker(at, { radius: 12, color: "#2563c9", weight: 2, fillColor: "#2563c9", fillOpacity: 0.25, interactive: false }).addTo(nowLayer);
    L.circleMarker(at, { radius: 4.5, color: "#fff", weight: 2, fillColor: "#2563c9", fillOpacity: 1, interactive: false }).addTo(nowLayer);
  });

  // The legend says what is drawn: the plan's landing areas, or the simulation's own flight.
  $effect(() => {
    const p = plan, f = flight;
    if (!ready || !legendEl) return;
    if (p || !f) {
      legendEl.innerHTML = `<div><i style="border-color:${RING[50]}"></i>50% of landings</div>
        <div><i style="border-color:${RING[95]}"></i>95% of landings</div>
        <div><i style="border-color:${RING[99]};border-style:dashed"></i>99% of landings</div>
        <div><i class="dot" style="background:${DOT}"></i>One flight's landing</div>
        <div><i class="line" style="background:${TRACK}"></i>Flight in the forecast as is</div>`;
      return;
    }
    const two = f.path.deploys.length > 1;
    const line = (dash: string | undefined, text: string) =>
      `<span class="ph"><svg width="24" height="6"><line x1="1" y1="3" x2="23" y2="3" stroke="${PATH}" stroke-width="3" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/></svg>${text}</span>`;
    legendEl.innerHTML = `<div class="lh">The simulation, in its own wind</div>
      <div class="phs">${line(DASH.up, "Ascent")}${two ? line(DASH.drogue, "Drogue") + line(DASH.main, "Main") : line(f.path.deploys.length ? DASH.main : DASH.drogue, "Descent")}</div>
      <div class="sub">Plan the launch to add the forecast's landing areas.</div>`;
  });

  // The wind the simulation flies in: where it blows to, its speed and where it comes from.
  $effect(() => {
    const w = wind, show = !plan && !!flight && !!wind;
    if (!ready || !windEl) return;
    windEl.style.display = show ? "" : "none";
    if (!show || !w) return;
    const from = ((((w.from * 180) / Math.PI) % 360) + 360) % 360;
    const word = compass(Math.sin((from * Math.PI) / 180), Math.cos((from * Math.PI) / 180));
    const calm = w.speed < 0.05;
    windEl.innerHTML = `<svg width="30" height="30" viewBox="-15 -15 30 30" aria-hidden="true"><circle r="14" fill="none" stroke="#cbd5e1"/>
      ${calm ? "" : `<g transform="rotate(${from + 180})"><path d="M0 9 L0 -9 M0 -9 L-4.5 -3.5 M0 -9 L4.5 -3.5" stroke="#0f172a" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>`}</svg>
      <div><b>Wind ${fmt(w.speed, "VELOCITY", 3)}</b><span>${calm ? "calm" : `from the ${word} (${Math.round(from)}°)`}${w.turbulence > 0 ? `, ${Math.round(w.turbulence * 100)}% gusts` : ""}</span></div>`;
  });
</script>

<div class="map" bind:this={host} aria-label="Map of the launch site and where the rocket lands"></div>

<style>
  .map {
    /* Leaflet stacks its panes and controls at z-index 400 to 1000: kept inside the map, under the app's dialogs. */
    isolation: isolate;
    flex: 1;
    min-height: 320px;
    border-radius: var(--radius);
    overflow: hidden;
    background: #1e293b;
  }
  .map :global(.legend) {
    padding: 6px 8px;
    border-radius: 6px;
    background: rgb(255 255 255 / 92%);
    color: #0f172a;
    font-size: 12px;
    line-height: 1.6;
    max-width: 260px;
  }
  .map :global(.legend i) {
    display: inline-block;
    width: 14px;
    height: 10px;
    margin-right: 6px;
    border: 2px solid;
    border-radius: 50%;
    vertical-align: middle;
    background: #475569;
  }
  .map :global(.legend i.dot) {
    width: 8px;
    height: 8px;
    margin: 0 9px 0 3px;
    border: 1px solid #422006;
  }
  .map :global(.legend i.line) {
    height: 3px;
    border: none;
    border-radius: 2px;
  }
  .map :global(.legend .lh) {
    font-weight: 600;
  }
  .map :global(.legend .phs) {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
  }
  .map :global(.legend .ph) {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .map :global(.legend .sub) {
    color: #475569;
    line-height: 1.35;
    margin-top: 3px;
  }
  .map :global(.windbox) {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 10px 5px 6px;
    border-radius: 6px;
    background: rgb(255 255 255 / 94%);
    color: #0f172a;
    font-size: 12px;
    line-height: 1.35;
    box-shadow: 0 1px 5px rgb(0 0 0 / 30%);
  }
  .map :global(.windbox div) {
    display: flex;
    flex-direction: column;
  }
  .map :global(.windbox span) {
    color: #475569;
  }
  .map :global(.fl-lbl) {
    padding: 1px 7px;
    border: 0;
    border-radius: 5px;
    background: rgb(255 255 255 / 94%);
    color: #0f172a;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    box-shadow: 0 1px 4px rgb(0 0 0 / 30%);
  }
  .map :global(.fl-lbl::before) {
    display: none;
  }
  .map :global(.fl-lbl.ring) {
    background: rgb(0 0 0 / 45%);
    color: #fff;
    font-weight: 500;
    box-shadow: none;
  }
</style>

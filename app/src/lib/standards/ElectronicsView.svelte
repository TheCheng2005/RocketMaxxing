<script lang="ts">
  import ValueRow from "./ValueRow.svelte";
  import ListTable from "./ListTable.svelte";
  import { at, type Json } from "./std";
  import type { StdData } from "./types";
  import { call } from "../api";
  import { app } from "../state.svelte";

  // Electronics: batteries and cameras (checked in the power budget), sensors, altimeter settings and the tracker radio.
  let { std, set }: { std: StdData; set: (path: string[], value: Json) => void } = $props();
  const E = (...k: string[]) => ["electronics", ...k];

  const wh = (o: Record<string, Json>) => (Number(o.voltage) || 0) * (Number(o.capacityMah) || 0) / 1000;
  let circuits = $derived((at(std.merged, E("power", "circuits")) ?? []) as Record<string, Json>[]);
  let cameras = $derived((at(std.merged, E("cameras")) ?? []) as Record<string, Json>[]);
  let total = $derived([...circuits, ...cameras].reduce((a, o) => a + wh(o), 0));
  let limits = $derived(at(std.merged, ["ruleset"]) === "launch-canada-2027");

  // The power budget's verdict per circuit, for the open design (it flies the simulation).
  let status = $state<Record<string, string>>({});
  async function check() {
    if (!app.design) return;
    const r = await call<{ circuits: { circuit: string; status: string }[] }>("power_budget", { designId: app.design.designId }).catch(() => null);
    status = Object.fromEntries((r?.circuits ?? []).map((c) => [c.circuit.replace(/ \(.*\)$/, ""), c.status]));
  }
  $effect(() => {
    void std.merged;
    check();
  });
</script>

{#snippet energy(o: Record<string, Json>)}
  {wh(o).toFixed(2)} Wh
  {#if status[String(o.name)]}<span class="st {status[String(o.name)]}">{status[String(o.name)]}</span>{/if}
{/snippet}

<h2>Electronics</h2>
<p class="lead">Batteries, cameras, sensors, altimeters and the tracker.</p>

<h3>Batteries</h3>
<ListTable {std} {set} path={E("power", "circuits")} addLabel="Add circuit" extraHead="Energy"
  cols={[["name", "Circuit", "e.g. Primary altimeter"], ["battery", "Battery", "e.g. 2S LiPo 130 mAh"], ["voltage", "V", "7.4"], ["capacityMah", "mAh", "130"], ["currentMa", "Draw mA", "12"], ["pyroChannels", "Pyro", "2"]]}
  blank={{ name: "", battery: "", voltage: null, capacityMah: null, currentMa: null, pyroChannels: 0 }} extra={energy} />

<h3>Cameras</h3>
<ListTable {std} {set} path={E("cameras")} addLabel="Add camera" extraHead="Energy"
  cols={[["name", "Camera", "e.g. RunCam Split 4"], ["battery", "Battery", "e.g. 1S LiPo 1000 mAh"], ["voltage", "V", "3.7"], ["capacityMah", "mAh", "1000"], ["currentMa", "Draw mA", "250"]]}
  blank={{ name: "", battery: "", voltage: null, capacityMah: null, currentMa: null }} extra={energy} />
<p class="note">
  {total.toFixed(1)} Wh on board{limits ? " of 25 Wh · each battery ≤ 10 Wh and ≤ 3× what it needs (Supplement 1.2.6) · video never on a flight computer's circuit (1.2.3)" : ""}.
</p>

<h3>Power budget</h3>
<div class="box">
  <ValueRow {std} {set} path={E("power", "padWait")} label="Time on the pad" sub="armed" used="Power budget" />
  <ValueRow {std} {set} path={E("power", "recoveryTime")} label="Time until found" sub="after landing" used="Power budget" />
  <ValueRow {std} {set} path={E("power", "capacityDerating")} label="Capacity derating" sub="usable fraction" used="Power budget" />
  <ValueRow {std} {set} path={E("power", "ematch", "resistance")} label="E-match resistance" sub="bridge, ohm" used="Power budget" />
  <ValueRow {std} {set} path={E("power", "ematch", "allFireCurrent")} label="E-match all-fire current" sub="A" used="Power budget" />
  <ValueRow {std} {set} path={E("power", "ematch", "wiringResistance")} label="Wiring resistance" sub="ohm" used="Power budget" />
  <ValueRow {std} {set} path={E("power", "ematch", "currentMargin")} label="Firing current margin" sub="× all-fire" used="Power budget" />
</div>

<h3>Sensors</h3>
<ListTable {std} {set} path={E("sensors")} addLabel="Add sensor"
  cols={[["name", "Sensor", "e.g. Barometer, BMP390"], ["type", "Type", "accelerometer"], ["range", "Range", "16"], ["min", "Min", ""], ["max", "Max", ""], ["noise", "Noise", "0.005"], ["units", "Units", "g"]]}
  blank={{ id: "", name: "", type: "", range: null, noise: null, units: "" }} />

<h3>Altimeters</h3>
<div class="box">
  <ValueRow {std} {set} path={E("altimeter", "backupDrogueDelay")} label="Backup drogue delay" sub="after apogee" used="Altimeter settings" />
  <ValueRow {std} {set} path={E("altimeter", "backupMainOffset")} label="Backup main offset" sub="below the primary" used="Altimeter settings" />
  <ValueRow {std} {set} path={E("altimeter", "baroUnreliableAboveMach")} label="Baro lockout above" sub="Mach" used="Altimeter settings · Sensor ranges" />
  <ValueRow {std} {set} path={E("altimeter", "machLockoutMargin")} label="Lockout margin" used="Altimeter settings" />
</div>

<h3>Tracker radio</h3>
<div class="box">
  <ValueRow {std} {set} path={E("radio", "frequencyMhz")} label="Frequency" sub="MHz" used="Radio link" />
  <ValueRow {std} {set} path={E("radio", "txPowerDbm")} label="Transmit power" sub="dBm" used="Radio link" />
  <ValueRow {std} {set} path={E("radio", "txAntennaGainDbi")} label="Rocket antenna" sub="dBi" used="Radio link" />
  <ValueRow {std} {set} path={E("radio", "rxAntennaGainDbi")} label="Ground antenna" sub="dBi" used="Radio link" />
  <ValueRow {std} {set} path={E("radio", "rxSensitivityDbm")} label="Receiver sensitivity" sub="dBm" used="Radio link" />
  <ValueRow {std} {set} path={E("radio", "lossesDb")} label="Losses" sub="dB" used="Radio link" />
  <ValueRow {std} {set} path={E("radio", "requiredMarginDb")} label="Margin wanted" sub="dB" used="Radio link" />
  <ValueRow {std} {set} path={E("radio", "groundStationHeight")} label="Ground antenna height" used="Radio link" />
  <ValueRow {std} {set} path={E("radio", "rocketAntennaHeightOnGround")} label="Rocket antenna on the ground" sub="height" used="Radio link" />
</div>

<style>
  h2 {
    font-size: calc(15px * var(--text));
    margin: 0 0 2px;
  }
  h3 {
    font-size: calc(13px * var(--text));
    color: var(--ink-2);
    margin: 18px 0 6px;
  }
  .lead {
    margin: 0 0 6px;
    color: var(--ink-2);
  }
  .box {
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .note {
    margin: 6px 0 0;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
  }
  .st {
    display: inline-block;
    margin-left: 6px;
    font-size: calc(10.5px * var(--text));
    font-weight: 600;
    padding: 0 5px;
    border-radius: 4px;
    background: var(--surface-2);
    color: var(--ink-3);
  }
  .st.PASS {
    background: var(--good-soft, #e3f4ea);
    color: var(--good, #1f8a4c);
  }
  .st.WARN {
    background: var(--warn-soft);
    color: var(--warn);
  }
  .st.FAIL {
    background: var(--bad-soft);
    color: var(--bad);
  }
</style>

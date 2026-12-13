<script lang="ts">
  import ValueRow from "./ValueRow.svelte";
  import NamedTable from "./NamedTable.svelte";
  import TeamMaterials from "./TeamMaterials.svelte";
  import type { Json } from "./std";
  import type { StdData } from "./types";

  // Recovery: the team's hardware and its ratings, and the factors the recovery checks use.
  let { std, set }: { std: StdData; set: (path: string[], value: Json) => void } = $props();
  const R = (k: string) => ["recovery", k];
</script>

<h2>Recovery</h2>
<p class="lead">Hardware ratings and the factors the recovery checks use.</p>

<h3>Shear pins</h3>
<NamedTable {std} {set} path={R("shearPins")} head="Pin" cols={[["strength", "Strength per pin", "e.g. 140 N"], ["source", "Source", "test or datasheet"]]} adding="New pin, e.g. 2-56 nylon" />

<h3>Harness hardware</h3>
<NamedTable {std} {set} path={R("harness")} head="Part" cols={[["ratedLoad", "Rated load", "e.g. 1500 lbf"], ["source", "Source", "maker, part number"]]} adding="New part, e.g. Quick link 5 mm" />
<p class="note">The weakest rated part is checked against the peak opening load × the harness safety factor.</p>

<h3>Shock cord</h3>
<div class="box">
  <ValueRow {std} {set} path={[...R("shockCord"), "width"]} label="Width" used="Recovery bay fit" />
  <ValueRow {std} {set} path={[...R("shockCord"), "thickness"]} label="Thickness" used="Recovery bay fit" />
</div>

<h3>Cloth and cord</h3>
<div class="box"><TeamMaterials kinds={["surface", "line"]} /></div>

<h3>Packing</h3>
<div class="box">
  <ValueRow {std} {set} path={R("packingFactor")} label="Packing factor" sub="packed volume ÷ calculated" used="Recovery bay fit" />
</div>
<NamedTable {std} {set} path={R("measuredPackingFactors")} head="Measured bay" cols={[["", "Factor", "e.g. 1.3"]]} adding="New bay, e.g. 2027 main bay" />

<h3>Opening loads</h3>
<div class="box">
  <ValueRow {std} {set} path={R("openingForceCoefficient")} label="Opening force coefficient" sub="Cx in F = Cx · q · CdA" used="Recovery loads · Opening shock" />
  <ValueRow {std} {set} path={R("openingLoadMethod")} label="Opening load method" used="Recovery loads"
    options={[["infinite_mass", "Infinite mass (Cx)"], ["finite_mass", "Finite mass (Knacke)"], ["max", "The larger of the two"]]} />
  <ValueRow {std} {set} path={R("canopyFillConstant")} label="Canopy fill constant" sub="n in fill time = n · D / v" used="Opening shock" />
  <ValueRow {std} {set} path={R("inflationExponent")} label="Inflation exponent" sub="canopy area growth" used="Opening shock" />
  <ValueRow {std} {set} path={R("harnessSafetyFactor")} label="Harness safety factor" sub="on the peak load" used="Recovery loads" />
</div>

<h3>Charges and pins</h3>
<div class="box">
  <ValueRow {std} {set} path={R("shearPinHoldSafetyFactor")} label="Shear pin hold factor" sub="on drag and inertia" used="Shear pins" />
  <ValueRow {std} {set} path={R("ejectionForceSafetyFactor")} label="Ejection force factor" sub="on pins and friction" used="Ejection charge" />
  <ValueRow {std} {set} path={R("backupChargeFactor")} label="Backup charge factor" sub="× primary" used="Ejection charge" />
  <ValueRow {std} {set} path={R("blackPowderBulkDensity")} label="Black powder density" sub="bulk" used="Ejection charge" />
</div>

<h3>Landing</h3>
<div class="box">
  <ValueRow {std} {set} path={R("maxLandingEnergy")} label="Max landing energy" sub="per section" used="Landing energy" />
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
  .box + :global(table) {
    margin-top: 8px;
  }
  .note {
    margin: 6px 0 0;
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
  }
</style>

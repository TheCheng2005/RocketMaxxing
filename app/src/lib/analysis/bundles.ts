// Analyses run together: one form, the parts run one after another, each part's result under a one-line summary.
import type { ToolInfo } from "../api";
import type { TreeNode } from "../state.svelte";
import type { Analysis } from "./catalog";

/** One analysis in a bundle; `each` runs it once per item the design has (each recovery bay). */
export interface Part {
  tool: string;
  each?: (tree: TreeNode | undefined) => { name: string; args: Record<string, unknown> }[];
}

/** Inputs that name files, or change the design: each part keeps its own (from its defaults), never a shared one. */
const OWN_KEYS = ["apply", "path", "plotPath", "csvPath", "outDir", "savePath", "kmlPath"];

/** Body tubes holding a parachute or streamer (anywhere inside them): the bays an ejection charge opens. */
export function bays(tree: TreeNode | undefined): { name: string; args: Record<string, unknown> }[] {
  const out: { name: string; args: Record<string, unknown> }[] = [];
  const holdsRecovery = (n: TreeNode): boolean => n.children.some((c) => c.type === "Parachute" || c.type === "Streamer" || holdsRecovery(c));
  const walk = (n: TreeNode) => {
    if (n.type === "BodyTube" && holdsRecovery(n)) out.push({ name: n.name, args: { bayTube: n.id } });
    n.children.forEach(walk);
  };
  if (tree) walk(tree);
  return out;
}

/** The bundle's form: every part's inputs once (the first part's description wins), less the ones each part keeps. */
export function mergedInfo(b: Analysis, infos: Record<string, ToolInfo>): ToolInfo | undefined {
  const parts = b.parts ?? [];
  if (!parts.every((p) => infos[p.tool])) return undefined;
  const properties: Record<string, any> = {};
  const required = new Set<string>();
  for (const p of parts) {
    const s = infos[p.tool].inputSchema;
    for (const [k, v] of Object.entries(s.properties ?? {})) {
      if (OWN_KEYS.includes(k) && !(b.only?.[k] === p.tool)) continue;
      if (b.only?.[k] && b.only[k] !== p.tool) continue;
      // A part run per bay is given the bay: the form does not ask for it.
      if (p.each && k.startsWith("bay")) continue;
      properties[k] ??= v;
    }
    for (const k of s.required ?? []) if (k in properties) required.add(k);
  }
  return {
    name: b.tool,
    title: b.label,
    description: b.blurb ?? "",
    inputSchema: { properties, required: [...required] },
    annotations: { readOnlyHint: parts.every((p) => infos[p.tool].annotations?.readOnlyHint) },
  };
}

/** What one part is sent: its own defaults (file names), then the shared inputs it takes, then its item's own. */
export function partArgs(b: Analysis, part: Part, partEntry: Analysis | undefined, info: ToolInfo, shared: Record<string, unknown>,
  name: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const props = info.inputSchema.properties ?? {};
  const out: Record<string, unknown> = { ...(partEntry?.defaults?.(name) ?? {}) };
  for (const [k, v] of Object.entries(shared)) {
    if (!(k in props)) continue;
    if (b.only?.[k] && b.only[k] !== part.tool) continue;
    if (OWN_KEYS.includes(k) && b.only?.[k] !== part.tool) continue;
    out[k] = v;
  }
  return { ...out, ...extra };
}

const lead = (s: unknown) => String(s ?? "").split(" (")[0];

/** PASS / WARN / FAIL from the statuses a result carries (the worst one), or "" when it has none. */
export function statusOf(data: any): "pass" | "warn" | "fail" | "" {
  let worst = 0;
  const look = (v: any, depth: number) => {
    if (depth > 3 || v == null) return;
    if (typeof v === "string") return;
    if (Array.isArray(v)) return v.forEach((x) => look(x, depth + 1));
    if (typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if (k === "status" && typeof x === "string") {
          const s = x.toUpperCase();
          worst = Math.max(worst, /^FAIL|EXCEED|NOT /.test(s) ? 3 : /^WARN|CLOSE/.test(s) ? 2 : /^PASS|^OK/.test(s) ? 1 : 0);
        } else look(x, depth + 1);
      }
    }
  };
  look(data, 0);
  if (typeof data?.summary === "string") {
    const m = /(\d+) fail, (\d+) warn/i.exec(data.summary);
    if (m) worst = Math.max(worst, +m[1] > 0 ? 3 : +m[2] > 0 ? 2 : 1);
  }
  return (["", "pass", "warn", "fail"] as const)[worst];
}

/** The one line a part shows in the bundle's summary: the number a team acts on. */
export function headline(tool: string, d: any): string {
  if (!d || typeof d !== "object") return "";
  const list = (xs: any[] | undefined, f: (x: any) => string) => (Array.isArray(xs) ? xs.map(f).filter(Boolean).join("; ") : "");
  switch (tool) {
    case "recovery_analysis":
      return list(d.summary, (k) => `${k.device}: opens with ${lead(k.openingLoad)}, lands at ${lead(k.descentRate)}`);
    case "ejection_charge":
      return `${lead(d.primaryCharge)} primary, ${lead(d.backupCharge)} backup, for ${lead(d.bayVolume)}`;
    case "recovery_sections":
      return list(d.sections, (s) => `${s.section}: ${lead(s.landingMass)}, ${lead(s.landingEnergy)} at landing`);
    case "fin_flutter":
      return list(d.finSets, (f) => `${String(f.finSet ?? "Fins").split(" [")[0]}: margin ${lead(f.minMargin)} (needs ${lead(f.requiredMargin)})`);
    case "fin_fea":
      return typeof d.fea === "object" && d.fea
        ? `Margin of safety ${lead(d.fea.marginOfSafety)}, tip deflection ${lead(d.fea.maxDeflection)}, peak stress ${lead(d.fea.peakStress)}`
        : String(d.fea ?? "").split(". ")[0];
    case "aero_heating":
      return list(d.surfaces, (s) => `${s.surface} ${lead(s.maxTemperature)}`);
    case "structural_loads":
      return `Highest wall stress: ${d.highestWallStress ?? "n/a"}`;
    case "load_diagrams":
      return `Largest bending moment ${lead(d.maxBendingMoment)}, shear ${lead(d.maxShear)}`;
    case "aero_analysis":
      return `Least margin in flight ${lead(d.inFlight?.minMargin)}; top Mach ${d.inFlight?.maxMach ?? "n/a"}`;
    case "ballast":
      return /^0 /.test(String(d.ballastMass)) ? `No ballast needed for ${lead(d.target)}` : `${lead(d.ballastMass)} of ballast for ${lead(d.target)}`;
    case "altimeter_settings":
      return [`Mach lockout ${lead(d.lockout?.machLockout)}`, list(d.channels, (c) => `${c.device} ${lead(c.primary)}, backup ${lead(c.backup)}`)].filter(Boolean).join("; ");
    case "sensor_check":
      return typeof d.summary === "string" ? d.summary : "";
    case "power_budget":
      return list(d.circuits, (c) => `${String(c.circuit).split(" (")[0]}: ${lead(c.runtime)}`);
    case "radio_link":
      return `${d.status ?? ""} ${d.groundRange ? "landed range " + lead(d.groundRange) : ""}`.trim();
    case "weather_forecast":
      return `Ground wind ${lead(d.ground?.wind)}, gusts ${lead(d.ground?.gusts)}${d.ground?.vsRuleLimit ? ` (${d.ground.vsRuleLimit})` : ""}`;
    case "rail_buttons":
      return `Rail exit ${lead(d.current?.railExitVelocity ?? d.railExitVelocity)} now, ${lead(d.recommended?.railExitVelocity)} with the buttons moved`;
    case "flight_card":
      return `Written: ${String(d.file ?? "").split(/[\\/]/).pop()}; apogee ${lead(d.apogee)}; ${d.ruleCheck ?? ""}`;
  }
  if (typeof d.verdict === "string") return d.verdict;
  if (typeof d.summary === "string") return d.summary;
  return "";
}

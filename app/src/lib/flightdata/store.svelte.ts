// What the Flight data page remembers while the app is open: the log and its comparison, the library folder and scan.

export interface LogResult {
  simulation?: string;
  comparison?: { quantity: string; measured: string; simulated: string; difference: string }[];
  valuesSI?: { quantity: string; dim: string; measured: number | null; simulated: number | null }[];
  calibration?: { dragFactor?: string; use?: string };
  dragFactorFit?: number | null;
  /** When the log has an accelerometer: the boost and coast measured, thrust and drag fitted separately. */
  accelerometer?: {
    burnoutVelocity?: { measured: string; simulated: string; difference: string };
    coastDrag?: string;
    thrustFactor?: string;
    dragFactor?: string;
    apogeeDifference?: string;
    climbRmsError?: Record<string, string>;
    reading?: string;
    caveats?: string;
  };
  notes?: string[];
  series?: { time: number[]; simulated: (number | null)[]; measured: (number | null)[] };
  designId: string;
  path: string;
}

export interface PastDesign {
  name: string;
  path: string;
  file: string;
  year: number;
  yearFromPath: boolean;
  error?: string;
  stages?: number;
  length?: number;
  diameter?: number;
  launchMass?: number;
  motors?: string[];
  motorClass?: string;
  totalImpulse?: number;
  predictedApogee?: number | null;
  predictionSource?: string;
  stability?: number | null;
  airframe?: string;
  fins?: string;
  recovery?: string[];
}

export interface PastFlight {
  log: string;
  path: string;
  year: number;
  apogee: number;
  design?: string;
  predictedApogee?: number | null;
}

export interface Library {
  folder: string;
  designs: PastDesign[];
  flights: PastFlight[];
  skipped: string[];
}

/** A log compared this session, to compare again with one click. */
export interface PastLog {
  designId: string;
  name: string;
  path: string;
  csv: string | null;
  apogee: number | null;
  simulated: number | null;
}

export const fd = $state({
  tab: "flight" as "flight" | "past",
  path: "",
  /** The log's text when it was dropped on the page (no path to read it from). */
  csv: null as string | null,
  logs: [] as PastLog[],
  /** Set by another page that hands over a log (a project's): the page compares it when it opens. */
  autoCompare: false,
  altitudeUnit: "",
  conditions: { windSpeed: "", launchAngle: "", launchSiteAltitude: "", temperature: "" } as Record<string, string>,
  log: null as LogResult | null,
  comparing: false,
  folder: "",
  library: null as Library | null,
  scanning: false,
});

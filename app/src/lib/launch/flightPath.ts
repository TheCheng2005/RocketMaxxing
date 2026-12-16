// A simulation's flight over the ground, for the launch map: where it goes from the pad, when it reaches apogee and
// opens each parachute, and where it lands. Read from the flight data the Flights page plots (app_series).

import { call } from "../api";

interface Series {
  variables: { key: string; name: string; values: (number | null)[] }[];
  events: { type: string; time: number }[];
}

export interface FlightPath {
  /** Time (s), altitude above the pad (m), vertical speed (m/s, up is positive), east and north of the pad (m). */
  t: number[];
  alt: number[];
  vz: number[];
  east: number[];
  north: number[];
  /** Indexes into the arrays above. */
  apogee: number;
  /** Each recovery device opening, first to last. */
  deploys: number[];
  land: number;
  /** Where the simulation itself was launched from, when its data has it. */
  own: [number, number] | null;
}

const NAMES = {
  t: "Time",
  alt: "Altitude",
  vz: "Vertical velocity",
  east: "Position East of launch",
  north: "Position North of launch",
  lat: "Latitude",
  lon: "Longitude",
};

/** The main vehicle's flight (branch 0) of a simulation, or null when it has not run or has no positions. */
export async function loadPath(designId: string, simulation: number): Promise<FlightPath | null> {
  let s: Series;
  try {
    s = await call<Series>("app_series", { designId, simulation, branch: 0 });
  } catch {
    return null;
  }
  const col = (name: string) => s.variables.find((v) => v.name === name)?.values;
  const raw = { t: col(NAMES.t), alt: col(NAMES.alt), vz: col(NAMES.vz), east: col(NAMES.east), north: col(NAMES.north) };
  if (!raw.t || !raw.alt || !raw.east || !raw.north) return null;
  const lat = col(NAMES.lat), lon = col(NAMES.lon);
  // Rows where every column has a value (a data point the solver skipped is null).
  const keep: number[] = [];
  for (let i = 0; i < raw.t.length; i++) {
    if ([raw.t[i], raw.alt[i], raw.east[i], raw.north[i]].every((v) => v !== null && v !== undefined && Number.isFinite(v))) keep.push(i);
  }
  if (keep.length < 2) return null;
  const pick = (a: (number | null)[] | undefined) => keep.map((i) => (a?.[i] ?? 0) as number);
  const t = pick(raw.t);
  const at = (time: number) => {
    let best = 0;
    for (let i = 1; i < t.length; i++) if (Math.abs(t[i] - time) < Math.abs(t[best] - time)) best = i;
    return best;
  };
  const alt = pick(raw.alt);
  const apogeeEvent = s.events.find((e) => e.type === "APOGEE");
  const apogee = apogeeEvent ? at(apogeeEvent.time) : alt.indexOf(Math.max(...alt));
  const deploys = s.events.filter((e) => e.type === "RECOVERY_DEVICE_DEPLOYMENT").map((e) => at(e.time));
  const groundHit = s.events.find((e) => e.type === "GROUND_HIT");
  const first = keep.find((i) => lat?.[i] != null && lon?.[i] != null);
  return {
    t,
    alt,
    vz: pick(raw.vz),
    east: pick(raw.east),
    north: pick(raw.north),
    apogee,
    deploys: [...new Set(deploys)].sort((a, b) => a - b),
    land: groundHit ? at(groundHit.time) : t.length - 1,
    own: first !== undefined ? [lat![first] as number, lon![first] as number] : null,
  };
}

/** A point east and north of the pad, as latitude and longitude. */
export function offset(pad: [number, number], east: number, north: number): [number, number] {
  return [pad[0] + north / 111320, pad[1] + east / (111320 * Math.cos((pad[0] * Math.PI) / 180))];
}

/** "E", "NNW": the direction from the pad, on 16 points. */
export function compass(east: number, north: number): string {
  const b = ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360;
  return ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][Math.round(b / 22.5) % 16];
}

/** Where the flight is at time t (between data points), for the marker the time slider moves. */
export function sample(p: FlightPath, time: number): { i: number; t: number; alt: number; vz: number; east: number; north: number } {
  const n = p.t.length;
  if (time <= p.t[0]) return { i: 0, t: p.t[0], alt: p.alt[0], vz: p.vz[0], east: p.east[0], north: p.north[0] };
  const end = p.land;
  if (time >= p.t[end]) return { i: end, t: p.t[end], alt: p.alt[end], vz: p.vz[end], east: p.east[end], north: p.north[end] };
  let i = 1;
  while (i < n && p.t[i] < time) i++;
  const f = (time - p.t[i - 1]) / Math.max(1e-9, p.t[i] - p.t[i - 1]);
  const mix = (a: number[]) => a[i - 1] + (a[i] - a[i - 1]) * f;
  return { i: i - 1, t: time, alt: mix(p.alt), vz: mix(p.vz), east: mix(p.east), north: mix(p.north) };
}

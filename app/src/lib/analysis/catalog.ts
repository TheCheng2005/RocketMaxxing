// The engine's analyses as the Analysis page lists them. `main`: the inputs shown up front (the rest fold away);
// `defaults`: starting values, given the design's file-safe name.
import { bays, type Part } from "./bundles";

/** A plot of a list in the result: x column (default the first), columns on the left and right axes. */
export interface PlotSpec {
  list: string;
  /** Its heading, when a result has several plots. */
  title?: string;
  x?: string;
  left: string[];
  right?: string[];
}

export interface Analysis {
  tool: string;
  label: string;
  blurb?: string;
  main: string[];
  defaults?: (name: string) => Record<string, string>;
  plot?: PlotSpec;
  /** Several plots of the result, one under the other. */
  plots?: PlotSpec[];
  /** Inputs of which at least one is needed (the engine checks the combination). */
  oneOf?: string[];
  /**
   * Inputs that belong to some choices of another input only (an engine's grain for a solid, its tanks for a liquid):
   * the input they depend on, and for each such input the choices it is shown and sent for.
   */
  when?: { key: string; fields: Record<string, string[]> };
  /**
   * Inputs needed only for some choices of another input (a file when the mode is import): when {@code key} has one
   * of the values {@code is} ("" is its default), at least one of {@code need} must be filled in.
   */
  needIf?: { key: string; is: string[]; need: string[] }[];
  /** Inputs that name a file to read, with the extensions to offer. */
  files?: Record<string, string>;
  /**
   * What the analysis still needs that the rules above cannot say (a pair of inputs filled together, a value that
   * may come from the team standards, a part the design has too many of to guess): "" when it has what it needs.
   */
  needs?: (c: NeedContext) => string;
  /**
   * Several analyses run together (one form, one Run): the parts in order, each result under a one-line summary.
   * The tool name of such an entry is its own ("together:..."), not an engine tool.
   */
  parts?: Part[];
  /** Inputs of a bundle that go to one part only (the forecast's "apply" to the forecast). */
  only?: Record<string, string>;
}

/** What a form's own rule can look at: the values typed, the open design, the team's launch site. */
export interface NeedContext {
  value: (key: string) => string;
  /** Body tubes directly in each stage of the open design. */
  tubesPerStage: number[];
  /** The team standards' launch site has a latitude and a longitude. */
  siteHasPosition: boolean;
}

export interface Group {
  title: string;
  items: Analysis[];
}

// simulate_engine: what each engine type is described by, in the order the form asks for it.
const ENGINE_SOLID = ["grainCount", "grainOuterDiameter", "grainCoreDiameter", "grainLength", "propellantDensity", "burnRateCoefficient", "burnRateExponent", "burnRateUnits", "inhibitedEnds"];
const ENGINE_HYBRID = ["oxidizerMass", "tankPressure", "tankPressureEnd", "injectorHoleDiameter", "injectorHoleCount", "dischargeCoefficient", "oxidizerDensity", "oxidizerFlow", "portDiameter", "portCount", "grainOuterDiameter", "grainLength", "fuelDensity", "regressionCoefficient", "regressionExponent"];
const ENGINE_LIQUID = ["fuelMass", "mixtureRatio", "chamberPressure", "feed", "ullageFraction", "polytropicExponent"];
const ENGINE_WHEN: Record<string, string[]> = {};
for (const [type, fields] of [["solid", ENGINE_SOLID], ["hybrid", ENGINE_HYBRID], ["liquid", ENGINE_LIQUID]] as const) {
  for (const f of fields) (ENGINE_WHEN[f] ??= []).push(type);
}
// Shared by two types.
ENGINE_WHEN.grainOuterDiameter = ["solid", "hybrid"];
ENGINE_WHEN.grainLength = ["solid", "hybrid"];
ENGINE_WHEN.oxidizerMass = ["hybrid", "liquid"];
ENGINE_WHEN.cstarTable = ["hybrid", "liquid"];
ENGINE_WHEN.oxidizerCgFromTop = ["hybrid", "liquid"];

export const CATALOG: Group[] = [
  {
    title: "Checks",
    items: [
      { tool: "check_requirements", label: "Rule check", blurb: "Simulates the flight and checks it against the competition rules and your team standards.", main: ["simulation", "includeWindCase"] },
      { tool: "design_status", label: "Readiness", blurb: "What is done, what is missing, and what to do next.", main: ["configuration"] },
      { tool: "verify_claims", label: "Check our notes", blurb: "Checks each number your notes or messages state against the design.", main: ["claims", "simulation"] },
      { tool: "advanced_probation", label: "Probation level (LC)", blurb: "Launch Canada advanced probation level and AASI for hybrid and liquid entries.", main: ["glppVolume", "staticFireIsp", "totalImpulse", "propellantMass", "targetAltitude", "actualAltitude", "predictedAltitude"] },
    ],
  },
  {
    title: "Stability and drag",
    items: [
      { tool: "together:stability", label: "Stability check", blurb: "Runs Stability and drag vs Mach and Nose ballast together: margin and drag across Mach, and the nose weight it takes to reach your stability target.",
        parts: [{ tool: "aero_analysis" }, { tool: "ballast" }],
        main: ["targetStability", "stage", "maxMach"] },
      { tool: "aero_analysis", label: "Stability and drag vs Mach", plot: { list: "vsMach", x: "mach", left: ["cd"], right: ["marginLaunch", "marginBurnout"] }, blurb: "Drag coefficient, CP and static margin across Mach numbers, with the drag breakdown.", main: ["stage", "machs", "maxMach"] },
      { tool: "ballast", label: "Nose ballast", blurb: "Nose ballast needed to reach a stability target, and what it costs in apogee.", main: ["targetStability", "component", "position"] },
      { tool: "roll_analysis", label: "Roll from fin cant", blurb: "Roll rate from fin cant or misalignment.", main: ["finSet", "cantAngles", "maxRollRate"] },
      { tool: "compare_shapes", label: "Nose and fin shapes", blurb: "Flies other nose cone shapes and lengths, and fin shapes, against the current design.", main: ["noseCone", "noseLengths", "fins"] },
    ],
  },
  {
    title: "Recovery",
    items: [
      { tool: "together:recovery", label: "Recovery check", blurb: "Runs Recovery loads, Ejection charge (each bay) and Recovery sections together: opening loads, descent rates, shear pins, black powder for every bay and what each section lands with.",
        parts: [{ tool: "recovery_analysis" }, { tool: "ejection_charge", each: bays }, { tool: "recovery_sections" }],
        main: ["simulation", "pinType", "pressure"], only: { pressure: "ejection_charge" }, defaults: () => ({ pressure: "15 psi" }) },
      { tool: "recovery_analysis", label: "Recovery loads", blurb: "Each deployment from the simulated flight: airspeed, opening load, descent rate, shear pins.", main: ["simulation", "pinType", "pinStrength"] },
      { tool: "parachute_sizes", label: "Parachute size chart", blurb: "Descent rate against canopy diameter for a few drag coefficients.", main: ["device", "cds", "targetDescentRate", "apply"] },
      { tool: "size_parachute", label: "Size a parachute", blurb: "Canopy diameter for a target descent rate.", main: ["targetDescentRate", "device", "mass", "cd", "count"], oneOf: ["device", "mass"] },
      { tool: "deployment_delay_sweep", label: "Late deployment", plot: { list: "results", x: "delay", left: ["designLoad", "openingLoadFiniteMass"], right: ["altitudeAGL"] }, blurb: "How the opening load grows if a device deploys late.", main: ["device", "delays", "pinType", "pinCount"] },
      { tool: "recovery_sections", label: "Recovery sections", blurb: "The sections that come down separately, with their masses.", main: ["joints"] },
      { tool: "shear_pins", label: "Shear pins", blurb: "Number of shear pins to hold a load, with a safety factor.", main: ["holdForce", "pinType", "pinStrength", "safetyFactor"] },
      { tool: "ejection_charge", label: "Ejection charge", blurb: "Black powder for a bay, from its volume and the pins to break.", main: ["bayTube", "bayDiameter", "bayLength", "bayVolume", "pinType", "pinCount", "pressure"], oneOf: ["bayTube", "bayDiameter", "bayVolume"] },
      { tool: "opening_shock", label: "Opening shock", blurb: "Opening load of a canopy at a given speed and mass.", main: ["mass", "velocity", "cd", "diameter"] },
      { tool: "recovery_bay_fit", label: "Recovery bay fit", blurb: "Whether the parachutes, cords and hardware fit in the bay, and the length needed.", main: ["items", "bayComponent", "availableLength", "packingFactor"], oneOf: ["bayComponent", "bayTube", "bayDiameter", "availableVolume"] },
      { tool: "search_parachutes", label: "Parachute catalogue", blurb: "Parachutes in OpenRocket's parts database by diameter and maker, with Cd and packed size.", main: ["minDiameter", "maxDiameter", "manufacturer", "limit"] },
      { tool: "descent_energy", label: "Landing energy", blurb: "Kinetic energy of each section at touchdown.", main: ["sections", "descentRate", "energyLimit"] },
    ],
  },
  {
    title: "Structures",
    items: [
      { tool: "together:fins", label: "Fin check", blurb: "Runs Fin flutter, Fin stress (FEA) and Aerodynamic heating together: flutter margin, stress and tip deflection under the worst load, and the fins' and nose's skin temperature.",
        parts: [{ tool: "fin_flutter" }, { tool: "fin_fea" }, { tool: "aero_heating" }],
        main: ["finSet", "thickness", "shearModulus", "safetyFactor", "gustSpeed"] },
      { tool: "together:airframe", label: "Airframe structures", blurb: "Runs Airframe loads and Load diagrams (UTAT method) together: the loads at each joint at max q with a gust, and shear and bending moment along the rocket.",
        parts: [{ tool: "structural_loads" }, { tool: "load_diagrams" }],
        main: ["simulation", "gustSpeed", "safetyFactor", "allowableStress", "angleOfAttack"] },
      { tool: "fin_flutter", label: "Fin flutter", blurb: "Fin flutter speed against airspeed along the flight.", main: ["finSet", "shearModulus", "thickness"] },
      { tool: "fin_fea", label: "Fin stress (FEA)", blurb: "Stress, tip deflection and vibration of one fin under the worst load of the simulated flight.", main: ["finSet", "thickness", "safetyFactor", "gustSpeed", "run"], defaults: (n) => ({ plotPath: `plots/${n}-fin-stress.svg` }) },
      { tool: "structural_loads", label: "Airframe loads", blurb: "Axial and bending loads at each airframe joint, at max q with a gust.", main: ["gustSpeed", "safetyFactor", "allowableStress"] },
      { tool: "load_diagrams", label: "Load diagrams (UTAT method)", blurb: "Load, shear, bending moment and axial force along the rocket at max q, by the team's load calculation.",
        main: ["angleOfAttack", "simulation", "withThrust", "csvPath"],
        plots: [
          { list: "stations", title: "Transverse shear", x: "station", left: ["shear"] },
          { list: "stations", title: "Bending moment", x: "station", left: ["bendingMoment"] },
          { list: "stations", title: "Axial force", x: "station", left: ["axialForce"] },
          { list: "stations", title: "Transverse load", x: "station", left: ["load"] },
        ] },
      { tool: "aero_heating", label: "Aerodynamic heating", blurb: "Skin temperature screen for the nose and fins.", main: ["noseTipRadius"] },
      { tool: "compare_materials", label: "Material trade", blurb: "Flies the fins or airframe in other materials and thicknesses.", main: ["parts", "materials", "thicknesses"] },
      { tool: "pressure_vessel", label: "Pressure vessel", blurb: "Burst and proof margins of a tank or motor case.", main: ["meop", "burstPressure", "outerDiameter", "wallThickness", "ultimateStrength"],
        needs: (c) => c.value("burstPressure") || ["outerDiameter", "wallThickness", "ultimateStrength"].every((k) => c.value(k)) ? ""
          : "Burst pressure, or Outer diameter, Wall thickness and Ultimate strength" },
    ],
  },
  {
    title: "Launch and avionics",
    items: [
      { tool: "together:launch", label: "Launch day", blurb: "Runs Launch-day forecast, Rail buttons and Flight card together: the day's winds (set in the simulation), the rail exit and where the buttons go, and the flight card, flown in that weather.",
        parts: [{ tool: "weather_forecast" }, { tool: "rail_buttons" }, { tool: "flight_card" }],
        main: ["latitude", "longitude", "time", "simulation", "crosswind"], needs: (c) => (c.value("latitude") && c.value("longitude")) || c.siteHasPosition ? "" : "the launch site's latitude and longitude (here, or on the Standards page)" },
      { tool: "together:avionics", label: "Avionics check", blurb: "Runs Altimeter settings, Sensor ranges, Power budget and Radio link together: deployment settings and Mach lockout, sensor headroom, battery life through the pad wait, and the tracker's link margin.",
        parts: [{ tool: "altimeter_settings" }, { tool: "sensor_check" }, { tool: "power_budget" }, { tool: "radio_link" }],
        main: ["simulation", "padWait", "frequencyMhz", "txPowerDbm"] },
      { tool: "add_avionics_bay", label: "Avionics bay", blurb: "Builds the electronics bay between two airframe tubes.", main: ["upperTube", "lowerTube", "altimeters", "tracker", "couplerLength", "switchBand", "packRecovery"],
        // With exactly two tubes in the first stage the bay goes between them; otherwise say which.
        needs: (c) => c.value("upperTube") || (c.tubesPerStage[0] ?? 0) === 2 ? "" : "Upper tube (the design's first stage has "
          + (c.tubesPerStage[0] ?? 0) + " body tubes, so say which the bay goes between)" },
      { tool: "weather_forecast", label: "Launch-day forecast", blurb: "Wind by altitude, temperature and pressure at the site for the launch hour.", main: ["latitude", "longitude", "time", "apply", "forecastJson"],
        needs: (c) => (c.value("latitude") && c.value("longitude")) || c.siteHasPosition ? ""
          : "Latitude and Longitude (or the launch site's position on the Standards page)" },
      { tool: "rail_buttons", label: "Rail buttons", blurb: "Rail button positions, rail exit speed and tip-off.", main: ["forward", "aft", "crosswind", "apply"] },
      { tool: "flight_card", label: "Flight card", blurb: "Writes the launch-day flight card.", main: ["path"], defaults: (n) => ({ path: `${n}-flight-card.md` }) },
      { tool: "altimeter_settings", label: "Altimeter settings", blurb: "Settings for the primary and backup altimeters: deployment, Mach lockout, port size.", main: ["bay", "bayVolume"] },
      { tool: "sensor_check", label: "Sensor ranges", blurb: "Sensor ranges against what the flight reaches.", main: ["sensors", "simulation"] },
      { tool: "sensor_data", label: "Flight software test data", blurb: "Writes what the flight computer's sensors would read in flight, to test its software.", main: ["path", "rate", "gpsRate", "sensors"], defaults: (n) => ({ path: `${n}-sensors.csv` }) },
      { tool: "radio_link", label: "Radio link", blurb: "Tracker radio link margin in flight and after landing.", main: ["frequencyMhz", "txPowerDbm", "rxSensitivityDbm", "groundStationHeight"] },
      { tool: "power_budget", label: "Power budget", blurb: "Battery life of each avionics circuit through the pad wait and the flight.", main: ["circuits", "padWait", "recoveryTime"] },
      { tool: "wind_profile", label: "Winds aloft", blurb: "Sets wind by altitude for the simulations, from levels you enter or a power law.", main: ["mode", "levels", "groundSpeed", "direction", "exponent"], needIf: [{ key: "mode", is: ["levels"], need: ["levels"] }] },
    ],
  },
  {
    title: "Studies",
    items: [
      { tool: "monte_carlo", label: "Monte Carlo dispersion", defaults: (n) => ({ plotPath: `plots/${n}-landing.svg` }), blurb: "Many flights with varied wind, launch angle and more: landing spread and worst cases.", main: ["runs", "windSpeed", "windSpeedSd", "windDirection"] },
      { tool: "simulate_engine", label: "Engine prediction", blurb: "A solid, hybrid or liquid engine's thrust, chamber pressure and burn time from its design, before it is fired; makes it a motor to fly.", main: [...new Set(["type", "throatDiameter", "exitDiameter", "cstar", "cstarTable", "gamma", ...ENGINE_SOLID, ...ENGINE_HYBRID, ...ENGINE_LIQUID, "designation", "manufacturer", "diameter", "length", "dryMass"])], when: { key: "type", fields: ENGINE_WHEN }, defaults: (n) => ({ type: "hybrid", plotPath: `plots/${n}-engine.svg` }) },
      { tool: "rank_motors", label: "Rank motors", blurb: "Flies each motor that fits the mount and ranks them.", main: ["mount", "objective", "targetApogee", "minClass", "maxClass", "certLevel"] },
      { tool: "sweep", label: "Parameter sweep", plot: { list: "results", left: ["apogee"], right: ["minStability", "maxStability"] }, blurb: "Flies the design with one property set to each value in a list.", main: ["component", "parameter", "values"] },
      { tool: "optimize_fins", label: "Fin planform optimizer", blurb: "Finds the fin shape and thickness that best meet the goal within the rules.", main: ["finSet", "objective", "targetApogee", "thicknesses", "maxSpan", "apply"], defaults: (n) => ({ plotPath: `plots/${n}-fins.svg` }) },
      { tool: "optimize", label: "Optimizer", blurb: "Changes the parts you choose, within limits, to reach a goal while meeting the rules.", main: ["variables", "objective", "targetApogee", "meetRules", "apply"] },
    ],
  },
  {
    title: "Compare and import",
    items: [
      { tool: "add_from_link", label: "Part from a shop link", blurb: "Puts a product into the design from its web page.", main: ["url", "pageText", "kind", "parent", "component", "apply"], oneOf: ["url", "pageText"] },
      { tool: "compare_designs", label: "Compare designs", blurb: "Differences in parts and flight against another open design or a file.", main: ["baselineDesignId", "baselinePath", "revision", "sameConditions"], oneOf: ["baselineDesignId", "baselinePath", "revision"], files: { baselinePath: "ork,rkt" } },
      { tool: "progress_log", label: "Progress log", blurb: "Records where the design stands, and what changed since a milestone or date.", main: ["mode", "label", "note", "since"] },
      { tool: "history", label: "Edit history", blurb: "The edits made in this session that can be undone.", main: [] },
      { tool: "high_speed_aero", label: "High-speed drag model", blurb: "Flies on the fins' real section and power-on base drag above Mach 0.8, without a RASAero run.", main: ["action", "finProfile", "bevelLength", "nozzleExitDiameter"] },
      { tool: "import_aero_table", label: "RASAero aero table", blurb: "Uses CP and drag from a RASAero export (per stage) instead of OpenRocket's.", main: ["mode", "stage", "path", "cpUnit", "useDrag"], needIf: [{ key: "mode", is: ["", "import"], need: ["path", "csv"] }], files: { path: "csv,txt" } },
      { tool: "compare_flight", label: "Flight log vs simulation", blurb: "Compares an altimeter log with the simulated flight.", main: ["path", "altitudeUnit", "simulation"], oneOf: ["path", "csv"], files: { path: "csv,txt" }, defaults: (n) => ({ plotPath: `plots/${n}-flight-vs-log.svg` }) },
    ],
  },
  {
    title: "Files",
    items: [
      { tool: "generate_report", label: "Design review report", blurb: "Writes a design review report with plots.", main: ["outputDir", "title"], defaults: (n) => ({ outputDir: `reports/${n}` }) },
      { tool: "export_flight_data", label: "Flight data (CSV)", blurb: "Writes the flight data of a simulation as CSV.", main: ["path", "variables"], defaults: (n) => ({ path: `${n}-flight.csv` }) },
      { tool: "export_geometry", label: "Geometry for CAD and CFD", blurb: "Writes the outer shape and flight conditions for CAD and CFD.", main: ["outDir", "units"], defaults: (n) => ({ outDir: `geometry/${n}` }) },
      { tool: "print_templates", label: "Templates to print", blurb: "Writes full-size templates to cut: fins, rings, shrouds, nose profile, fin marking guide (PDF).", main: ["paper", "include"], defaults: (n) => ({ path: `templates/${n} templates.pdf` }) },
      { tool: "mass_budget", label: "Mass budget sheet", blurb: "Writes a mass budget sheet to fill in with weighed masses.", main: ["targetLaunchMass", "contingency"] },
    ],
  },
];

/** Launch-condition overrides most flight tools take; they start folded. */
export const OVERRIDES = ["windSpeed", "windDirection", "windTurbulence", "railLength", "launchAngle", "launchDirection",
  "launchIntoWind", "launchSiteAltitude", "latitude", "longitude", "temperature"];

/** Inputs that name a part, and which parts fit (by component type; "mount": any motor mount). */
export const PART_INPUTS: Record<string, string[] | "any" | "mount"> = {
  finSet: ["TrapezoidFinSet", "EllipticalFinSet", "FreeformFinSet", "TubeFinSet"],
  device: ["Parachute", "Streamer"],
  mount: "mount",
  noseCone: ["NoseCone"],
  bayTube: ["BodyTube", "TubeCoupler"],
  upperTube: ["BodyTube"],
  lowerTube: ["BodyTube"],
  bayComponent: ["BodyTube", "TubeCoupler", "NoseCone"],
  component: "any",
  parent: "any",
};

/** Text inputs that take a pasted page or file: a full-width box. */
export const LONG_INPUTS = ["pageText", "forecastJson"];

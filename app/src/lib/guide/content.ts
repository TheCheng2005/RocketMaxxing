// How to use RocketMaxxing, in one place: the Guide, the Analysis page's Start here and the Standards page read it.

import type { Page } from "../state.svelte";
import { keys } from "../keys";

/** A first design session, in order. */
export const STEPS: { title: string; text: string; page?: Page; analysis?: string }[] = [
  { title: "Open a design", text: "Open your .ork (OpenRocket) or .rkt (RockSim) file, or start from an example on the Start page.", page: "home" },
  { title: "Set the team standards once", text: "Pick the competition rule set and enter your launch site, shear pins and fin materials. Every check uses them, so do this before trusting a number.", page: "standards" },
  { title: "Check the parts", text: "On Design, click parts in the list or the 3-D view to edit them. Weigh what you can and type the real masses: a mass override beats an estimate.", page: "design" },
  { title: "Choose a motor", text: "On Motors, pick the motor for each configuration, its delay, and when each parachute deploys.", page: "motors" },
  { title: "Read the rule check", text: "The rule check under the 3-D view runs after every edit. Fix FAILs first; a WARN needs a look.", page: "design" },
  { title: "Run the analyses for a review", text: "Analysis › Start here lists them by the question each answers, with a design-review order.", page: "analysis", analysis: "start" },
  { title: "Save and share", text: `Save with ${keys("S")}. The design review report (Analysis › Files) writes report.md with plots for the team.`, analysis: "generate_report" },
];

/** What each page is for. */
export const PAGE_HELP: { page: Page; title: string; text: string }[] = [
  { page: "home", title: "Start", text: "Open a file, a recent design or an example." },
  { page: "design", title: "Design", text: "The parts list, the 3-D view (Side, Back, 3D, cut-away, exploded), the selected part's properties, the summary (stability, apogee, rail exit) and the live rule check. Add parts from Add part; select one first and the new part goes into it. Drag parts in the list to move them into another part; drag the selected part along the rocket in the view to slide it, lined up with its neighbours. Properties › Appearance gives a part its paint and a decal (a picture: logo, stickers, texture). Picture makes review images and, in its Photo studio, a poster shot with sky, sun, flame and smoke. Templates prints full-size fins, rings and shrouds; right-click › Scale resizes the rocket." },
  { page: "motors", title: "Motors", text: "Flight configurations: the motor in each mount, ejection delays, when each parachute deploys and when stages separate." },
  { page: "flights", title: "Flights", text: "Saved simulations with their launch conditions (wind, rail, site), and plots of any flight variable. Each simulation's Extensions add an air-start, roll control or a script of your own (scripts stay off until you turn them on)." },
  { page: "launch", title: "Launch planner", text: "Launch day: your design flown hundreds of times in the ensemble weather forecast for the site and hour (ECMWF's 51 forecasts or NOAA's 31), with the areas holding 50, 95 and 99% of landings on a satellite map, the flight in the forecast as it stands, and the winds by height. Plans can be saved to compare days. The map keeps the tiles it has shown, so a site looked at once still shows at the field." },
  { page: "targets", title: "Targets", text: "Every flight number against the team's targets and the competition's limits, with the margin to each. Click a row for what sets it and how to fix it." },
  { page: "standards", title: "Standards", text: "The numbers every check uses: rule set, launch site, recovery factors and pin ratings, material properties, electronics." },
  { page: "analysis", title: "Analysis", text: "54 analyses: rules, stability, recovery, structures, launch day, electronics, studies, files. Each has an ⓘ saying what it needs and gives." },
  { page: "flightdata", title: "Flight data", text: "Drop an altimeter log to compare it with the simulation. Past rockets: predicted against measured apogee." },
  { page: "history", title: "History", text: "Changes grouped by save, with undo and each saved version to open. Changes to the team standards can be put back." },
];

/** The pages in the left rail's order, for Ctrl+1 to Ctrl+9 and Ctrl+0. */
export const PAGE_KEYS: Page[] = ["home", "design", "motors", "flights", "launch", "targets", "standards", "analysis", "flightdata", "history"];

/** Every keyboard shortcut, by where it works. */
export const SHORTCUTS: { where: string; keys: [string, string][] }[] = [
  {
    where: "Anywhere",
    keys: [
      [keys("K"), "Search: analyses, pages, parts, settings, standards, targets, actions"],
      [keys("O"), "Open a design or project"],
      [keys("S"), "Save"],
      [keys("S", true), "Save as (OpenRocket, RockSim, RASAero or a RocketMaxxing project)"],
      [keys("Z"), "Undo, including edits an analysis or the assistant made"],
      [`${keys("Z", true)} or ${keys("Y")}`, "Redo"],
      [`${keys("1")} … ${keys("9")}, ${keys("0")}`, "Go to a page in the left rail's order: Start, Design, Motors, Flights, Launch, Targets, Standards, Analysis, Flight data, History"],
      ["?", "These shortcuts"],
      ["Esc", "Close a dialog, menu, search or the tour"],
    ],
  },
  {
    where: "Design page: the parts",
    keys: [
      ["↑ ↓", "The part above or below in the list"],
      ["→ ←", "Open or fold a part's contents"],
      ["Home End", "The first or last part"],
      ["Enter", "Show the selected part's properties"],
      ["F2", "Rename the part"],
      ["Alt+↑ / Alt+↓", "Move the part up or down"],
      [keys("C"), "Copy the part"],
      [keys("V"), "Paste into the selected part"],
      [keys("D"), "Duplicate the part"],
      ["Delete", "Remove the part (undo brings it back)"],
    ],
  },
  {
    where: "Design page: the view",
    keys: [
      ["Drag", "Turn the rocket (3D) or slide the selected part along it, lining up with its neighbours"],
      ["Alt+drag", "Slide the part freely, without lining up"],
      ["Wheel or pinch", "Zoom"],
      ["Double-click (fin shape)", "Add a point to a freeform fin; Delete removes the picked point"],
    ],
  },
  {
    where: "Number boxes",
    keys: [
      ["↑ ↓", "Step the value"],
      ["Shift+↑ ↓", "Ten times bigger steps"],
      ["Alt+↑ ↓", "Ten times smaller steps"],
      ["Enter", "Apply"],
      ["Esc", "Put back what was there"],
    ],
  },
  {
    where: "Plots",
    keys: [
      ["Drag", "Zoom into a box"],
      ["Wheel", "Zoom about the pointer; over one axis, that axis alone"],
      [`${keys("").replace(/\+$/, "")}+wheel`, "Zoom both directions, whatever Zoom is set to"],
      ["Shift+drag", "Move the view"],
      ["Double-click", "See it all again; on an axis, fit that axis"],
    ],
  },
  {
    where: "Lists and menus",
    keys: [
      ["↑ ↓ Enter", "Pick in search results, menus and the analysis list"],
      ["Home End", "First or last menu item"],
      ["Enter", "In the analysis filter, open the first match"],
      ["Enter / Shift+Enter", "Assistant: send / new line"],
      ["→ ← Enter", "The tour: next and back"],
    ],
  },
];

/** The analyses by the question they answer. */
export const QUESTIONS: { q: string; why: string; tools: [string, string][] }[] = [
  {
    q: "Is it ready, and does it pass the rules?",
    why: "Start every review here.",
    tools: [
      ["design_status", "what is set up, what is missing, what to do next"],
      ["check_requirements", "every rule PASS / WARN / FAIL with its reference, also in the maximum wind"],
      ["verify_claims", "do the numbers in your notes and slides match the design?"],
    ],
  },
  {
    q: "Is it stable, and where does the drag come from?",
    why: "Stability margin through the flight and through Mach.",
    tools: [
      ["together:stability", "both below in one run: margin and drag through Mach, and the ballast it needs"],
      ["aero_analysis", "Cd, CP and margin from subsonic to supersonic, drag by part"],
      ["ballast", "nose weight needed for a stability target, and its apogee cost"],
      ["compare_shapes", "every nose and fin edge profile flown against yours"],
      ["roll_analysis", "roll rate from fin misalignment, and the tolerance to build to"],
    ],
  },
  {
    q: "Will recovery work?",
    why: "Deployment loads, parachute sizes, pins and charges.",
    tools: [
      ["together:recovery", "loads, pins, the charge for every bay and the sections' landing, in one run"],
      ["recovery_analysis", "each deployment's speed, opening load, pins needed, descent rate"],
      ["parachute_sizes", "descent rate against canopy size for a few Cd values"],
      ["shear_pins", "pins to hold a joint shut"],
      ["ejection_charge", "black powder for each bay"],
      ["recovery_bay_fit", "do the chutes and cords fit?"],
      ["deployment_delay_sweep", "what if a charge fires late?"],
      ["descent_energy", "landing energy of each section"],
    ],
  },
  {
    q: "Will it hold together?",
    why: "Fins, airframe, heat and tanks.",
    tools: [
      ["together:fins", "flutter, stress and heating of the fins in one run"],
      ["together:airframe", "joint loads and the UTAT diagrams in one run"],
      ["fin_flutter", "fin flutter speed against the speed flown"],
      ["fin_fea", "stress, deflection and vibration of one fin (needs CalculiX for the full result)"],
      ["structural_loads", "axial and bending loads at every joint"],
      ["load_diagrams", "shear and bending moment diagrams by the team's UTAT method"],
      ["compare_materials", "fins or airframe in other materials and thicknesses"],
      ["aero_heating", "nose and fin temperatures, from about Mach 2"],
      ["pressure_vessel", "tank and chamber burst and proof margins"],
    ],
  },
  {
    q: "Which motor, and can the design do better?",
    why: "Trade studies that fly many versions of the rocket.",
    tools: [
      ["simulate_engine", "your own engine's thrust from its design, before a firing"],
      ["rank_motors", "every motor that fits, flown and ranked"],
      ["optimize_fins", "the best fin shape within the rules"],
      ["sweep", "vary one thing and see apogee and stability"],
      ["optimize", "let it find values for a goal"],
      ["monte_carlo", "landing area and spread with random wind and launch errors"],
    ],
  },
  {
    q: "Launch day and electronics",
    why: "The day's weather, the rail, altimeters and radios.",
    tools: [
      ["together:launch", "forecast, rail buttons and flight card in one run, flown in the day's weather"],
      ["together:avionics", "altimeter settings, sensors, batteries and radio in one run"],
      ["weather_forecast", "the forecast winds and air, applied to the flight"],
      ["rail_buttons", "where the buttons go, real rail exit speed"],
      ["altimeter_settings", "primary and backup settings, Mach lockout"],
      ["flight_card", "the one-page card for the range"],
      ["sensor_check", "will the sensors saturate?"],
      ["power_budget", "batteries through the pad wait"],
      ["radio_link", "tracker range in flight and after landing"],
    ],
  },
  {
    q: "Reports, comparisons and data",
    why: "For reviews, other tools and after a flight.",
    tools: [
      ["generate_report", "design review report with the plots Launch Canada asks for"],
      ["compare_designs", "what changed since the last version or review"],
      ["progress_log", "this week's progress, written for the team channel"],
      ["compare_flight", "your altimeter log against the simulation"],
      ["export_geometry", "STL, DXF and the CFD run matrix"],
      ["import_aero_table", "use RASAero or CFD drag and CP"],
    ],
  },
];

/** A design review, in the order that saves rework. */
export const REVIEW: [string, string][] = [
  ["design_status", "See what is missing."],
  ["check_requirements", "Fix every FAIL."],
  ["aero_analysis", "Margin through Mach."],
  ["recovery_analysis", "Opening loads and pins."],
  ["fin_flutter", "Fins clear of flutter."],
  ["structural_loads", "Joints and couplers."],
  ["monte_carlo", "Landing area."],
  ["generate_report", "Write it up."],
];

/** The Standards page's sections: what each holds and which analyses read it. */
export const STD_SECTIONS: Record<string, { holds: string; usedBy: string }> = {
  competition: {
    holds: "The rule set the rule check applies (Launch Canada 2027 by default), the competition year and whether you enter the staged category.",
    usedBy: "Rule check, Readiness, Targets, the design review report, and the rule limits in the optimizers and parachute charts.",
  },
  launchSite: {
    holds: "Rail length and angle, the design wind speed, and the site's altitude, latitude and longitude.",
    usedBy: "New simulations' launch conditions, the rule check's wind case, Rail buttons, Fin stress and Airframe loads (gust), Launch-day forecast.",
  },
  recovery: {
    holds: "Your shear pins and their ratings, the rated load of the shock cord, eyebolts, quick links and swivel, shock cord and canopy cloth, packing factors, opening-load factors (Cx, fill constant), charge factors, and the landing energy limit.",
    usedBy: "Recovery loads (with the weakest harness part against the load), Late deployment, Opening shock, Shear pins, Ejection charge, Recovery bay fit, Landing energy, Recovery sections.",
  },
  structures: {
    holds: "Flutter margin and load safety factor, and per material: shear and Young's moduli, Poisson's ratio, strength and maximum service temperature.",
    usedBy: "Fin flutter, Fin stress (FEA), Airframe loads, Material trade, Aerodynamic heating, and the fin optimizer's flutter limit.",
  },
  electronics: {
    holds: "Battery circuits and cameras, e-matches and the time on the pad, the flight computer's sensors, altimeter choices (backup delays, Mach lockout), and the tracker radio.",
    usedBy: "Power budget and the rule check's battery energy limits (cameras included), Sensor ranges, Flight software test data, Altimeter settings, Radio link.",
  },
};

/** What a standards value means, by its path below the section ("recovery.openingForceCoefficient"). */
export const STD_HELP: Record<string, string> = {
  "launchSite.name": "Name of the site, for reports.",
  "launchSite.altitudeMsl": "Pad height above sea level, e.g. 300 m. Sets the air density at deployment and for the whole flight.",
  "launchSite.latitude": "Decimal degrees, north positive, e.g. 47.98. Used by the forecast and the landing map.",
  "launchSite.longitude": "Decimal degrees, east positive, west negative, e.g. -81.85.",
  "launchSite.railLength": "Rail length new simulations use, e.g. 18.5 ft for Launch Canada's 1515 rail.",
  "launchSite.launchAngleFromVertical": "Rail tilt from vertical, e.g. 6 deg (= 84° above the horizon).",
  "launchSite.designWindSpeed": "The wind the design must handle, e.g. 30 km/h: the rule check's wind case, the crosswind for rail buttons, the gust for fin and airframe loads.",
  "recovery.openingForceCoefficient": "Cx: peak opening force ÷ steady drag at the same speed. 1.4 is Knacke's infinite-mass value.",
  "recovery.openingLoadMethod": "infinite_mass (Cx × q × CdA, conservative) or finite_mass (fill simulation) for the design load.",
  "recovery.canopyFillConstant": "n in fill time = n × diameter ÷ speed. Lower is more conservative.",
  "recovery.inflationExponent": "How the canopy area grows while filling. Lower is more conservative.",
  "recovery.shearPinHoldSafetyFactor": "Pins must hold this × the load trying to open the joint, e.g. 2.",
  "recovery.harnessSafetyFactor": "Shock cord, links and eye bolts rated for this × the opening load, e.g. 2.",
  "recovery.ejectionForceSafetyFactor": "Charges sized for this × the force to break the pins, e.g. 1.5.",
  "recovery.backupChargeFactor": "Backup charge = primary × this, e.g. 1.25.",
  "recovery.blackPowderBulkDensity": "For the charge well volume, e.g. 1.0 g/cm3.",
  "recovery.packingFactor": "Real packed volume ÷ calculated, e.g. 2 when nothing is measured. Measure yours and add it below.",
  "recovery.maxLandingEnergy": "Highest kinetic energy at touchdown per separately landing section, e.g. 75 ft-lbf.",
  "recovery.shockCord.width": "Width of your shock cord, for bay volume.",
  "recovery.shockCord.thickness": "Thickness of your shock cord, for bay volume.",
  "structures.flutterMinMargin": "Flutter speed must be at least this × the airspeed everywhere in the flight, e.g. 1.5.",
  "structures.flutterConstant": "The constant in the NACA TN 4197 flutter formula; leave it unless you have a reason.",
  "structures.loadSafetyFactor": "Fins and airframe sized for this × the flight load, e.g. 2.",
  "electronics.altimeter.backupDrogueDelay": "Backup drogue fires this long after apogee, e.g. 1 s.",
  "electronics.altimeter.backupMainOffset": "Backup main fires this much lower than the primary, e.g. 100 ft.",
  "electronics.altimeter.baroUnreliableAboveMach": "Above this Mach the barometer reads wrong (shock waves), e.g. 0.7.",
  "electronics.altimeter.machLockoutMargin": "Lockout kept on this long after dropping below that Mach, e.g. 1 s.",
  "electronics.power.padWait": "Time the electronics are on at the pad, e.g. 2 h.",
  "electronics.power.recoveryTime": "Time on after landing until found, e.g. 2 h.",
  "electronics.power.capacityDerating": "Usable fraction of rated battery capacity, e.g. 0.8.",
  "electronics.power.ematch.resistance": "E-match bridge resistance in ohms, e.g. 1.6.",
  "electronics.power.ematch.allFireCurrent": "Current that always fires it, in amps, e.g. 1.0.",
  "electronics.power.ematch.wiringResistance": "Wires and switch, in ohms, e.g. 0.3.",
  "electronics.power.ematch.currentMargin": "Current delivered must be this × the all-fire current, e.g. 2.",
  "electronics.radio.frequencyMhz": "Tracker frequency in MHz, e.g. 915 or 433.",
  "electronics.radio.txPowerDbm": "Transmit power in dBm: 20 dBm = 100 mW.",
  "electronics.radio.txAntennaGainDbi": "Rocket antenna gain, e.g. 2.15 dBi for a dipole.",
  "electronics.radio.rxAntennaGainDbi": "Ground antenna gain, e.g. 7 dBi for a 3-element Yagi.",
  "electronics.radio.rxSensitivityDbm": "Weakest signal the receiver decodes, e.g. -123 dBm.",
  "electronics.radio.lossesDb": "Cables, connectors, airframe, e.g. 3 dB.",
  "electronics.radio.requiredMarginDb": "Margin wanted above the sensitivity, e.g. 10 dB.",
  "electronics.radio.groundStationHeight": "Ground antenna height, e.g. 2 m.",
  "electronics.radio.rocketAntennaHeightOnGround": "Rocket antenna height after landing, e.g. 0.1 m in the grass.",
  shearPins: "Your shear pins and the force that breaks one. Add each size you use; analyses offer these by name.",
  measuredPackingFactors: "Packing factors you measured on real bays; use them instead of the default.",
  shearModulus: "In-plane shear modulus G per material (names separated by | match the design's material names). Fin flutter uses it.",
  youngsModulus: "Young's modulus E per material: fin FEA and shell buckling.",
  poissonRatio: "Poisson's ratio per material: fin FEA.",
  strength: "Allowable stress per material (yield for metals, failure for laminates): fin FEA, airframe loads, material trade.",
  maxServiceTemperature: "Highest temperature per material (resin glass transition, plastic softening): aerodynamic heating.",
  sensors: "Your flight computer's sensors with range, noise and resolution; replace the typical ones with yours.",
  circuits: "Each battery circuit: battery, capacity, average draw and what it powers.",
  cameras: "Each camera on its own battery: capacity, draw and recording time. Checked with the batteries in Power budget and the energy limits.",
  harness: "Rated load of each harness part (shock cord, eyebolts, quick links, swivel). Recovery loads compares the weakest with the opening load × the harness safety factor.",
};

/** Keyboard shortcuts and habits worth knowing. */
export const TIPS: [string, string][] = [
  [keys("K"), "Search anything: an analysis by what it is for (FEA, chute, wind), a page, a part, a setting."],
  ["ⓘ", "Beside every analysis and input: what it needs, what it gives, an example in your units."],
  ["*", "A needed input. Empty inputs use the design and the team standards."],
  [keys("Z"), "Undo any edit, including those an analysis or the assistant made."],
  [keys("S"), `Save; ${keys("S", true)} saves as.`],
  ["?", "Opens the keyboard shortcuts from anywhere; the Help button at the foot of the left rail has the rest of the Guide and the tour."],
  ["Search", `Search (${keys("K")}) finds a setting of the selected part ("wall thickness"), a team standard ("pin rating"), a target, a view mode or an action, and takes you to it.`],
  ["Folding", "Every panel folds from its title; right-click a title to fold the others. Properties sections, analysis groups, target groups and Settings fold too."],
  ["Run together", "On the Analysis page, entries marked \"3 in 1\" (Recovery check, Fin check, Airframe structures, Stability check, Launch day, Avionics check) run several analyses from one form: one line per part at the top of the result, then each part in full."],
  ["Progress", "Long runs (Monte Carlo, optimizers, the launch planner, Run all, video) show a bar counted by the engine (flights, frames, simulations) and the time left."],
  ["Resizing", "Drag the gap between two panels to make one bigger: the parts list, Properties and the 3-D view on Design, the list of analyses and its inputs, the simulations and the plot on Flights, and the two columns of Launch, Targets, Flight data and History. A line shows where it can be dragged. Double-click it for the panel's own size again. The sizes are kept; Settings › Reset the layout puts them all back."],
  ["High speed", "Above Mach 0.8 the Design page shows High-speed drag. Use the high-speed model to fly on the fins' real section (bevelled, double wedge, biconvex) and the lower base drag while the motor burns, or import RASAero II's aero export; either sits side by side with OpenRocket's apogee, speed, CD and stability."],
  ["Right-click", "Anything: a part, a motor, a simulation, a target, a standard, an analysis, a result, a panel title. Each gives its quick commands; empty space gives the page's own and the app's (search, undo, save)."],
  ["Parts", `Drag in the list to move a part into another; Alt+↑/↓ moves it up or down; ${keys("D")} duplicates; ${keys("C")} and ${keys("V")} copy and paste into the selected part; right-click for all of these.`],
  ["Move", "Drag the selected part along the rocket in the view: it lines up with the edges of the parts near it (hold Alt to place it freely). Properties › Position › Line up puts it at the front, middle or back of its parent."],
  ["↑ ↓", "In a number box, the arrow keys step the value (Shift: ten times more, Alt: ten times less)."],
  ["Find", "The box at the top of Properties finds any setting of the part, folded sections included."],
  ["Units", "Type a unit with any number (3 in, 20 km/h, 270 deg). Settings switches metric and imperial."],
  ["Problems", "The warning triangle at the top right lists errors and flight warnings, and reports a bug."],
  ["Assistant", "The robot button: ask Claude or ChatGPT about the design; it uses the same tools."],
];

/** Per target on the Targets page: what changes the number, and where to work on it (an analysis or a page). */
export const TARGET_HELP: Record<string, { changes: string; actions: { label: string; tool?: string; page?: string }[] }> = {
  apogee: { changes: "The motor's impulse, the lift-off mass and the drag. The optimizer finds the change that reaches a goal.", actions: [{ label: "Optimizer", tool: "optimize" }, { label: "Rank motors", tool: "rank_motors" }] },
  maxVelocity: { changes: "The motor's impulse and burn time, and the drag.", actions: [{ label: "Rank motors", tool: "rank_motors" }] },
  maxMach: { changes: "The motor's impulse and burn time, and the drag. Above Mach 0.8, check the drag with a RASAero table.", actions: [{ label: "Rank motors", tool: "rank_motors" }, { label: "High-speed drag", tool: "high_speed_aero" }] },
  maxAcceleration: { changes: "The motor's peak thrust over the lift-off mass.", actions: [{ label: "Rank motors", tool: "rank_motors" }] },
  railExitVelocity: { changes: "A longer rail, a motor with more thrust at ignition, or less mass.", actions: [{ label: "Rank motors", tool: "rank_motors" }, { label: "Rail buttons", tool: "rail_buttons" }] },
  thrustToWeight: { changes: "A motor with more average thrust, or less mass.", actions: [{ label: "Rank motors", tool: "rank_motors" }, { label: "Motors page", page: "motors" }] },
  minStability: { changes: "More fin area, fins further aft, or weight in the nose raise it.", actions: [{ label: "Nose ballast", tool: "ballast" }, { label: "Fin optimizer", tool: "optimize_fins" }] },
  maxStability: { changes: "Smaller fins or less nose weight lower it. It peaks near burnout, when the motor is lightest.", actions: [{ label: "Stability vs Mach", tool: "aero_analysis" }, { label: "Fin optimizer", tool: "optimize_fins" }] },
  flutterMargin: { changes: "Thicker fins, a stiffer laminate, or a shorter span raise it.", actions: [{ label: "Fin optimizer", tool: "optimize_fins" }, { label: "Material trade", tool: "compare_materials" }, { label: "Fin flutter", tool: "fin_flutter" }] },
  liftoffMass: { changes: "Every part's mass and the motor's propellant.", actions: [{ label: "Mass budget", tool: "mass_budget" }] },
  timeToApogee: { changes: "The motor, the mass and the drag.", actions: [{ label: "Optimizer", tool: "optimize" }] },
  drogueDescentRate: { changes: "The drogue's size and drag coefficient.", actions: [{ label: "Parachute size chart", tool: "parachute_sizes" }] },
  mainDescentRate: { changes: "The main's size and drag coefficient.", actions: [{ label: "Parachute size chart", tool: "parachute_sizes" }] },
  groundHitVelocity: { changes: "The main's size; each section's landing energy follows from it.", actions: [{ label: "Parachute size chart", tool: "parachute_sizes" }, { label: "Landing energy", tool: "descent_energy" }] },
  landingDistance: { changes: "The wind, the drogue's descent rate and the main's deployment altitude.", actions: [{ label: "Monte Carlo", tool: "monte_carlo" }, { label: "Launch page", page: "launch" }] },
  flightTime: { changes: "Mostly the descent rates under each parachute.", actions: [{ label: "Parachute size chart", tool: "parachute_sizes" }] },
};

/**
 * Per rule of the rule check, matched on its name: why the rule is there and what changes the result, and the row of
 * the Targets page that holds the same number. The first match wins.
 */
export const RULE_HELP: { re: RegExp; why: string; changes: string; target?: string }[] = [
  { re: /models' range/i, why: "OpenRocket's drag and stability models lose accuracy here (supersonic body drag, high angle of attack), so the numbers need a second source.", changes: "Import a RASAero aero table or use the high-speed drag model; a slower motor stays in range." },
  { re: /launch angle/i, why: "The range flies every rocket at this angle; the simulation has to match to predict drift and landing.", changes: "The launch angle of each simulation, or Use the team's site on the Flights page." },
  { re: /launch site altitude/i, why: "The air density at the pad sets the apogee, the deployment speeds and the opening loads.", changes: "The site's altitude on Standards › Set up." },
  { re: /rail departure velocity in design wind/i, why: "The rail exit speed against the angle of attack the design wind gives off the rail.", changes: "A longer rail, a motor with more thrust at ignition, or less mass.", target: "railExitVelocity" },
  { re: /rail departure velocity/i, why: "Below this speed the fins cannot hold the rocket straight against the wind as it leaves the rail.", changes: "A longer rail, a motor with more thrust at ignition, or less mass.", target: "railExitVelocity" },
  { re: /thrust-to-weight/i, why: "Low thrust for the weight means a slow climb off the pad that the wind can turn.", changes: "A motor with more average thrust, or less mass.", target: "thrustToWeight" },
  { re: /stability.*\(maximum/i, why: "An over-stable rocket turns into the wind after rail exit, flies lower and lands further upwind.", changes: "Smaller fins or less nose weight lower it. It peaks near burnout, when the motor is lightest.", target: "maxStability" },
  { re: /stability.*\(minimum/i, why: "Below the minimum a gust or the rail exit can turn the rocket further than its fins bring it back.", changes: "More fin area, fins further aft, or weight in the nose.", target: "minStability" },
  { re: /static margin as %/i, why: "A margin in percent of the length catches long rockets whose margin in calibers looks fine.", changes: "More fin area, fins further aft, or weight in the nose.", target: "minStability" },
  { re: /damping ratio/i, why: "Too little damping lets the rocket keep oscillating after a gust; too much makes it slow to correct.", changes: "Fin size and position, the length and how the mass is spread." },
  { re: /length-to-diameter/i, why: "A long, slender airframe bends and can flutter as a whole.", changes: "A shorter airframe or a larger diameter." },
  { re: /maximum mach/i, why: "Above Mach 0.8, OpenRocket's drag and the fins' flutter and heating need checking with other tools.", changes: "The motor; check the drag with a RASAero table and the fins with the Fin check.", target: "maxMach" },
  { re: /flutter/i, why: "Fins that flutter can tear off in flight.", changes: "Thicker fins, a stiffer laminate, or a shorter span.", target: "flutterMargin" },
  { re: /rail button material/i, why: "Metal buttons can gall the rail and are not allowed.", changes: "Rail buttons machined from Delrin (POM)." },
  { re: /avionics bay layout/i, why: "Above Mach 0.7 the pressure the altimeter reads depends on the bay and its holes; a crescent bay can read wrong and fire early.", changes: "A concentric bay with concentric sampling holes, in an RF-transparent tube where radios are inside." },
  { re: /redundant deployment/i, why: "One failed altimeter must not lose the recovery.", changes: "Two independent altimeters, each firing its own charges." },
  { re: /power supply/i, why: "One battery failing must not take out both altimeters or the tracker.", changes: "A separate battery for each altimeter and the tracker." },
  { re: /dress rehearsal|pop test/i, why: "The range wants proof the team can assemble, arm and separate the rocket as planned.", changes: "Do the test and keep the record (photos, video, the checklist)." },
  { re: /dual-event/i, why: "From high up, a main opened at apogee drifts far and opens fast.", changes: "A drogue at apogee and the main at a low altitude." },
  { re: /drogue descent rate/i, why: "Too slow drifts far; too fast loads the main and its harness when it opens.", changes: "The drogue's size and drag coefficient.", target: "drogueDescentRate" },
  { re: /main deployment altitude/i, why: "Opening low keeps the drift short; the rules cap the height.", changes: "The main's deployment altitude.", },
  { re: /landing descent rate/i, why: "The landing speed sets the damage and each section's landing energy.", changes: "The main's size and drag coefficient.", target: "mainDescentRate" },
];

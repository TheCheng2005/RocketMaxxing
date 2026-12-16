# RocketMaxxing

RocketMaxxing is a desktop app for designing, simulating and checking competition rockets, for Mac, Windows and
Linux. It is free, runs offline and needs no account or AI subscription. It runs OpenRocket 24.12's physics plus this
project's engineering tools, and it reads and writes ordinary OpenRocket `.ork` files, so a design can go back and
forth between the two programs. (The same engine also runs on its own for AI assistants: see [MCP.md](MCP.md).)

**Contents:** [Install](#install) · [Getting help in the app](#getting-help-in-the-app) · [Pages](#pages) ·
[The assistant](#the-assistant-optional) · [Good to know](#good-to-know) · [Running from source](#running-from-source) ·
[How it works](#how-it-works) · [Development](#development) · [Not in RocketMaxxing yet](#not-in-rocketmaxxing-yet)

Version 1.5 covers OpenRocket's three main tabs, and adds the engine's engineering tools, the team's targets with
live margins, flight data after a launch, and an optional assistant. Parts can be dragged, lined up, copied and
pulled apart in an exploded view, and right-click, search, a Guide and a tour make it easy to find things. See
[the plan](dev/APP_PLAN.md) for what comes next.

![Design page](rocketmaxxing/design.png)

## Install

RocketMaxxing runs on macOS (Apple Silicon and Intel), Windows and Linux. Download the installer for your computer
from the [Releases page](https://github.com/TheCheng2005/RocketMaxxing/releases):

| Computer | File |
|---|---|
| Windows | `RocketMaxxing-<version>-windows-x64.msi` |
| Mac with Apple Silicon (M1 and later; Apple menu > About This Mac says "Apple M...") | `RocketMaxxing-<version>-macos-apple-silicon.dmg` |
| Mac with Intel | `RocketMaxxing-<version>-macos-intel.dmg` (also runs on Apple Silicon, through Rosetta) |
| Linux (Debian, Ubuntu) | `RocketMaxxing-<version>-linux-x64.deb` |

Each is about 240 to 300 MB: it carries its own Java and the Chromium its window runs on, so nothing else needs
installing. The newest build of every change is also on GitHub under **Actions > RocketMaxxing installers** (open the
latest green run and download the one for your computer; it comes zipped).

**On a Mac**

1. Open the `.dmg` and drag RocketMaxxing into Applications.
2. The app is not signed with an Apple developer certificate yet, so the first time macOS refuses to open it. Open it
   once, then in **System Settings > Privacy & Security** click **Open Anyway** next to "RocketMaxxing was blocked",
   and confirm. Or, in Terminal: `xattr -dr com.apple.quarantine /Applications/RocketMaxxing.app`. After that it opens
   like any other app.
3. It opens in its own window. Designs go in `~/RocketMaxxing`.

On the Mac, the keyboard shortcuts work as in any Mac app: Open Design ⌘O, Save ⌘S, Save As ⇧⌘S, Close Window ⌘W,
Minimize ⌘M, and Undo, Redo, Cut, Copy, Paste and Select All. The menu bar has only the RocketMaxxing menu (the File,
Edit and Window menus are left out: on a Mac they could freeze the app's window); the same commands are in the
window's top bar and its right-click menus. Closing the
window keeps the app running in the Dock, as Mac apps do; clicking the Dock icon brings the window back, and the Dock
icon's menu has Show RocketMaxxing Window and Open Design. About and Quit are in the RocketMaxxing menu; Quit asks
first when a design has unsaved changes. Double-clicking an `.ork` or `.rkt` file in Finder opens it in RocketMaxxing
(or use Open With). Shortcuts are shown as ⌘ and work with Cmd: ⌘S, ⇧⌘S, ⌘O, ⌘Z, ⇧⌘Z.

**On Windows**

1. Run the `.msi`. It is not signed yet, so Windows may say it protected your PC: click **More info**, then
   **Run anyway**.
2. Start RocketMaxxing from the Start menu. Designs go in `RocketMaxxing` in your user folder, and double-clicking an
   `.ork` or `.rkt` file opens it in RocketMaxxing.

**On Linux**

1. `sudo apt install ./RocketMaxxing-<version>-linux-x64.deb`
2. Start RocketMaxxing from the applications menu. Designs go in `~/RocketMaxxing`.

**Updates.** When it starts, RocketMaxxing asks GitHub once a day whether a newer version is out and, if so, shows a
card with the installer for this computer (Help › Check for updates asks now; Settings › Files turns the daily check
off). It downloads nothing by itself: install the new version over the old one; designs, settings and the team
standards stay where they are. The check sends only the request itself (no designs, no identifiers), and 0.x versions
are offered pre-releases too.

**One app, one window.** On every system there is one RocketMaxxing per designs folder. Starting it again, or
double-clicking a design while it runs, hands over to the running app instead of starting a second one: its window comes to the front and opens the
design, and everything open stays open. On Windows and Linux the installers also register `.ork` and `.rkt`, and
closing the window quits the app (it asks first when a design has unsaved changes).

What the interface remembers (recent designs, colour scheme, units, folded panels, the tours you have seen, the 3-D
view's mode) is kept between launches in `~/.rocketmaxxing/ui-prefs.json`, for every designs folder; delete the file
to start afresh.

Optional extras are found where Homebrew, MacPorts or conda put them, even though an app started from the Dock does
not see the Terminal's PATH: `brew install ffmpeg` for smaller video files (without it the app makes the MP4
itself), CalculiX (`conda install -c conda-forge calculix`) for the fin FEA, and Claude Code or Codex for the assistant.

Help › About lists the third-party software inside and its licences (`THIRD-PARTY-NOTICES.txt`, next to the program).

## Getting help in the app

- **Help** at the foot of the left rail: getting started, what each page is for, which analysis, the team
  standards, keyboard shortcuts, tips, and the Design page tour. **?** opens the keyboard shortcuts from anywhere:
  every shortcut by where it works (anywhere, the parts list, the view, number boxes, plots, lists and menus).
  ⌘1 to ⌘9 (Ctrl+1 to Ctrl+9) go to the pages in the left rail's order.
- **Guide** (the ? at the top right, or Guide on the Start page): a first session step by step, with a button to
  each place; what each page is for; which analysis answers which question, with a design-review order; what the
  team standards hold and which analyses use each section; shortcuts.
- **Design page tour**: offered the first time the Design page opens, and from the Tour button on the View panel,
  the Guide or the search ("tour"). Twelve steps, each lighting up one part of the page (parts list, view and its
  modes, pictures, properties, summary, rule check, Add part, configuration, top bar) with what it is for and how to
  use it. Arrow keys or Back / Next move through it; Escape ends it.
- **Analysis › Start here** (the page opens on it): the analyses grouped by the question they answer (is it ready
  and legal, is it stable, will recovery work, will it hold together, which motor, launch day, reports), each with
  why you would run it, and a design review in order.
- **Standards**: an ⓘ per value (what it means, with an example) and the source of each default. Set up says
  what is still missing; the Guide lists what each section holds and which analyses read it.
- **ⓘ on every analysis and input**, and **search** (⌘K / Ctrl+K) for anything by what it is for: an analysis
  ("FEA", "chute size"), a page, an action (a view mode, the flight video, importing a motor, a new simulation), a
  part to add or one in the design, a setting of the selected part ("wall thickness"), a team standard ("rail
  length", "pin rating") or a target. Choosing one goes there: the setting's box, the standard's row lit up, the
  dialog open.
- Everything folds: each panel (click its title, or right-click it for the others), the sections of Properties,
  the analysis groups, the target groups (flight, off the rail, stability and structure, recovery and landing, mass)
  and the sections of Settings.

![Guide: which analysis](rocketmaxxing/guide.png)

![Analysis: Start here](rocketmaxxing/start-here.png)

![Design page tour](rocketmaxxing/tour.png)

## Pages

| RocketMaxxing | OpenRocket | Notes |
|---|---|---|
| Design | Rocket design | Parts list on the left, the rocket in the middle, the selected part's properties on the right (no pop-up dialog). The add-part buttons are below the view; the ones that can't go where you are pointing are greyed out. Summary shows stability against your rule set's minimum, mass, length and a quick flight of the active configuration. Fins show their outline (freeform fins are drawn and edited there); parts with a catalogue have a Catalogue button; every part can be given a paint colour and a **decal**: a picture (logo, stickers, a pattern or a texture) wrapped round the part or laid on a fin, as OpenRocket's Appearance tab (Properties › Appearance), with its size, place and turn and whether it repeats, mirrors, stretches its edge or sits once as a sticker. It shows in the 3-D view and the photo studio and is saved inside the .ork. Parts move by dragging in the list or along the rocket in the view (lining up with their neighbours), and the view has an exploded mode (see below). Picture makes an exploded, cut-away or outside 3-D image with a numbered parts list, or the side drawing with CG and CP; its **Photo studio** makes a picture for a poster or social media, as OpenRocket's: the rocket flying (with the motor's flame and smoke trail), on the pad or on display, a day, sunset, night or plain sky, the camera's angle, zoom and lens, the sun's direction and brightness, soft shadows and a soft focus, saved as a PNG up to 4K in Downloads. **Templates** writes a PDF of full-size templates to print and cut (fins with tabs, centering rings with the motor tube holes, bulkheads, transition shrouds, the nose cone profile and a fin marking guide), with scale bars to check it printed at 100%. **Scale** (right-click the rocket or a part) scales every length by a factor, or the rocket to a body diameter or overall length, with wall thicknesses, positions and masses as options. The fin outline has **Import outline** (a CSV of points, or a picture of the fin traced round its edge) and **Export CSV**. The Avionics bay button lays out a whole electronics bay between two tubes. **Connectors** adds the fittings a recovery harness is built from, in common sizes: eyebolts (#10 to 1/2"), U-bolts with plates (1/4" to 1/2"), forged eye nuts, quick links (3.5 to 10 mm), ball-bearing swivels and bow shackles. OpenRocket has no part of its own for these; each is a mass part of its Recovery hardware type, with a typical size and mass (weigh yours and type it in). |
| Motors | Motors & Configuration | One flight configuration at a time: choose it from the **Configuration** list at the top (New, Copy, Rename and Delete beside it; the choice is the active configuration everywhere). **Clear all** starts fresh: the other configurations go and this one is emptied (no motors, deployment and separation back to each part's own setting), the simulations stay and fly it; Undo brings them back, and below it are that configuration's motors, one card per motor mount (the motor, its impulse, thrust, burn time, size and ejection delay, with Change motor, Import motor file and Remove), when each parachute deploys and when each stage separates: one row each with the event (and the altitude for "Altitude") and the delay, changed in place; **Every configuration** in the panel's header makes a change go to all configurations. The motor cards share the width (one motor takes it all, two half each, three a third), and each shows the motor's thrust curve, beside the numbers when the card has room. **All configurations at a glance**, folded at the bottom, lists every configuration's motors; a click on a row chooses it. Each mount's card sets its overhang (how far the motor sticks out behind the mount; negative sets it inside) and says where the motor ends up in the tube. The motor list is OpenRocket's own database (the thrustcurve.org motors that come with OpenRocket 24.12, offline): it can be searched, filtered to motors that fit the mount, and shows the thrust curve. Import file adds a .eng, .rse or zipped motor file; Your own motor makes one from static-fire data (a thrust curve to paste or load from CSV, or the test stand's raw log as it was written: the load cell's offset is removed, the burn found and the noise averaged; or an average thrust and burn time) with its masses, delays and CG. Both are kept in the designs folder's `motors/` and load whenever the app starts, so a design keeps its motor. |
| Flights | Flight simulations | The simulations, then two windows that fill the rest of the screen: the selected one's **Conditions** and **Rule check** (tabs; the dot on Rule check is the worst result, and the tab you used last is remembered), and its plot, which grows with the window (the expand button at its top right covers the page with it; Esc or the button again brings it back). The table's **Lands from pad** column says how far from the pad and which way each flight lands. Each folded section of the conditions says in one line what is in it (the wind, the site, the rail, the time step, the extensions). Above the launch conditions, a line says whether the simulation flies from the team's launch site (Standards): when its altitude, location, rail or angle differ (an older file, or OpenRocket's default site at sea level), **Use the team's site** gives it the team's values and flies it again (one simulation or all of them), and the rule check warns until then. **Delete all** removes every simulation (after asking; configurations and motors stay). The arrow at the start of a row opens that simulation's launch conditions and results under it, for as many rows as you like (the arrow in the heading opens them all), and the **Plot** tick draws that simulation on the plot with the selected one. Pick one of the ready-made plots or use **Quantities, unit, axis** under the plot to choose what goes on the X axis (time, or any other variable, such as altitude against distance) and which variables go on the left and right axes; each quantity can have its own unit on this plot (feet for altitude) without changing the app's units, and **Save plot** keeps a setup under a name for next time. **Compare** (the same ticks as the list's Plot column) draws other simulations on the same axes (one colour per quantity, one line pattern per simulation; with a single quantity, one colour per simulation). A staged rocket's sustainer and booster are drawn as separate curves, each stage with its own tick box. With an altimeter log loaded on the Flight data page, **Flight log** adds the measured altitude. Video turns the selected flight into an animation (a chase camera, the separations and canopies, the numbers on screen): an MP4 saved to your Downloads folder (Open video and Show in folder once it is made; nothing plays inside the app), with the key-moment stills beside it and a GIF for chat if you ask. **Extensions** (under each simulation's settings), as OpenRocket's Extensions tab: air-start (the flight starts at an altitude and speed, for an upper stage lit in the air), roll control (canted fins holding a roll rate), damping moment, stop the simulation at a time or step, save every step as CSV, a JavaScript script that runs during the flight (any of OpenRocket's listener functions: postStep, preWindModel, handleFlightEvent...), or a Java listener class. Each change flies the simulation again. A script runs as code on your computer, so a new or changed script (and one in a file someone sent) stays off until you read it and turn it on; the assistant can write one but cannot turn it on. |
| Launch | (not in OpenRocket) | Launch day planning. Before a plan, the map shows the chosen simulation's own flight, in its own wind, from its pad (the site typed or set on Standards, else the simulation's): the ascent, the fall under the drogue and the descent under the main drawn in different line patterns, with apogee, the main opening and the landing (how far and which way) labelled, rings at round distances from the pad, the wind, and a time slider under the map (drag it, or **Play** the flight) that moves a marker along the path with the time, height, vertical speed and distance from the pad. Planning replaces it with the forecast's landing areas. Choose the simulation, the site's latitude and longitude (the Standards page's launch site fills them; coordinates typed here can be kept as the team's site with **Make this the team's site**, so new simulations and the rule check use them too), the day and hour, and the forecast (ECMWF's ensemble of 51 forecasts with winds at every height, 15 days ahead, or NOAA's GEFS, 31 forecasts, 10 days). **Plan the launch** flies the design up to the number of flights chosen, each in one of the forecasts with the launch angle dispersed, showing how many have flown; it stops sooner, from 150 flights on, once the landing area has settled (usually well under half the time of flying them all), and shows on a satellite map (or the street map) the areas holding 50, 95 and 99% of the landings, every landing, the flight in the forecast as it stands, and with a recovery-area radius the circle and how many land beyond it. Beside it: apogee, the landing in the forecast as is, the farthest landing, flight time, top and landing speed, and the forecast winds by height with the ensemble's range. **Save plan** keeps it in the designs folder's `plans/` to compare days. The map is fetched through the app and kept on this computer (`~/.rocketmaxxing/tiles`, renewed after 30 days), so a site looked at once still shows at the field without internet. Each forecast downloaded is kept too (`~/.rocketmaxxing/forecasts`, 60 days): **Forecast source** plans from one of them, or from an Open-Meteo file, without internet, and when Open-Meteo cannot be reached or its free daily limit (shared by everyone on the same internet connection) is used up, the plan uses the one kept for that site and day and says when it was downloaded. Imagery © Esri and its partners; map © OpenStreetMap contributors; forecasts by Open-Meteo (CC BY 4.0). |
| Standards | (not in OpenRocket) | The team's standards, which every check uses. A side menu: **Set up** (six cards to fill once a season: competition, launch site, rail and wind, recovery, the materials on this rocket, electronics; the header counts how many are done), **Rules** (the rule check of the open design as one table grouped by Launch, Stability, Structures and speed, Recovery and Electronics: the rule, this design's result, the limit, the reference and pass, warn or fail; a click opens the row's details beside it with the full limit and reference, why the rule is there, what changes the result, where to change it and the same number on Targets; ↑ ↓ step, Esc closes, and the table drops columns as it narrows, as on Targets; **By hand** is the checklist of what only the team can check, ticked on this computer), **Structures** (one row per material with Young's and shear moduli, Poisson's ratio, strength and maximum temperature, the parts of the open design made of it, and the materials it uses that have no data; **Add material** fills them in), **Recovery** (shear pins, the rated load of the shock cord, eyebolts, quick links and swivel, shock cord and canopy cloth, packing, opening loads, charges and landing), **Electronics** (batteries and cameras with their energy, power budget, sensors, altimeter, tracker radio) and **Changes** (every value the team changed, with its default and **Reset**). The launch site here is the one every page uses: new simulations, the launch planner and the rule check; when the open design's simulations fly from elsewhere, Set up offers to move them all. Only what the team changes goes into its file (`openrocket-mcp.json`); a dot marks those values. **Export for design review** writes the standards as Markdown. **Your materials** (OpenRocket's Preferences › Materials) adds the team's own laminate, filament, canopy cloth or cord with its density; every part's material list offers them, and they are kept beside the designs (`materials.json`). |
| Targets | (not in OpenRocket) | Every number of the flight (apogee, speeds, rail exit, thrust to weight, stability, flutter margin, descent rates, landing, mass) in one table against what it is held to: the team's target (a minimum, goal and maximum) and the competition rule that limits the same number (rail exit speed, thrust to weight, stability, descent rates), with the source, the requirement, the margin and its percentage, and Met, Close (met by less than 5%, or outside the rule's recommended range) or Missed. When both apply, the one with less room decides. **All**, **With a limit** and **Missed or close** filter the rows. Clicking a row opens its details beside the table: the value and what it is short of or clear by, where in the flight it is read (the fin and altitude for flutter, the time and Mach for stability), the team's limits to type (in the unit shown or with its own, "9500 ft"; = now sets one to the current value), the rule's limits and what it recommends, what changes the number, and the analyses that work on it (the fin optimizer for flutter, the parachute chart for descent rates…). ↑ and ↓ step through the rows, Esc closes. The details can be made wider or narrower by dragging their edge; as the table narrows it drops, in order, the status word, the source, the %, the margin and the requirement, and on a narrow window the details open over the table. A value that cannot be used (a minimum above the maximum, a goal outside the limits) is refused and its box marked. **Export** saves the table as Markdown for a design review; **Ask** sends the missed and close rows to the assistant. All the other rules are on Standards › Rules. |
| Flight data | (not in OpenRocket) | Two tabs. **After a flight**: drop the altimeter log (or click to choose it) and it is compared with the simulation straight away: apogee, time to apogee and both descent rates against the simulated ones, the two altitude curves, and the drag factor that matches the measured apogee (with an accelerometer column, thrust and drag fitted separately). The day's wind, rail angle, site altitude and temperature are optional; logs compared this session are listed to switch between. **Past rockets**: read a folder of old designs and logs to see how well apogee was predicted over the years, and open or compare any of them. |
| History | (not in OpenRocket) | The design's history grouped by save: **Not saved** on top (with Save and Redo), then each save with the changes that led to it and **Open this version** (a copy of the file is kept at each save, `history/versions/`, the newest 200). Changes read as "Fins: thickness 4 mm" or "Main: deploys at altitude 1200 ft"; motor, deployment and stage separation changes are recorded and can be undone too. **Undo** (or **Undo to here**) sits on the changes this session can still take back; undone ones are struck through. Opens fold into one line; changes made before the file was opened again and never saved show folded as **Closed without saving**. The team standards' changes are beside it with **Put back**. **All designs** lists everything by day; Search filters. Kept in the designs folder (`history/journal.jsonl`, the newest 5000 events). |
| Analysis | (not in OpenRocket) | 54 analyses from the engine, by area: rule check, readiness, checking meeting notes against the design, Launch Canada probation level; stability and drag vs Mach, ballast, shape trades; recovery loads, parachute sizing, late deployment, shear pins, ejection charge, opening shock, bay fit, parachute catalogue, landing energy; fin flutter, fin stress (FEA with CalculiX), airframe loads, load diagrams (the UTAT method: shear, bending moment and axial force along the rocket), heating, material trade, pressure vessel; avionics bay, launch-day forecast, rail buttons, flight card, altimeter settings, sensors, simulated sensor data for flight software, radio link, power budget, winds aloft; Monte Carlo, engine prediction (a solid, hybrid or liquid engine's thrust from its design, before a firing), motor ranking, parameter sweep, fin planform optimizer, optimizer; part from a shop link, compare designs, progress log, edit history, RASAero table import, flight log against the simulation; report, CSV and geometry export, templates to print. Six entries run several analyses together from one form (marked "3 in 1" and so on, at the top of their groups): **Recovery check** (recovery loads, the ejection charge for every bay that holds a parachute, recovery sections), **Fin check** (flutter, FEA, heating), **Airframe structures** (joint loads and the UTAT load diagrams), **Stability check** (stability and drag vs Mach, nose ballast), **Launch day** (the forecast set in the simulation, rail buttons, the flight card flown in that weather) and **Avionics check** (altimeter settings, sensor ranges, power budget, radio link); the result starts with one line per part (PASS, WARN or FAIL where it has one, and the number to act on, linking down to it), then each part in full, and a part that fails does not stop the others. Pick one, fill in what it asks for (simulation, parts and other designs from lists, files with Browse, lists of items as small tables), run. Results show as tables with pass, warn and fail in colour, plots, and a Show button for files it writes. |

Every panel and section folds (click its title). The Parts and Properties panels fold to a strip at the side to give
the view more room. Panels can also be **resized**: drag the gap between two panels (a line shows where it can be
dragged). That covers the parts list, Properties and the 3-D view's height on Design, the list of analyses and the
inputs' height on Analysis, the simulations on Flights (the windows under them take the rest), and the two columns of Launch, Targets, Flight
data and History. Double-click the gap for the panel's own size again, or use the arrow keys on it. What is folded and
how big each panel is are remembered; Settings › Reset the layout puts them back.

### RocketMaxxing projects (.rmx)

An `.ork` holds the rocket and its simulations. Everything else RocketMaxxing knows about a design lives elsewhere: the
team standards and targets, the motors you imported or made from a static fire, the RASAero aero table, the progress
log, flight logs and saved plots. **Save as a RocketMaxxing project** (the arrow beside Save) puts them all in one
`.rmx` file to keep or hand to another team:

| In the project | When you open it |
|---|---|
| The design, as a whole `.ork` with its simulations | Opens; Save writes the project again |
| Motors it flies that are not in OpenRocket's list | Join your motors, so the design flies them |
| The RASAero aero table | In use, as it was |
| Team standards and targets | Offered: **Use them** (yours are kept as `openrocket-mcp.json.bak`) |
| Units and number format | Offered when they differ from yours |
| Saved plots | Offered: **Add them** |
| The flight log loaded on the Flight data page | Put in the designs folder's `flight logs`; **Compare it** opens it there |
| The progress log | Put beside the project |

Nothing personal travels: not your recent files, layout, theme or the assistant's settings. A project is a zip file
with the `.ork` inside, so anyone without RocketMaxxing can still take the rocket out and open it in OpenRocket. Double-
clicking a `.rmx` opens it in RocketMaxxing once the app is installed.

### Opening files from other programs

RocketMaxxing opens OpenRocket `.ork`, RockSim `.rkt` and RASAero II `.CDX1` files. An `.ork` is its own format and
comes in whole: parts, materials, motors, flight configurations, simulations and their results. The other two are read
by OpenRocket's importers and carry less, so a design opened from one comes with an **import check**:

- **Left out**: parts OpenRocket could not place (fins on an inner tube, pods on a nose cone, ring tails), motors it does
  not know, and a count when the file has more parts than came in.
- **Check these**: a length that differs from the one the other program wrote in its file, part masses that add up
  differently, masses or CGs typed in by hand, a stability figure that cannot be right (a sign that a fin or body part
  came in at the wrong size or place), and shapes OpenRocket's aerodynamics handle roughly.
- **To set up next**: what that kind of file never carries. RockSim files come in without motors or simulations;
  RASAero files describe the outside of the rocket only, so masses come from default materials.

The check opens once when the file is opened, and the **Imported from …** mark beside the design's name opens it again.
The original file is never written over: Save writes an `.ork`. An `.ork` that OpenRocket had to change while reading
(written by an older version, or using a motor that is not in the database) shows the same check.

A team motor imported into OpenRocket on another computer (a hybrid's or a static fire's own `.rse` or `.eng`) is
stored in the `.ork` by name only, and OpenRocket leaves its mount empty when its database does not have it. RocketMaxxing
reads the file for where each motor went, so the Motors page shows the missing motor in its mount, by name, with an
**Import** button, and the configuration list marks it "(motor missing)"; running that configuration says which motor
to import instead of flying without it. Import the file on the Motors page and the motor goes
back into every mount and configuration that used it, with its delay and ignition, without marking the design edited.
Imported motors are kept in the designs folder's `motors/` and loaded when the app starts, so the design opens whole
next time.

### High-speed drag: the model, and RASAero beside OpenRocket

OpenRocket's drag is least sure from Mach 0.8 up, for two reasons a team can do something about. It knows only square,
rounded and "airfoil" fin edges: square edges cost a great deal of drag (half the total on a rocket with 1/4 in fins),
an "airfoil" fin has no drag from its thickness above Mach 1, and the bevelled flat plate most high-power fins are
cannot be described. And it uses the coasting base drag while the motor burns, when the exhaust fills part of the base.

When the active configuration's flight reaches Mach 0.8, the Design page shows a **High-speed drag** panel. **Use the
high-speed model** flies every simulation of the design on RocketMaxxing's own model:

- **Fin section**: as in the design, bevelled edges (hexagonal, with the bevel's length; three thicknesses if not
  given), double wedge or biconvex. A sharp-edged section loses the blunt-edge drag and gets its supersonic thickness
  drag from linear theory, K (t/c)² / √(M² − 1) on the fin's area (K = 2 × chord / bevel, 4 or 16/3), faired in from
  Mach 0.85.
- **Nozzle exit**: the base drag falls, while the motor burns, by the share of the base the nozzle exit covers (0.6 of
  the motor's diameter if not given).
- Friction, nose and body drag, coasting base drag and the centre of pressure stay OpenRocket's, and the model is
  applied as a correction to OpenRocket's drag at each instant of the flight, so altitude and angle of attack still
  count. It is worked out again whenever the rocket changes and is kept with the design.
- The panel shows the flight on both (apogee, top speed, Mach) and CD against Mach, coasting and burning.

Its limits: sharp-edged fins get no pressure drag below Mach 0.85; a swept leading edge holds the thickness drag at
K (t/c)² / tan(sweep) until it is supersonic (USAF DATCOM), but the fins' finite span is not allowed for; it is good to
about Mach 5; and it has not been checked against flight data above Mach 1. It does not replace RASAero where
a competition asks for RASAero's own numbers: Launch Canada asks for RASAero's CP and CD when the airframe's diameter
changes. For that, the same panel imports a RASAero table, which takes the model's place:

- With no table: the flight's top Mach, OpenRocket's CD through Mach, and **Import RASAero CSV**: the file RASAero II
  exports from its aero data (Mach, Alpha, CD, CD Power-Off, CD Power-On, CP, with CP in inches from the nose tip),
  beside **Use the high-speed model**.
- With a table: the flight on both models side by side (apogee, top speed, top Mach, time to apogee, rail exit,
  lowest stability with each model's CP) and the difference, flagged from 5% (or 0.5 cal); CD against Mach for
  OpenRocket and RASAero (power off and on); and CD and CP by Mach from both, Mach 0.8 to 1.2 shaded. Replace or remove
  the table from the panel.

Once imported, the table's drag is used in every flight of the design (quick flight, Flights, targets, analyses; the
Summary's apogee says "RASAero drag") and its CP in the rule check; the panel's OpenRocket column is the same flight on
OpenRocket's own drag. The table is saved next to the design (`rocket.aero.json`). On a staged rocket, the sustainer's
own run goes in from Analysis › RASAero aero table, by stage.

On the **Flights** plot, a design that flies on a RASAero table or the high-speed model has a tick under the plot,
**Beside it: the same flight on OpenRocket's own drag**: every curve is drawn twice, the legend saying which drag each
is. Without a table, a flight above Mach 0.8 says under its plot that the drag is OpenRocket's only, with a link to this
panel. RASAero II itself is a separate Windows program:
RocketMaxxing reads its exported file rather than running it.

![RASAero vs OpenRocket](rocketmaxxing/rasaero.png)

### Right-click

Right-click anything for its quick commands; empty space gives the page's own and the app's (search, undo, redo,
save, the Guide, settings). Text boxes keep the system's menu (cut, copy, paste). The menu works with the arrow keys
and Enter.

| Page | Right-click on | Commands |
|---|---|---|
| Start | a recent file, an example | open, show in its folder, copy its path, remove from the list, clear the list |
| Design | a part (list or view) | rename, duplicate, copy, paste into it, move up or down, line up at the front, middle or back of its parent, weighed mass, delete; in the list also fold and unfold what is inside |
| Design | the view | Side, Back, 3D, Exploded, Cut-away, Fit, picture or drawing |
| Design | Properties, a setting | find a setting, fold or unfold all sections, catalogue parts, default colour; a list setting's choices, Automatic, copy the value |
| Design | an Add part tile, Summary, Rule check | add (and rename); copy the numbers, the analyses behind them; check again, copy the results, show passes, automatic checking, the rule set |
| Motors | a configuration, a motor, a deployment, a separation | make active, rename, copy, delete; change or remove the motor, its ejection delay, the same motor in every configuration, rank motors; deploy at apogee or at an altitude, edit for every configuration, size the parachute, recovery loads |
| Flights | a simulation, the plot | run, video, rename, make its configuration active, export, Monte Carlo, delete; plot presets and saved plots, save this plot, copy the plotted data as CSV |
| Targets | a row | goal, minimum or maximum = where the design is now, clear the team's target, ask the assistant about it, copy the line; filters, export, copy all, all competition rules |
| Standards | the page | go to a section, show the standards file, export for design review (each changed value has its own reset button) |
| Analysis | an analysis, the form, the result | open, run with these inputs, clear its inputs or result, fold or unfold the groups; run; copy the result, run again |
| Flight data | a past design | open, compare with the open design, show in its folder, copy its path; choose a log or folder, read the folder |

Every panel title also folds that panel, the other panels, or unfolds them all.

![Right-click on a part in the view](rocketmaxxing/right-click.png)

### Moving and lining up parts

- **In the parts list**, drag a part onto another to put it inside (the row is outlined), or between two rows to place
  it there (a line shows where). A folded row held under the pointer unfolds. Only places the part can go light up: a
  parachute goes into a tube, not into the stage. Alt+↑ and Alt+↓ move the selected part up or down; the arrow keys
  walk the list (→ unfolds, ← folds or goes to the parent, F2 renames).
- **Right-click** a part for Rename, Duplicate, Copy, Paste, Move up, Move down and Delete. Copy and paste
  (Ctrl+C, Ctrl+V; ⌘C, ⌘V on a Mac) put a copy, with everything inside it, into the selected part, where Add part
  would put a new one. Delete says what it removed; Ctrl+Z brings it back.
- **In the view**, point at a part to see its name; drag the selected part to slide it along the rocket. Its front,
  back or middle snaps to the edges of its parent and of the parts beside it, with a line where they meet and a
  readout of how far it moved ("Back lines up with the back of Upper airframe"). Hold Alt to place it freely. Body
  tubes, nose cones and transitions follow one another, so they are reordered in the list instead.
- **Properties › Position › Line up** puts the part at the front, middle or back of the part it is in, in one step.
- **Number boxes** step with ↑ and ↓ (Shift: ten times more, Alt: ten times less). The **Find a setting** box at the
  top of Properties shows any setting of the part by name, folded sections included.

![Sliding a part: it lines up with the back of its tube](rocketmaxxing/move-part.png)

![Dragging a part into another in the parts list](rocketmaxxing/drag-parts.png)

**Exploded** in the view's bar pulls the rocket apart: the sections along the axis, the fins out from the tube, and
the parts inside laid out in rows under their section. The slider sets how far; pointing at a part names it, and the
selected part has a dashed line back to where it is installed. It works in the side and 3-D views and can be asked
for from the search (Exploded view). The 3-D view is lit like a photo studio, with a shadow under the rocket and
paint shine; Fit frames the whole rocket in every view.

Parts inside are drawn as what they are. A parachute is packed in the rocket, its lines gathered to a swivel. In the
exploded view it opens: a canopy with its gores, vent and shroud lines running to the swivel. A canopy much wider than
the rocket is drawn smaller than life, so a main still shows bigger than its drogue, and pictures say so. The motor has
its closures, thrust ring and nozzle. Connectors (OpenRocket's recovery hardware) are drawn by their name: eyebolt,
forged eye nut, swivel, quick link, shackle or U-bolt.

![Exploded 3-D view](rocketmaxxing/exploded.png)

The Design page has a Rule check panel: the competition rule check runs again a moment after each edit, and its title
shows the fail, warn and pass counts even when it is folded. It can be turned off in Settings.

![Rule check on the Design page](rocketmaxxing/rule-check.png)

![Targets with live margins](rocketmaxxing/targets.png)

![Flight data: a log against the simulation, and past rockets](rocketmaxxing/flight-data.png)

Freeform fins are edited in the Properties panel: drag a point, double-click an edge to add one, select a point and
press Delete to remove it, or type the coordinates. Trapezoidal and elliptical fins can be converted to freeform. Parts
that come in catalogues (tubes, nose cones, couplers, rings, rail buttons, parachutes...) open OpenRocket's parts
database, nearest the part's diameter first.

![Freeform fin editor](rocketmaxxing/fin-editor.png)

![Parts catalogue](rocketmaxxing/catalogue.png)

Pictures, drawings and videos go to the designs folder's `exports/`, and show in the app as soon as they are made. None
of them needs an assistant.

![Picture: exploded view with parts list](rocketmaxxing/picture.png)

![Flight video](rocketmaxxing/video.png)

![Your own motor](rocketmaxxing/own-motor.png)

![Team standards](rocketmaxxing/standards.png)

Plots in Analysis: stability and Cd against Mach, the parameter sweep, late deployment, the parachute size chart,
the Monte Carlo landing map and the flight log against the simulation.

![Stability and drag vs Mach](rocketmaxxing/aero-plot.png)

**Every plot zooms and exports.** Drag a box on a plot to zoom into it, as in OpenRocket, turn the mouse wheel to zoom
about the pointer, or use the **+** and **−** buttons. **X and Y / X only / Y only** chooses which directions those
change. The wheel over one axis zooms that axis alone, and a double-click on an axis fits it to its data again.
**Ranges** shows the limits of each axis as numbers you can type over, with **Auto** to fit one again; a Y range set
by hand stays while you zoom or move along X. Shift-drag or the middle button moves the view. Double-click the plot,
or **Fit**, shows the whole curve again. Under the pointer the legend
shows every curve's value; on a plot against something other than time it shows the nearest point and when it happened. Click a
curve's name in the legend to hide or show it; on the Flights plot a right-click on the name moves that quantity to
the left or right axis. **PNG** saves the plot as a picture exactly
as it is shown (zoom included, with its legend) and **CSV** saves the plotted numbers; both go to your Downloads folder
under a name that replaces nothing.

![Flight log against the simulation](rocketmaxxing/flight-log.png)

Search (top bar, or ⌘K on a Mac and Ctrl+K elsewhere) finds anything by its name or by what it is for: an analysis
(FEA, Ansys or stress finds Fin stress; chute size finds the parachute sizing; black powder finds the ejection
charge), a page, an action such as Save or Choose a motor, a part to add (with where it would go), a part of the open
design (it is selected), or a setting (dark theme, imperial units, a colour scheme, the AI assistant). A word one
letter off still matches. The Analyses list has its own filter box for the analyses alone.

![Search](rocketmaxxing/search.png)

Each analysis has an ⓘ beside its one-line summary. It says what to have ready before running it (a motor, the
parachutes' deployment, material constants, CalculiX for the fin FEA), what the result holds, how it is worked out,
what it is not (the fin FEA is one clamped plate under a uniform pressure, not a model of the build), and an example
with numbers. Each input has its own ⓘ: what it means, an example in your unit system, what is used when it is left
empty, and the unit a bare number is read in (a wind direction of 270 is 270 degrees, the direction the wind blows
from). The boxes show an example (e.g. 270 deg, e.g. 20 km/h). Inputs marked * are needed; where any one of a few
will do (the bay's tube, diameter or volume for the ejection charge), each is marked and the line under the form says
so. Shear pins are picked from the team standards' list. An analysis that reads the flight says so when the
configuration has no motor, with a link to the Motors page, instead of running on an empty flight.

![What the fin FEA needs and gives](rocketmaxxing/analysis-guide.png)

Analysis results are kept while the app is open and dimmed when the design has changed since they ran. Results
that are text from the engine follow the metric or imperial setting, but not the per-quantity units.

The view has three modes. Side is OpenRocket's figure, with the airframe see-through and CG and CP marked. Back looks
along the rocket from behind. 3D can be turned, and Cut-away opens the airframe. Click a part to select it.

The selected part is tinted and the rest dims; in Side and Back a box marks it, and in 3D a part inside the airframe
shows through it even without Cut-away. Selecting a stage or pod set marks everything in it. Pointing at a part in
the list, or at a tile under Add part, marks that part (for a tile: the part the new one goes into) with a fainter
box. A new part is selected, pulses in the view and flashes in the list. The wheel or a trackpad pinch zooms toward
the pointer, eased and within limits, so a fast flick does not throw the view about.

Settings (the gear, top right) has the units, metric or imperial and per quantity, and the appearance: light, dark
or the system's, and a colour scheme for the navigation rail, the top bar, the accent and the selection (Launch,
Nebula, Afterburner, Sunburst, Aurora, Deep sea, Rose, Midnight, Graphite), after the way Slack offers themes. Two
schemes are for colour vision: Red–green safe (protanopia, deuteranopia) and Blue–yellow safe (tritanopia) also
change the pass, warning and failure colours to ones that stay apart.

![Colour schemes in Settings](rocketmaxxing/schemes.png)

Also in Settings, to suit the screen and the team:

| Setting | Where | What it does |
|---|---|---|
| Text size | Appearance | Small to Largest (90% to 140%): every font, with buttons and boxes growing to fit; plots' axes follow. |
| Contrast | Appearance | System (follows the computer's "increase contrast"), Normal or High. High makes grey text, borders, the plot grid and the pass, warning and failure colours darker (lighter in dark mode) and the keyboard focus outline thicker, for a projector or bright sun. The two colour-vision schemes keep their own pass, warning and failure colours. With Windows high-contrast mode on, what is chosen or selected gets an outline. |
| Typeface | Appearance | System, or Atkinson Hyperlegible (made for low vision: 1, l and I, and 0 and O, look different). It comes with the app, so it works offline. |
| Numbers line up | Appearance | Every digit the same width, so values in a column line up and changing numbers don't jump about. |
| Plot lines, Plot grid lines | Appearance | Thin, Normal or Thick lines in every plot (and the thrust curve), and the grid on or off. Saved plot images use them too. |
| Density | Appearance | Compact, Normal or Comfortable: how tightly tables, the parts tree and forms are packed. |
| Animations | Appearance | System (the computer's own setting), Reduced or Full. Reduced stops moving loaders and sliding panels, and the 3-D view zooms and explodes at once. |
| Reset the layout, Show the tours again | Appearance | Panels open or folded as they start, the plot setup and 3-D view mode forgotten (saved plots stay); each page's tour offered again. |
| Significant figures | Units | 3, 4 or 5 in the numbers the app writes. |
| Decimal mark | Units | 1,234.5 or 1 234,5, for the numbers the app writes and the boxes you type into (a decimal comma is always read in a box). Sentences the engine writes, such as rule check notes, keep the point. |
| Accent colour | Appearance | A colour of your own (the team's) for buttons and highlights over the scheme's; text on it turns black or white to stay readable. |
| Settings file | Files | Export saves units, number format, appearance (contrast, typeface and plot lines included), checks and backups as `RocketMaxxing settings.json` in Downloads; Import applies one, to set up another computer or give a team the same set-up. |
| Back up unsaved work | Files | Every 2, 5 (the default), 10 or 15 minutes, or off: a copy of each open design with unsaved changes goes to the designs folder's `backups/`, ten kept per design. Your own files and the undo history are not touched. The Start page lists recent backups; one opens as a new, unsaved design, so Save asks where to keep it. |

### Problems

Every error and warning says whose problem it is:

| Kind | Means | Where it shows |
|---|---|---|
| Input | Something in what was asked can't be used: a value, a unit, a name. | The pop-up, the field it was typed in (marked red, with the reason under it on the Design page and in the Analysis form), the result. |
| Physics | The rocket or its flight: it doesn't lift off, tumbles, never reaches apogee; OpenRocket's own warnings (large angle of attack, a gap in the airframe, fins too thick for its model). | Under the Design summary after every edit, the result, the Flights table (a warning sign on the run), the rule check. |
| Output | A result to treat with care: a value that could not be computed, or one from beyond where the model is valid (past Mach 3; OpenRocket's body calculations past Mach 1). | Under the Design summary, the result, the rule check ("Within the models' range"). |
| System | Something on this computer or in RocketMaxxing failed, not the design: no internet, a file that can't be written, a program not installed, or a bug. | The pop-up and the result. |

**An error says what could be behind it.** The pop-up gives the message and what to try; the Problems list adds what
could be causing it, likeliest first. A file that will not open lists the usual reasons (not a design file, a download
or cloud sync that did not finish, written by a newer OpenRocket); a save that fails lists a read-only folder, a file
open in another program and a full disk; a lost connection to the engine says the app was closed or crashed and what
is and is not saved. On the Design page a value the engine refuses stays out of the design: the field goes back to
what it was, and when OpenRocket limits a value (1 to 8 fins) a note says what it was set to. If an assistant or
another window deletes a part or closes the design, the page catches up instead of showing what is no longer there.

On the Analysis page the Run button stays off until the analysis has what it needs, and says what that is (a file
when the mode is import, a parachute or a mass to size a canopy). A value of the wrong kind (words where a number goes,
a mass where a speed goes, a percentage where a fraction goes) is refused before the analysis runs, marked at its
input, and explained under the result with what could be causing it. Messages name inputs as the form does.

The rule check (the panel on the Design page and the analysis of the same name) names each row so it can be told from
the others: a part carries its stage on a staged rocket ("Fins in Booster"), and rows that still share a name are
numbered. Under the rows, **To check by hand** lists what the rules ask that no simulation can show. When there is
nothing to check yet (no motor chosen), the panel says why and offers the way there.

The warning sign at the top right opens the Problems list: what to watch in the current design's flight, then
every error since the app started, newest first, with where it happened. It is red when there are errors you haven't
looked at, amber when the flight has something to watch. A bug in RocketMaxxing (in the engine or in the window)
comes with an error ID and a report: Copy report, Save report, or Report on GitHub, which opens the report dialog
below with that error in it. The report has the versions, what was asked and where it failed; the design goes only if
you tick it. The engine's log has the same error ID next to the full trace.

![Problems](rocketmaxxing/problems.png)

**Reporting a problem or an idea.** The speech-bubble button at the top right (also Help > Report a problem or an
idea, or search "report") sends a report to the people who make RocketMaxxing, as a GitHub issue. Choose what it is
(something broke, a result looks wrong, an idea or request), give it a title and answer the form's questions, then
choose what goes with it: a screenshot of the window (taken as the dialog opens; remove it, or add photos, plots or
other pictures), the version and computer, recent errors from the Problems list, and a zipped copy of the design as it
is now. **What GitHub gets** shows the text before it goes. **Continue on GitHub** opens GitHub's form filled in, in
your browser (a free GitHub account is needed to send it). A link cannot carry files, so the pictures and the design are
saved to your Downloads folder to drag in, and the first picture is on the clipboard to paste. Reports are public:
leave out anything private.

![Analysis: rule check](rocketmaxxing/analysis.png)

![Recovery bay fit, with its list of items](rocketmaxxing/bay-fit.png)

![Checking what the meeting notes say against the design](rocketmaxxing/claims.png)

![Motors](rocketmaxxing/motors.png)

![Flights](rocketmaxxing/flights.png)

Edits can be undone (up to 50). Nothing is written to the file until you save.

While the engine works (starting up, a long analysis, a video), a small rocket flies past whatever happens to be up
there (geese, an airliner, a kite, the Moon, a satellite, a UFO...) and says what it is up to.

![Loading](rocketmaxxing/loader.gif)

## The assistant (optional)

The robot button at the top right (Assistant, or Claude or Codex once connected) opens the assistant beside the
design. Until it is connected the panel shows the setup: choose one of the three ways below, and it says whether Claude
Code and Codex are installed and signed in on this computer and what is still needed; Start opens the conversation.
The sliders button in the panel's header comes back to the setup, and Settings > AI assistant has the same choices
(and turns it off). It works through the same tools as the app (and as the MCP server), so what it changes shows at
once and undoes like any other edit; each tool it used can be opened to see what it sent and got back. It is off until
you choose a way to connect:

| Connect with | What you need | Billing |
|---|---|---|
| **Claude subscription** | [Claude Code](https://claude.com/claude-code) installed and signed in (run `claude` once in a terminal and log in with your Claude Pro or Max account) | your plan's usage limits |
| **ChatGPT subscription** | [Codex](https://github.com/openai/codex) installed (`npm i -g @openai/codex`) and signed in (`codex login`) | your plan's usage limits |
| **Anthropic API key** | a key from the Anthropic Console, pasted in Settings (or `ANTHROPIC_API_KEY`) | per use, on your API account |

For Claude Code and Codex, RocketMaxxing runs the tool you already have on each message, headless, and lends it the
app's tools through a private MCP endpoint on `127.0.0.1` with a new random token. Claude Code runs without its own
tools (no shell, files or web) and Codex in its read-only sandbox, so they work only through RocketMaxxing's tools. The
sign-in stays with Claude Code or Codex; RocketMaxxing never sees it. Settings shows whether each is installed and
signed in (from `claude auth status` and `codex login status`) and lets you pick the model: Claude Code's aliases
(opus, sonnet, haiku) or its default, Codex's default or a model you name. A second message continues the same Claude
Code session or Codex thread. The app looks for the tools on PATH and where their installers put them; set
`ROCKETMAXXING_CLAUDE` or `ROCKETMAXXING_CODEX` to point at a particular one.

With an API key, the model can be Claude Opus 5.5 (the default), or Claude Sonnet 5.5 or Haiku 5.5 for lower cost, and
the key is kept in `~/.rocketmaxxing/assistant.json` (readable only by you on macOS and Linux), never in the designs
folder.

**The conversation**, laid out like Claude Code: what you asked after a `>`, the assistant's words after a dot, each tool
it used on one line with the start of its result under it (click it for the whole call, with any picture it made),
and after each answer a line of what it used. With an API key the answer appears as it is written, under a line of what
it is doing ("Running Rule check… 12 s · esc to stop").

**The box** takes:

- **Slash commands.** Type `/` for the menu (the arrow keys and Enter, or Tab to complete):

  | Command | What it does |
  |---|---|
  | `/help` | The commands and keys |
  | `/clear` (`/new`) | A new conversation |
  | `/model [name]` | Show or change the model: `opus`, `sonnet` or `haiku` (with Claude Code also `default`; with Codex any model name) |
  | `/usage` (`/cost`) | What this conversation has used |
  | `/stop` | Stop the answer |
  | `/image` | Attach a picture |
  | `/export` | Save the conversation as Markdown in Downloads |
  | `/setup` | How it connects |
  | `/review` | A design review: what fails, and what to fix first |
  | `/rules` | Run the rule check and fix what fails |

- **Pictures:** paste one (a screenshot, a sketch, a photo of the build), drop it on the panel, or use the paperclip;
  up to ten per message, PNG, JPEG, GIF or WebP. One over 5 MB is made smaller before it goes. They go with the message
  whichever way the assistant is connected.
- **Keys:** Enter sends, Shift+Enter starts a new line, Esc stops the answer, and the up arrow brings back what you sent.

**Usage.** The line under the box shows the model and what the conversation has used; `/usage` shows it in full:
tokens in (new, and read from or written to the prompt cache), tokens out, and how full the context is. With an API key
it is priced at Anthropic's published prices for the model that answered (Opus 5.5 $4 in and $20 out per million
tokens, Sonnet 5.5 $2 and $10, Haiku 5.5 $0.10 and $0.50); it is an estimate, and the Anthropic Console has the bill.
Through Claude Code the cost it reports is at API prices and your plan covers it; Codex reports tokens only. A plan's
own limits are in the tool itself: `/usage` in `claude`, `/status` in `codex`.

Each message goes with a few lines on what you are looking at: the open design, the page, and on the Targets page the
targets with their margins and what the rule check fails. The assistant can answer a question about those numbers
without simulating again, and it sets targets with the same tool the page uses, so they land in the same file.

Whichever way, your messages, the open design's data and the tools' results go to Anthropic (Claude Code, API key) or
OpenAI (Codex).

![Connecting the assistant](rocketmaxxing/connect.png)

![Setting it up from the robot button](rocketmaxxing/assistant-setup.png)

![The assistant](rocketmaxxing/assistant.png)

| Keys (⌘ instead of Ctrl on a Mac) | |
|---|---|
| Ctrl+K | Search for anything: an analysis, a page, a part, a setting |
| Ctrl+Z, Ctrl+Y or Ctrl+Shift+Z | Undo, redo |
| Ctrl+S, Ctrl+Shift+S | Save, save as (the arrow beside Save also saves a RocketMaxxing project, .rmx, or a copy for RockSim, .rkt, or RASAero II, .CDX1) |
| Ctrl+O | Open |
| Delete | Delete the selected part |
| Ctrl+C, Ctrl+V, Ctrl+D | Copy a part, paste it into the selected part, duplicate |
| Alt+↑, Alt+↓ | Move the selected part up or down |
| ↑ ↓ ← → in the parts list | Walk the list; → unfolds, ← folds or goes to the parent; F2 renames; Enter goes to its settings |
| ↑ ↓ in a number box | Step the value (Shift: ten times more, Alt: ten times less) |
| Alt while dragging a part | Place it without lining it up |
| Right-click | The commands for what is under the pointer |

Sizes can be typed with a unit, e.g. `3 in` in a millimetre field.

## Good to know

- Every number is an engineering estimate from OpenRocket and standard calculations, and each result says where it
  comes from. It does **not** replace ground tests, flight tests, your mentors or the range safety officer. How each
  number is worked out, and its limits: [REFERENCE.md](REFERENCE.md).
- Nothing is written to your design file until you save, and edits can be undone.
- Long runs show a progress bar counted by the engine itself (flights flown, frames drawn, simulations run), with the
  time left worked out from how fast it has been going: Monte Carlo, the optimizers, motor ranking, sweeps, shape and
  material trades, the launch planner, Run all, video, and the Analysis page's runs-together (each part's share of the
  bar is how long it took last time). A step with no count to give (a download, the FEA solver) says what it is doing
  and the time so far.
- The team's numbers (Standards page) are kept in `openrocket-mcp.json` in the designs folder. Commit it next to your
  designs and everyone on the team gets the same answers; [`openrocket-mcp.example.json`](../openrocket-mcp.example.json)
  shows what it can hold.
- Simulations run about three times faster than OpenRocket's own engine (more on rockets with many internal parts),
  with the same numbers to the last digit: the engine skips work OpenRocket repeats at every step (the airframe's mass,
  the motor's after burnout, the geometry check). Studies that fly many simulations (optimizers, Monte Carlo, shape
  trades) finish 4 to 8 times sooner.
- Inputs are checked: a value no rocket can have (a negative mass, a zero Cd, a 10^30 m/s wind) is refused with the
  range that is allowed, and a flight that cannot happen (no lift-off, tumbling under thrust, beyond Mach 3) is flagged
  before its numbers.

## Running from source

Java 17 or newer. Building the interface the first time also needs Node.js 20 or newer.

```bash
git clone https://github.com/TheCheng2005/RocketMaxxing.git
cd RocketMaxxing
./gradlew rocketmaxxing
build/install/openrocket-mcp/bin/rocketmaxxing        # Windows: build\install\openrocket-mcp\bin\rocketmaxxing.bat
```

The app opens in its own window: the interface runs in Chromium, which `./gradlew rocketmaxxing` downloads once
(about 150 MB, from Maven Central) and unpacks into the build, and which the installers include, so nothing is
downloaded when the app runs. A design double-clicked or handed over while it runs opens in that window, which comes to the front. On the Mac the window has
RocketMaxxing's own menus (File, Edit, Window), closing it keeps the app in the Dock, and Quit asks first when a design
has unsaved changes; on Windows and Linux closing the window quits the app, with the same question. If the window
cannot open (no Chromium in the build, for example), the app says why and stops; with `--no-browser` it still runs,
and the address it prints opens the interface in a browser. The file dialogs start in `~/RocketMaxxing`.

| Option | |
|---|---|
| `--workspace DIR` | Designs folder (default `~/RocketMaxxing`) |
| `--port N` | Local port (default: any free one) |
| `--no-browser` | Print the address instead of opening the window (to open it in a browser) |
| `--dev URL` | Also accept calls from a development server |
| `FILE.ork ...` | Designs to open (a running RocketMaxxing for the same folder opens them) |

`./gradlew rocketmaxxingInstaller` makes an installer for this computer in `build/installers/`: a `.msi` on Windows
(needs WiX 3), a `.dmg` on macOS and a `.deb` on Linux (needs `fakeroot`); `-PinstallerType=app-image` makes a folder
that runs without installing. The *RocketMaxxing installers* workflow builds all four (two for the Mac) on every push
to `main` and to the working branches, after starting each packaged app, using it and opening a design in its window;
the installers are the run's artifacts. Pushing a version tag publishes them on the Releases page (see
[CONTRIBUTING.md](../CONTRIBUTING.md)).

## How it works

```
 window ──POST /rpc (token)──► local server, 127.0.0.1 only ──► the engine's tools ──► OpenRocket 24.12
```

- The launcher starts the engine on `127.0.0.1` with a new random token and opens the window with that token, so other
  programs and web pages on the computer can't use it.
- The window calls the engine's ordinary tools (`open_design`, `add_component`, `set_motor`, `undo`, `save_design`, ...)
  and a few app-only ones (`app_*`) that return plain SI numbers. The MCP server doesn't register the `app_*` tools.
- Edits go through the same property code as the chat tool `edit_components`.
- Speed: the engine starts in about a second (OpenRocket's plugins are registered from a list instead of a scan of
  every jar), loads the motor and parts databases side by side, then flies a built-in example in the background so
  the first real flight is warm. After an edit the design is flown once for the quick flight, the rule check and the
  targets (the maximum-wind case is reused until the flight changes), and only the parts whose shape changed are
  sent to the window, which keeps the 3-D geometry of the others. Each page's code loads when it is first shown.

Code:
- `src/main/java/io/github/openrocketmcp/app/`: launcher, local server, app tools, part editors, the assistant
  (class by class in [dev/UPGRADING.md](dev/UPGRADING.md#where-the-apps-engine-side-code-is)).
- `app/`: the interface (Svelte 5, TypeScript, three.js, uPlot, Leaflet for the launch planner's map).

## Development

```bash
./gradlew installDist
build/install/openrocket-mcp/bin/rocketmaxxing --port 47801 --dev http://localhost:5173 --no-browser
cd app && npm install && npm run dev
```

Open the address the engine prints (`http://localhost:5173/#token=...`). `npm run check` type-checks the interface.
To look inside the app's own window, start it with
`ROCKETMAXXING_OPTS=-Drocketmaxxing.chromium.args=--remote-debugging-port=9222` and open `chrome://inspect` in Chrome.
Leave this off otherwise: any program on the computer can control the window through that port.
`npm run build` first checks that no two files' names differ only in capitals (`scripts/check-names.mjs`): macOS and
Windows treat those as the same file, and the Mac and Windows builds broke on that once.
`AppToolsTest` covers the app tools and the local server, `AssistantTest` the assistant against a stand-in for the API,
`AgentCliTest` reading Claude Code's and Codex's output, `scripts/test_app_agents.py` the assistant through the real
Claude Code and Codex with stand-in models, and `scripts/test_rocketmaxxing.py` starts the installed app
and uses it.

## Not in RocketMaxxing yet

Everything OpenRocket's desktop app does for designing, simulating, building and showing a rocket is here now:
decals, the photo studio, simulation extensions and scripts, templates, scaling, fin outline import and your own
materials were the last pieces. Every engine analysis is now on the Analysis page. Two need something outside the app: the fin FEA runs CalculiX
when it is installed (otherwise it writes the model to run elsewhere), and the launch-day forecast needs internet
access to Open-Meteo (offline, paste Open-Meteo's JSON into the form). A product link works offline the same way:
paste the page's text.

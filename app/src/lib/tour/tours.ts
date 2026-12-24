// The tours: each step points at one part of a page and says what it is for and how to use it.

import { app } from "../state.svelte";
import { analysis } from "../analysis/store.svelte";
import { keys } from "../keys";
import { ui } from "../search/ui.svelte";
import { start, type Step } from "./session.svelte";

export function designSteps(): Step[] {
  return [
    {
      title: "The Design page",
      text: "Build the rocket here. Every change re-flies it and re-checks the rules. This takes a minute: use Next or the arrow keys.",
    },
    {
      title: "Parts",
      target: '[data-panel="design.parts"]',
      text: "Every part, nose to tail. Click to select, drag to move, right-click for more. Right-click works everywhere in the app.",
    },
    {
      title: "The view",
      target: '[data-panel="design.view"]',
      text: "CG (blue) must be ahead of CP (red). Click a part to select it, then drag it along the rocket. Scroll to zoom.",
    },
    {
      title: "Side, Back, 3D",
      target: '[data-tour="view-modes"]',
      text: "Drag to turn the 3D view. Exploded pulls the rocket apart, and Fit brings it all back into view.",
    },
    {
      title: "Pictures and templates",
      target: '[data-tour="picture"]',
      text: "Picture makes images and drawings for reviews. Templates, beside it, prints full-size fins and rings.",
    },
    {
      title: "Properties",
      target: '[data-panel="design.props"]',
      text: "The selected part's sizes, material and finish. Any unit works (3 in, 75 mm). Weighed the part? Enter it under Overrides.",
    },
    {
      title: "Summary",
      target: '[data-panel="design.summary"]',
      text: "Stability, mass and a quick flight, updated after every edit.",
    },
    {
      title: "Rule check",
      target: '[data-panel="design.rules"]',
      open: ["design.rules", false],
      text: "The competition's rules on this flight. Fix each FAIL; a WARN needs a look.",
    },
    {
      title: "Add part",
      target: '[data-panel="design.add"]',
      text: "Select a part, then click a tile to add inside or after it. Grey tiles cannot go there.",
    },
    {
      title: "The top bar",
      target: "header",
      text: `Save (${keys("S")}), undo (${keys("Z")}), search (${keys("K")}), the configuration that flies, the assistant, problems, the Guide and Settings.`,
    },
    {
      title: "That's the Design page",
      text: "Next, the other pages: flights, the launch map, targets and the rest. Help, at the foot of the left rail, has both tours.",
      actions: [{ label: "See the other pages", run: () => pagesTour() }],
    },
  ];
}

/** The other pages, in the order a team uses them. */
export function pagesSteps(): Step[] {
  return [
    {
      title: "Motors",
      page: "motors",
      target: '[data-panel="motors.motors"]',
      text: "Pick the motor for each configuration. When each parachute opens is just below.",
    },
    {
      title: "Flights: simulations",
      page: "flights",
      target: '[data-panel="flights.list"]',
      text: "Run flights here. Tick Plot to compare them, and open a row for its details.",
    },
    {
      title: "Flights: conditions and rules",
      page: "flights",
      target: '[data-panel="flights.conditions"]',
      open: ["flights.conditions", true],
      text: "Wind, site and rail of the selected flight. The Rule check tab checks it.",
    },
    {
      title: "Flights: plot",
      page: "flights",
      target: '[data-panel="flights.plot"]',
      open: ["flights.plot", true],
      text: "Drag to zoom. The arrows expand it over the page (Esc to go back). Quantities, unit, axis changes what is drawn.",
    },
    {
      title: "Launch",
      page: "launch",
      target: '[data-tour="launch-map"]',
      text: "The flight on the map, in its own wind: press Play to follow it. Plan the launch shows where it lands in the forecast.",
    },
    {
      title: "Targets",
      page: "targets",
      target: '[data-tour="targets"]',
      text: "Your goals and the competition's limits, with the margin to each. Click a row to set it or see how to fix it.",
    },
    {
      title: "Standards",
      page: "standards",
      target: '[data-tour="standards"]',
      text: "Your team's numbers: rules, launch site, materials. Every check uses them, so set these first.",
    },
    {
      title: "Analysis",
      page: "analysis",
      target: '[data-tour="analysis"]',
      text: "Recovery, structures, launch day and more. Start here lists them by the question they answer.",
    },
    {
      title: "Flight data",
      page: "flightdata",
      target: '[data-tour="flightdata"]',
      text: "After a launch, drop the altimeter log here to compare it with the simulation.",
    },
    {
      title: "History",
      page: "history",
      target: '[data-tour="history"]',
      text: "Every change, grouped by save. Go back to any version.",
    },
    {
      title: "That's the app",
      page: "design",
      text: `Search (${keys("K")}) finds anything. Help, at the foot of the left rail, has the Guide and both tours.`,
    },
  ];
}

/** The tour of the other pages; it ends back on Design. */
export function pagesTour() {
  ui.guide = null;
  ui.search = false;
  if (!app.design) return;
  analysis.selected = "start";
  start("pages", pagesSteps());
}

/** The Design page's tour, from anywhere: it opens the page first. */
export async function designTour() {
  ui.guide = null;
  ui.search = false;
  if (!app.design) return;
  if (app.page !== "design") {
    app.page = "design";
    // The page's code loads when first shown: wait for its panels.
    for (let i = 0; i < 50 && !document.querySelector('[data-panel="design.view"]'); i++) await new Promise((r) => setTimeout(r, 60));
  }
  start("design", designSteps());
}

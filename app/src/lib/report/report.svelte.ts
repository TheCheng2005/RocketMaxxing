// A report to the team that makes RocketMaxxing: a bug, a result that looks wrong, or an idea, sent as a GitHub issue.
// GitHub's issue forms can be filled in from a link (each field by its id in .github/ISSUE_TEMPLATE), so the dialog
// opens the form ready to submit. A link cannot carry files: pictures and the design are saved to Downloads, and the
// first picture goes on the clipboard to paste in.
import { call } from "../api";
import { app } from "../state.svelte";
import { issues, reportText, type Logged } from "../issues/issues.svelte";

export const REPO = "https://github.com/TheCheng2005/RocketMaxxing";

export type Kind = "bug" | "wrong" | "idea";

/** The kinds, each one of the repository's issue forms, and its fields as the dialog asks for them. */
export const KINDS: Record<Kind, { label: string; about: string; template: string; fields: { id: string; label: string; hint: string; main?: boolean }[] }> = {
  bug: {
    label: "Something broke",
    about: "An error, a crash, something that never finishes or does not work as it should.",
    template: "bug.yml",
    fields: [{ id: "what", label: "What happened", hint: "What you did, and what you saw instead of what you expected.", main: true }],
  },
  wrong: {
    label: "A result looks wrong",
    about: "A number, check or recommendation that does not match a hand calculation, RASAero, a flight log or a test.",
    template: "wrong-result.yml",
    fields: [
      { id: "ask", label: "What you ran", hint: "The analysis or page, and what you filled in.", main: true },
      { id: "got", label: "What you got", hint: "The number or result, as RocketMaxxing showed it." },
      { id: "expected", label: "What you expected, and from where", hint: "e.g. \"1.1 g of BP from our ground test\", \"RASAero gives CD 0.52 at Mach 0.9\"." },
    ],
  },
  idea: {
    label: "Idea or request",
    about: "Something you would like RocketMaxxing to do for your rocket or your team.",
    template: "idea.yml",
    fields: [
      { id: "ask", label: "What would you like it to do?", hint: "In your own words.", main: true },
      { id: "why", label: "What do you do today instead?", hint: "Spreadsheet, hand calculation, another program…" },
    ],
  },
};

export interface Picture {
  /** A picture taken of the window (PNG, base64), or a file the user chose. */
  base64?: string;
  path?: string;
  /** For the thumbnail. */
  src: string;
  name: string;
}

export const report = $state({
  open: false,
  kind: "bug" as Kind,
  title: "",
  fields: {} as Record<string, string>,
  pictures: [] as Picture[],
  /** Why no picture of the window could be taken (outside the app's window, or the system said no). */
  noShot: "",
  withDetails: true,
  /** Errors from the Problems list to include, by their number there. */
  errors: [] as number[],
  withDesign: false,
});

/**
 * Opens the report. The picture of the window is taken first, so it shows the app as it was, not the dialog. From a
 * bug in the Problems list, the report starts as that error.
 */
export async function openReport(from?: Logged) {
  if (report.open) return;
  const shot = await call<{ png: string | null; why?: string }>("app_screenshot", {}).catch(() => ({ png: null as string | null, why: "" }));
  report.kind = from ? "bug" : report.kind;
  const short = (t: string) => (t.length > 80 ? t.slice(0, 79).replace(/\s+\S*$/, "") + "…" : t);
  report.title = from ? `Error${from.id ? " " + from.id : ""} in ${from.tool ?? from.where}: ${short(from.text)}` : "";
  report.fields = from ? { what: "" } : {};
  report.pictures = shot.png ? [{ base64: shot.png, src: "data:image/png;base64," + shot.png, name: "Screenshot of the window" }] : [];
  report.noShot = shot.png ? "" : (shot.why ?? "");
  report.withDetails = true;
  // The newest errors (a few), already ticked when the report starts from one of them.
  report.errors = from ? [from.n] : [];
  report.withDesign = false;
  report.open = true;
}

/** Errors to offer: the newest few the Problems list holds. */
export function recentErrors(): Logged[] {
  return issues.log.filter((l) => l.severity === "error").slice(0, 6);
}

export function details(): string {
  const s = app.session;
  return [
    `RocketMaxxing ${s?.version ?? "?"} (engine ${s?.engineVersion ?? "?"}, OpenRocket ${s?.openRocketVersion ?? "?"})`,
    `Computer: ${computer()}`,
    `Window: ${window.innerWidth} × ${window.innerHeight}, ${app.page} page`,
  ].join("\n");
}

function computer(): string {
  return app.session?.computer ?? navigator.platform;
}

/** The text that goes into the form's main field: the description, then what was chosen to go with it. */
export function mainText(): string {
  const k = KINDS[report.kind];
  const main = k.fields.find((f) => f.main)!.id;
  const parts = [report.fields[main]?.trim() ?? ""];
  const errs = issues.log.filter((l) => report.errors.includes(l.n));
  if (errs.length) parts.push("**Errors**\n\n" + errs.map((l) => "```\n" + reportText(l, app.session).slice(0, 2500) + "\n```").join("\n"));
  if (report.pictures.length) parts.push(`_${report.pictures.length === 1 ? "A picture goes" : `${report.pictures.length} pictures go`} with this report: pasted or dropped in below._`);
  if (report.withDesign && report.kind !== "wrong") parts.push("_The design goes with this report: the .zip dropped in below._");
  if (report.withDetails && report.kind === "idea") parts.push("```\n" + details() + "\n```");
  return parts.filter(Boolean).join("\n\n");
}

/** The link that opens the issue form filled in. GitHub takes links up to about 8,000 characters: long text is cut. */
export function issueLink(): string {
  const k = KINDS[report.kind];
  const main = k.fields.find((f) => f.main)!.id;
  const q = new URLSearchParams();
  q.set("template", k.template);
  q.set("title", report.title.trim() || (report.fields[main] ?? "").trim().split("\n")[0].slice(0, 90));
  for (const f of k.fields) {
    const v = f.main ? mainText() : (report.fields[f.id] ?? "").trim();
    if (v) q.set(f.id, v);
  }
  if (report.withDetails) {
    if (report.kind === "bug") {
      q.set("app", "RocketMaxxing (the desktop app)");
      q.set("os", computer());
      q.set("version", app.session?.version ?? "");
      q.set("logs", details());
    } else if (report.kind === "wrong") {
      q.set("version", `${app.session?.version ?? "?"} on ${computer()}`);
    }
  }
  if (report.kind === "wrong" && report.withDesign) q.set("design", `${app.design?.name ?? "The design"}: the .zip dropped in here.`);
  let url = `${REPO}/issues/new?${q}`;
  // Too long for GitHub: the errors are cut first, then the description.
  for (let cut = 2000; url.length > 7800 && cut > 100; cut = Math.floor(cut / 2)) {
    q.set(main, mainText().slice(0, cut) + "\n\n_(cut short: the rest did not fit in the link)_");
    url = `${REPO}/issues/new?${q}`;
  }
  return url;
}

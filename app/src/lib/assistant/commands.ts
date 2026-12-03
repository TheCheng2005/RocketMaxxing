// Slash commands in the assistant's box, as in Claude Code: typed after "/", picked from a menu. Most are handled by
// the app (a new conversation, the model, what it has used); a few send a prepared request about the design.
import { call } from "../api";
import { app, toast } from "../state.svelte";
import { assistant, configure, dollars, local, reset, send, stop, tokens, CLAUDE_CODE_MODELS, MODEL_NAMES, PROVIDER_NAMES, type Usage } from "./assistant.svelte";

export interface Command {
  name: string;
  aliases?: string[];
  /** What it takes after the name, for the menu ("[model]"). */
  arg?: string;
  about: string;
  /** Runs it; `ui` lets a command reach the drawer (open the setup, attach a picture). */
  run: (arg: string, ui: DrawerHooks) => void | Promise<void>;
}

export interface DrawerHooks {
  setup: () => void;
  attach: () => void;
}

/** The API's models by the short names people type. */
const SHORT: Record<string, string> = { opus: "claude-opus-5-5", sonnet: "claude-sonnet-5-5", haiku: "claude-haiku-5-5" };

/** The conversation as Markdown, for /export. */
function transcript(): string {
  const out = [`# Assistant conversation`, "", `${app.design ? `Design: ${app.design.name}. ` : ""}${new Date().toLocaleString()}`, ""];
  for (const e of assistant.events) {
    if (e.kind === "you") out.push(`**You:** ${e.text}${e.images?.length ? ` _(${e.images.length} picture${e.images.length > 1 ? "s" : ""})_` : ""}`, "");
    else if (e.kind === "claude") out.push(e.text ?? "", "");
    else if (e.kind === "tool") out.push(`> ${e.ok ? "Used" : "Failed:"} ${e.title ?? e.tool} \`${e.input ?? ""}\``, "");
    else if (e.kind === "usage" && e.usage) out.push(`_${usageLine(e.usage)}_`, "");
    else if (e.text) out.push(`_${e.text}_`, "");
  }
  return out.join("\n");
}

/** One turn's (or the conversation's) usage in a line: tokens in and out, cache reads, cost, time. */
export function usageLine(u: Usage): string {
  const parts = [`${tokens(u.input + u.cacheRead + u.cacheWrite)} in`, `${tokens(u.output)} out`];
  if (u.cacheRead) parts.push(`${tokens(u.cacheRead)} from cache`);
  if (u.cost !== null) parts.push(u.plan ? `${dollars(u.cost)} at API prices (your plan covers it)` : dollars(u.cost));
  if (u.durationMs) parts.push(`${Math.round(u.durationMs / 100) / 10} s`);
  return parts.join(" · ");
}

function usageReport(): string {
  const s = assistant.settings;
  const u = assistant.usage;
  const turns = assistant.events.filter((e) => e.kind === "usage");
  if (!u || !u.requests) return "Nothing used yet in this conversation.";
  const lines = [
    `**This conversation** (${turns.length} answer${turns.length === 1 ? "" : "s"}, ${u.requests} request${u.requests === 1 ? "" : "s"})`,
    `- Input: ${tokens(u.input)} new, ${tokens(u.cacheRead)} read from the prompt cache, ${tokens(u.cacheWrite)} written to it`,
    `- Output: ${tokens(u.output)}`,
  ];
  if (s?.provider === "api") {
    lines.push(u.cost === null ? "- Cost: not known (a model without a listed price answered)" : `- Cost: about ${dollars(u.cost)} at Anthropic's API prices`);
    lines.push(`- Context: ${tokens(u.context)} of 1M tokens in the last request`);
  } else if (s?.provider === "claude-code") {
    lines.push(u.cost === null ? "" : `- ${dollars(u.cost)} at API prices: your Claude plan covers it.`);
    lines.push("- Your plan's limits: run `claude` in a terminal and type /usage.");
  } else {
    lines.push("- Codex reports tokens, not cost: your ChatGPT plan covers it. Its limits: run `codex` in a terminal and type /status.");
  }
  if (u.models.length) lines.push(`- Model${u.models.length > 1 ? "s" : ""}: ${u.models.join(", ")}`);
  return lines.filter(Boolean).join("\n");
}

async function model(arg: string) {
  const s = assistant.settings;
  if (!s) return;
  const want = arg.trim().toLowerCase();
  if (s.provider === "api") {
    if (!want) {
      local(`Model: ${MODEL_NAMES[s.model] ?? s.model}. Change it with /model opus, /model sonnet or /model haiku.`);
      return;
    }
    const id = SHORT[want] ?? (s.models.includes(want) ? want : null);
    if (!id) return local(`No model "${arg}". Try /model opus, /model sonnet or /model haiku.`);
    await configure({ model: id });
    local(`Model: ${MODEL_NAMES[id] ?? id}.`);
  } else if (s.provider === "claude-code") {
    if (!want) {
      local(`Claude Code model: ${CLAUDE_CODE_MODELS[s.claudeCodeModel] ?? s.claudeCodeModel}. Change it with /model opus, sonnet, haiku or default.`);
      return;
    }
    const alias = want === "default" ? "" : want;
    if (!(alias in CLAUDE_CODE_MODELS)) return local(`No Claude Code model "${arg}". Try opus, sonnet, haiku or default.`);
    await configure({ claudeCodeModel: alias });
    local(`Claude Code model: ${CLAUDE_CODE_MODELS[alias]}.`);
  } else {
    if (!want) return local(`Codex model: ${s.codexModel || "Codex's own default"}. Change it with /model <name>, or /model default.`);
    await configure({ codexModel: want === "default" ? "" : arg.trim() });
    local(`Codex model: ${want === "default" ? "Codex's own default" : arg.trim()}.`);
  }
}

export const COMMANDS: Command[] = [
  { name: "help", about: "What you can type here", run: () => local(help()) },
  { name: "clear", aliases: ["new", "reset"], about: "Start a new conversation", run: () => (assistant.running ? local("Stop the answer first (Esc).") : reset()) },
  { name: "model", arg: "[name]", about: "Show or change the model", run: (a) => model(a) },
  { name: "usage", aliases: ["cost"], about: "Tokens and cost of this conversation", run: () => local(usageReport()) },
  { name: "stop", about: "Stop the answer (also Esc)", run: () => stop() },
  { name: "image", aliases: ["attach"], about: "Attach a picture (or paste or drop one)", run: (_, ui) => ui.attach() },
  {
    name: "export",
    about: "Save this conversation as Markdown in Downloads",
    run: async () => {
      const r = await call<{ path: string }>("app_export", { name: `${app.design?.name ?? "Assistant"} conversation.md`, text: transcript() }).catch((e) => {
        toast(String(e?.message ?? e));
        return null;
      });
      if (r) local(`Saved: ${r.path}`);
    },
  },
  { name: "setup", aliases: ["connect", "login"], about: `How it connects (${Object.values(PROVIDER_NAMES).join(", ")})`, run: (_, ui) => ui.setup() },
  {
    name: "review",
    about: "Design review: what fails, and what to fix first",
    run: (a) => send(`Review this design as a design review would: stability through the flight, the motor, recovery (opening loads, descent rates), structures (flutter, loads) and the rule check. List what fails or is close, and what to fix first.${a ? " " + a : ""}`),
  },
  {
    name: "rules",
    about: "Run the rule check and fix what fails",
    run: (a) => send(`Run the rule check. For each failure, say why and propose a fix; make the small fixes, and ask before large changes.${a ? " " + a : ""}`),
  },
];

/** The commands that start with what was typed after "/", names first, then aliases. */
export function matching(typed: string): Command[] {
  const t = typed.toLowerCase();
  return COMMANDS.filter((c) => c.name.startsWith(t) || c.aliases?.some((a) => a.startsWith(t)));
}

/** "/name arg": the command and its argument, or null when the name is not one. */
export function parse(text: string): { command: Command; arg: string } | null {
  const m = /^\/(\S+)\s*([\s\S]*)$/.exec(text.trim());
  if (!m) return null;
  const n = m[1].toLowerCase();
  const command = COMMANDS.find((c) => c.name === n || c.aliases?.includes(n));
  return command ? { command, arg: m[2] } : null;
}

function help(): string {
  return [
    "**Commands**",
    ...COMMANDS.map((c) => `- \`/${c.name}${c.arg ? " " + c.arg : ""}\`: ${c.about}${c.aliases ? ` (also /${c.aliases.join(", /")})` : ""}`),
    "",
    "**Keys:** Enter sends, Shift+Enter starts a new line, Esc stops the answer, the up arrow brings back what you sent. Paste or drop a picture to send it with your message.",
  ].join("\n");
}

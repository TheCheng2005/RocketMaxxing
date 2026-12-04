// The optional assistant: Claude with the team's own API key, working through the engine's tools. The engine runs the
// conversation; the page sends messages and polls for what happened (Claude's words, each tool it used).

import { call } from "../api";
import { app, autoCheck, checkRules, checkTargets, refresh, run } from "../state.svelte";
import { pageContext } from "./context";

export type Provider = "api" | "claude-code" | "codex";

export interface AssistantSettings {
  enabled: boolean;
  provider: Provider;
  model: string;
  models: string[];
  claudeCodeModel: string;
  claudeCodeModels: string[];
  codexModel: string;
  hasKey: boolean;
  keySource: "saved" | "environment" | null;
  settingsFile: string;
}

/** Tokens used (a turn's, or the conversation's), with the cost when every part of it has a price. */
export interface Usage {
  requests: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  /** The last request's whole prompt: how full the context is. */
  context: number;
  cost: number | null;
  /** Through Claude Code on a Claude plan: the cost is at API prices, and the plan covers it. */
  plan: boolean;
  models: string[];
  durationMs?: number;
}

export interface AssistantEvent {
  /** "local": a line the drawer adds itself (a slash command's answer); never sent. */
  kind: "you" | "claude" | "tool" | "error" | "note" | "usage" | "local";
  text?: string;
  tool?: string;
  title?: string;
  input?: string;
  ok?: boolean;
  changed?: boolean;
  /** The tool changed the team standards (targets, rule set, launch site). */
  standards?: boolean;
  result?: string;
  images?: string[];
  /** A "usage" event's counts: what the turn that just ended used. */
  usage?: Usage;
}

/** A picture to send: its bytes (pasted or dropped), or a file chosen on disk. */
export interface Picture {
  name: string;
  mediaType?: string;
  data?: string;
  path?: string;
  /** For the thumbnail. */
  src?: string;
}

/** Claude Code or Codex on this computer, from their own status commands. */
export interface Connection {
  id: Provider;
  label: string;
  installed: boolean;
  path?: string;
  version?: string;
  signedIn?: boolean;
  detail?: string;
}

export const PROVIDER_NAMES: Record<Provider, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  api: "Anthropic API",
};

export const CLAUDE_CODE_MODELS: Record<string, string> = {
  "": "Claude Code's default",
  opus: "Opus (most capable)",
  sonnet: "Sonnet (faster)",
  haiku: "Haiku (fastest)",
};

export const MODEL_NAMES: Record<string, string> = {
  "claude-opus-5-5": "Claude Opus 5.5 (most capable)",
  "claude-sonnet-5-5": "Claude Sonnet 5.5 (faster, lower cost)",
  "claude-haiku-5-5": "Claude Haiku 5.5 (fastest, lowest cost)",
};

export const assistant = $state({
  settings: null as AssistantSettings | null,
  connections: null as Connection[] | null,
  checking: false,
  open: false,
  events: [] as AssistantEvent[],
  running: false,
  /** The answer as it is being written, what it is doing, and for how long (while running). */
  partial: "",
  status: "",
  elapsedMs: 0,
  turn: null as Usage | null,
  /** The whole conversation's usage. */
  usage: null as Usage | null,
  /** Messages sent in this session, oldest first (the up arrow in the box brings them back). */
  sent: [] as string[],
});

let next = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export async function loadSettings() {
  assistant.settings = await call<AssistantSettings>("app_assistant").catch(() => null);
}

/** Asks Claude Code and Codex whether they are installed and signed in (takes a few seconds). */
export async function checkConnections() {
  assistant.checking = true;
  try {
    assistant.connections = (await call<{ connections: Connection[] }>("app_assistant_connections")).connections;
  } catch {
    assistant.connections = [];
  } finally {
    assistant.checking = false;
  }
}

/** What is still missing before the assistant can answer, or null when it is ready. */
export function missing(): string | null {
  const s = assistant.settings;
  if (!s) return "Loading…";
  if (!s.enabled) return "Choose how to connect.";
  if (s.provider === "api") return s.hasKey ? null : "Add your Anthropic API key.";
  const c = assistant.connections?.find((x) => x.id === s.provider);
  if (c && (!c.installed || c.signedIn === false)) return c.detail ?? `${c.label} is not ready.`;
  return null;
}

/** Who the assistant is in the drawer and the top bar. */
export function who(): string {
  const s = assistant.settings;
  return s?.provider === "codex" ? "Codex" : "Claude";
}

export async function configure(change: {
  enabled?: boolean;
  provider?: Provider;
  model?: string;
  claudeCodeModel?: string;
  codexModel?: string;
  key?: string;
  forgetKey?: boolean;
}) {
  await run(async () => {
    assistant.settings = await call<AssistantSettings>("app_assistant_settings", change);
    if (!assistant.settings?.enabled) assistant.open = false;
    if (change.provider) await pollOnce();
  });
}

/** Sends a message with what the page shows; opens the drawer first when asked from a page (a target's menu, say). */
export async function send(text: string, open = false, pictures: Picture[] = []) {
  if (open) assistant.open = true;
  const ok = await run(async () => {
    const page = pageContext();
    const images = pictures.map((p) => (p.data ? { mediaType: p.mediaType, data: p.data } : { path: p.path }));
    await call("app_assistant_send", {
      text,
      ...(app.design ? { designId: app.design.designId } : {}),
      ...(page ? { page } : {}),
      ...(images.length ? { images } : {}),
    });
    return true;
  });
  if (ok && text.trim() && assistant.sent[assistant.sent.length - 1] !== text) assistant.sent.push(text);
  if (ok) {
    assistant.running = true;
    poll();
  }
}

export async function stop() {
  await call("app_assistant_stop").catch(() => {});
}

export async function reset() {
  await run(async () => {
    await call("app_assistant_reset");
    assistant.events = [];
    assistant.usage = null;
    next = 0;
  });
}

/** Picks up a note the engine added (switching connection starts a new conversation). */
async function pollOnce() {
  const r = await call<{ events: AssistantEvent[]; next: number }>("app_assistant_poll", { from: next }).catch(() => null);
  if (r) {
    next = r.next;
    assistant.events.push(...r.events);
  }
}

/** Reads what happened since the last look; the design is refreshed when a tool changed it, and at the end. */
async function poll() {
  clearTimeout(timer);
  try {
    const r = await call<{ events: AssistantEvent[]; running: boolean; next: number; partial?: string; status?: string;
      elapsedMs?: number; turn?: Usage; usage?: Usage }>("app_assistant_poll", { from: next });
    next = r.next;
    assistant.events.push(...r.events);
    assistant.partial = r.partial ?? "";
    assistant.status = r.status ?? "";
    assistant.elapsedMs = r.elapsedMs ?? 0;
    assistant.turn = r.turn ?? null;
    if (r.usage) assistant.usage = r.usage;
    const changed = r.events.some((e) => e.changed);
    const standards = r.events.some((e) => e.standards);
    assistant.running = r.running;
    if (changed || !r.running) await refresh().catch(() => {});
    else if (standards && app.design && autoCheck()) {
      // Targets or rules changed, the design did not: check again without reloading the design.
      checkRules();
      checkTargets();
    }
  } catch {
    assistant.running = false;
  }
  // Often while an answer is being written, so it reads as it comes.
  if (assistant.running) timer = setTimeout(poll, assistant.partial ? 250 : 500);
}

/** A line the drawer adds to the conversation itself (a slash command's answer); never sent to the assistant. */
export function local(text: string) {
  assistant.events.push({ kind: "local", text });
}

/** A token count as Claude Code shows it: 950, 12.3k, 1.2M. */
export function tokens(n: number): string {
  return n < 1000 ? String(n) : n < 1e6 ? `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k` : `${(n / 1e6).toFixed(1)}M`;
}

export function dollars(c: number | null | undefined): string {
  if (c === null || c === undefined) return "";
  return c < 0.01 ? `$${c.toFixed(4)}` : `$${c.toFixed(c < 1 ? 3 : 2)}`;
}

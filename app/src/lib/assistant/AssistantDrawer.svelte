<script lang="ts">
  import { tick, onDestroy } from "svelte";
  import { X, SquarePen, Square, Settings2, Bot, Paperclip, ArrowUp } from "@lucide/svelte";
  import { assistant, send, stop, reset, who, missing, local, tokens, dollars, MODEL_NAMES, CLAUDE_CODE_MODELS, PROVIDER_NAMES, type Picture } from "./assistant.svelte";
  import { matching, parse, usageLine, COMMANDS } from "./commands";
  import AssistantSetup from "./AssistantSetup.svelte";
  import { markdown } from "./text";
  import { call } from "../api";
  import { toast } from "../state.svelte";

  // The assistant beside the design, laid out like Claude Code: what you asked after a ">", its words after a dot, each
  // tool it used as one line with its result under it (open it for the whole call), and a line of what each answer used.
  // The box takes "/" commands, pictures (paste, drop or attach), the up arrow for what you sent, Esc to stop.
  let text = $state("");
  let pictures = $state<Picture[]>([]);
  // Setup shows while something is missing and stays until Start (so the team sees it worked), and again from the
  // header's connection button or /setup.
  let setup = $state(false);
  let need = $derived(missing());
  $effect(() => {
    if (need && assistant.settings) setup = true;
  });
  let showSetup = $derived(setup || !!need);
  let list: HTMLDivElement | undefined = $state();
  let box: HTMLTextAreaElement | undefined = $state();
  let drag = $state(false);

  const SUGGESTIONS = [
    "Does the design pass the rules? Fix what fails.",
    "Size the main parachute for 20 ft/s.",
    "Which motor gets us closest to 10,000 ft?",
    "Will the fins flutter?",
  ];

  /** How it is connected, under the name: the plan or the key, and the model. */
  let via = $derived.by(() => {
    const s = assistant.settings;
    if (!s || !s.enabled) return "Not set up yet";
    if (s.provider === "claude-code") return `Claude Code, your Claude plan · ${CLAUDE_CODE_MODELS[s.claudeCodeModel] ?? s.claudeCodeModel}`;
    if (s.provider === "codex") return `Codex, your ChatGPT plan${s.codexModel ? " · " + s.codexModel : ""}`;
    return `${PROVIDER_NAMES.api} · ${MODEL_NAMES[s.model] ?? s.model}`;
  });
  /** The model in a word, for the line under the box. */
  let modelShort = $derived.by(() => {
    const s = assistant.settings;
    if (!s) return "";
    if (s.provider === "claude-code") return s.claudeCodeModel || "Claude Code";
    if (s.provider === "codex") return s.codexModel || "Codex";
    return (MODEL_NAMES[s.model] ?? s.model).split(" (")[0].replace("Claude ", "");
  });

  /** Under the box, as Claude Code's status line: the model, and what the conversation has used. */
  let footerUsage = $derived.by(() => {
    const u = assistant.usage;
    if (!u?.requests) return modelShort;
    const n = tokens(u.input + u.cacheRead + u.cacheWrite + u.output);
    return [modelShort, `${n} tokens`, u.cost !== null && !u.plan ? dollars(u.cost) : ""].filter(Boolean).join(" · ");
  });

  // The menu of commands while the first word is being typed after "/"; Esc closes it until the text changes.
  let menuShut = $state("");
  let slash = $derived(/^\/\S*$/.test(text) && menuShut !== text ? matching(text.slice(1)) : []);
  let pick = $state(0);
  $effect(() => {
    slash.length;
    pick = 0;
  });

  // Where the up arrow is in what was sent (-1: the box as typed).
  let back = -1;
  let draft = "";

  // The clock on the status line runs between polls.
  let now = $state(0);
  let since = 0;
  const clock = setInterval(() => (now = performance.now()), 250);
  onDestroy(() => clearInterval(clock));
  $effect(() => {
    assistant.elapsedMs;
    since = performance.now();
  });
  let secs = $derived(assistant.running ? Math.floor((assistant.elapsedMs + Math.max(0, now - since)) / 1000) : 0);

  $effect(() => {
    assistant.events.length;
    assistant.partial.length;
    tick().then(() => list?.scrollTo({ top: list.scrollHeight }));
  });

  const hooks = { setup: () => (setup = true), attach };

  async function submit() {
    const t = text.trim();
    if (assistant.running && !t.startsWith("/")) return;
    if (!t && !pictures.length) return;
    if (t.startsWith("/")) {
      const c = parse(t);
      text = "";
      back = -1;
      if (!c) {
        local(`No command ${t.split(/\s/)[0]}. Type /help for the list.`);
        return;
      }
      await c.command.run(c.arg, hooks);
      return;
    }
    const pics = pictures;
    text = "";
    pictures = [];
    back = -1;
    send(t, false, pics);
  }

  function choose(i: number) {
    const c = slash[i];
    if (!c) return;
    if (c.arg) {
      text = `/${c.name} `;
      box?.focus();
    } else {
      text = `/${c.name}`;
      submit();
    }
  }

  function key(e: KeyboardEvent) {
    if (slash.length) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        pick = (pick + (e.key === "ArrowDown" ? 1 : slash.length - 1)) % slash.length;
        return;
      }
      if (e.key === "Tab" || (e.key === "Enter" && !e.shiftKey)) {
        e.preventDefault();
        if (e.key === "Tab") text = `/${slash[pick].name}${slash[pick].arg ? " " : ""}`;
        else choose(pick);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        menuShut = text;
        return;
      }
    }
    if (e.key === "Escape" && assistant.running) {
      e.preventDefault();
      stop();
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
      return;
    }
    // The up arrow at the start of the box brings back what was sent, as in a terminal.
    const ta = e.currentTarget as HTMLTextAreaElement;
    if (e.key === "ArrowUp" && ta.selectionStart === 0 && ta.selectionEnd === 0 && assistant.sent.length) {
      e.preventDefault();
      if (back === -1) draft = text;
      back = back === -1 ? assistant.sent.length - 1 : Math.max(0, back - 1);
      text = assistant.sent[back];
    } else if (e.key === "ArrowDown" && back !== -1 && ta.selectionStart === text.length) {
      e.preventDefault();
      back = back + 1 < assistant.sent.length ? back + 1 : -1;
      text = back === -1 ? draft : assistant.sent[back];
    }
  }

  // ------------------------------------------------------------------ pictures

  const TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
  const MAX_BYTES = 5 * 1024 * 1024;

  /** A picture from the clipboard or a drop; one over 5 MB (or 8000 px) is made smaller to fit, as a JPEG. */
  async function addFile(f: File) {
    if (!TYPES.includes(f.type)) {
      toast(`${f.name || "That"} is not a picture the assistant takes (PNG, JPEG, GIF or WebP).`);
      return;
    }
    if (pictures.length >= 10) {
      toast("Up to 10 pictures in one message.");
      return;
    }
    let url = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(r.error);
      r.readAsDataURL(f);
    });
    let type = f.type;
    const img = await new Promise<HTMLImageElement>((res) => {
      const i = new Image();
      i.onload = () => res(i);
      i.src = url;
    });
    if (f.size > MAX_BYTES || Math.max(img.width, img.height) > 8000) {
      const k = Math.min(1, 2000 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      url = c.toDataURL("image/jpeg", 0.9);
      type = "image/jpeg";
    }
    pictures = [...pictures, { name: f.name || "Pasted picture", mediaType: type, data: url.slice(url.indexOf(",") + 1), src: url }];
  }

  function paste(e: ClipboardEvent) {
    const files = [...(e.clipboardData?.items ?? [])].filter((i) => i.kind === "file" && i.type.startsWith("image/")).map((i) => i.getAsFile()!);
    if (!files.length) return;
    e.preventDefault();
    files.forEach(addFile);
  }

  function drop(e: DragEvent) {
    drag = false;
    const files = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
    if (!files.length) return;
    e.preventDefault();
    files.forEach(addFile);
  }

  async function attach() {
    const r = await call<{ path: string | null }>("app_choose_file", { mode: "open", types: "png,jpg,jpeg,gif,webp" }).catch(() => null);
    if (r?.path) pictures = [...pictures, { name: r.path.split(/[\\/]/).pop() ?? "Picture", path: r.path }];
  }

  // ------------------------------------------------------------------ the conversation

  /** A tool's input in a few words: the values it was given, as Claude Code shows a call. */
  function args(input?: string): string {
    if (!input) return "";
    try {
      const o = JSON.parse(input);
      const v = Object.entries(o)
        .filter(([k]) => k !== "designId")
        .map(([k, x]) => `${k}: ${typeof x === "string" ? x : JSON.stringify(x)}`)
        .join(", ");
      return v.length > 70 ? v.slice(0, 69) + "…" : v;
    } catch {
      return input.slice(0, 70);
    }
  }

  /** The first line of a tool's result, for the line under the call. */
  function first(r?: string): string {
    if (!r) return "";
    try {
      const o = JSON.parse(r);
      const k = ["summary", "verdict", "status", "message", "result"].find((x) => typeof o?.[x] === "string");
      // The result's own words: a summary or verdict, else its first line of text.
      const said = k ? o[k] : Object.values(o ?? {}).find((v) => typeof v === "string" && v.length > 3);
      return typeof said === "string" ? said : `${Object.keys(o ?? {}).length} items`;
    } catch {
      // Long results arrive cut, so no longer whole JSON: the first text value in them, else the first line.
      const v = /"[\w ]+":\s*"((?:[^"\\]|\\.){4,}?)"/.exec(r);
      const l = v ? v[1].replace(/\\"/g, '"') : (r.split("\n").find((x) => x.trim()) ?? "");
      return l.length > 110 ? l.slice(0, 109) + "…" : l;
    }
  }

  /** A tool's result, indented when it is whole JSON (long ones arrive cut and stay as they are). */
  function pretty(r: string): string {
    try {
      return JSON.stringify(JSON.parse(r), null, 1);
    } catch {
      return r;
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<aside class="drawer" aria-label="Assistant" ondragover={(e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); drag = true; } }}
  ondragleave={(e) => { if (e.currentTarget === e.target) drag = false; }} ondrop={drop}>
  <header>
    <div class="who">
      <b>{assistant.settings?.enabled ? who() : "AI assistant"}</b>
      <span class="muted">{via}</span>
    </div>
    {#if !need}
      <button class="tool" class:on={setup} title="How the assistant connects (/setup)" aria-pressed={setup} onclick={() => (setup = !setup)}><Settings2 size={16} /></button>
    {/if}
    <button class="tool" title="New conversation (/clear)" disabled={assistant.running || showSetup} onclick={reset}><SquarePen size={16} /></button>
    <button class="tool" title="Close" onclick={() => (assistant.open = false)}><X size={16} /></button>
  </header>

  {#if showSetup}
  <div class="setup">
    <div class="hello">
      <span class="bot"><Bot size={22} /></span>
      <div>
        <b>Ask an AI about your rocket</b>
        <p>
          It works through RocketMaxxing's own tools: it runs simulations, the rule check, recovery and structures
          analyses, and can change the design (every change can be undone). Choose how it connects:
        </p>
      </div>
    </div>
    <AssistantSetup />
    {#if need}
      <p class="todo"><b>Still needed:</b> {need}</p>
    {:else}
      <button class="btn primary start" onclick={() => (setup = false)}><Bot size={15} /> Start asking {who()}</button>
    {/if}
  </div>
  {:else}
  <div class="list" bind:this={list}>
    {#if !assistant.events.length}
      <p class="muted intro">
        Ask about the open design. {who()} uses the same tools as the app (simulations, rule checks, recovery,
        structures) and can change the design; every change can be undone. Type <code>/</code> for commands, or paste a
        picture (a sketch, a plot, a photo of the build) to ask about it.
      </p>
      <div class="ideas">
        {#each SUGGESTIONS as s (s)}<button class="idea" onclick={() => (text = s)}>{s}</button>{/each}
      </div>
    {/if}
    {#each assistant.events as e, i (i)}
      {#if e.kind === "you"}
        <div class="you"><span class="mark">&gt;</span>
          <div class="body">{e.text}{#if e.images?.length}<div class="sent-pics">{#each e.images as src, j (j)}<img {src} alt="Picture {j + 1} you sent" />{/each}</div>{/if}</div>
        </div>
      {:else if e.kind === "claude"}
        <div class="say"><span class="mark dot">●</span><div class="md">{@html markdown(e.text ?? "")}</div></div>
      {:else if e.kind === "tool"}
        <details class="call" class:bad={!e.ok}>
          <summary>
            <span class="head"><span class="mark dot" class:ok={e.ok}>●</span>
              <span class="what"><b>{e.title ?? e.tool}</b>{#if args(e.input)}<span class="args">({args(e.input)})</span>{/if}</span></span>
            <span class="sub"><span class="elbow">⎿</span><span class="gist">{#if e.changed}<span class="changed">Changed the design.</span> {/if}{e.ok ? first(e.result) : e.result}</span></span>
          </summary>
          <div class="full">
            <div class="io"><b>{e.tool}</b> {e.input}</div>
            {#if e.result}<pre>{pretty(e.result)}</pre>{/if}
            {#each e.images ?? [] as src, j (j)}<img {src} alt="Result of {e.tool}" />{/each}
          </div>
        </details>
      {:else if e.kind === "usage" && e.usage}
        <div class="spent" title="What this answer used{e.usage.models.length ? ' (' + e.usage.models.join(', ') + ')' : ''}">✻ {usageLine(e.usage)}</div>
      {:else if e.kind === "local"}
        <div class="local md">{@html markdown(e.text ?? "")}</div>
      {:else}
        <div class="note" class:error={e.kind === "error"}>{e.text}</div>
      {/if}
    {/each}
    {#if assistant.running}
      {#if assistant.partial}
        <div class="say live"><span class="mark dot">●</span><div class="md">{@html markdown(assistant.partial)}</div></div>
      {/if}
      <div class="status" role="status">
        <span class="spin" aria-hidden="true">✻</span>
        <span>{assistant.status || "Working"}…</span>
        <span class="muted">({secs} s{assistant.turn?.output ? ` · ${tokens(assistant.turn.output)} tokens out` : ""} · esc to stop)</span>
      </div>
    {/if}
  </div>

  <footer>
    {#if slash.length}
      <div class="menu" role="listbox" aria-label="Commands">
        {#each slash as c, i (c.name)}
          <button role="option" aria-selected={i === pick} class:on={i === pick} onmousedown={(ev) => { ev.preventDefault(); choose(i); }} onmouseenter={() => (pick = i)}>
            <span class="cmd">/{c.name}{#if c.arg}&nbsp;<i>{c.arg}</i>{/if}</span><span class="about">{c.about}</span>
          </button>
        {/each}
      </div>
    {/if}
    <div class="box" class:drag>
      {#if pictures.length}
        <div class="pics">
          {#each pictures as p, i (i)}
            <span class="pic" title={p.name}>
              {#if p.src}<img src={p.src} alt={p.name} />{:else}<span class="file">{p.name}</span>{/if}
              <button aria-label="Leave out {p.name}" onclick={() => (pictures = pictures.filter((_, j) => j !== i))}><X size={11} /></button>
            </span>
          {/each}
        </div>
      {/if}
      <div class="row">
        <span class="prompt" aria-hidden="true">&gt;</span>
        <textarea bind:this={box} rows="1" bind:value={text} onkeydown={key} onpaste={paste} aria-label="Message to {who()}"
          placeholder={drag ? "Drop the picture to send it" : assistant.running ? "Esc to stop; / for commands" : `Ask ${who()} about this design`}></textarea>
        <button class="tool" title="Attach a picture (/image)" onclick={attach}><Paperclip size={15} /></button>
        {#if assistant.running}
          <button class="go stop" title="Stop (Esc)" onclick={stop}><Square size={13} /></button>
        {:else}
          <button class="go" title="Send (Enter)" disabled={!text.trim() && !pictures.length} onclick={submit}><ArrowUp size={15} /></button>
        {/if}
      </div>
    </div>
    <div class="hints">
      <span>/ for commands · Shift+Enter for a new line</span>
      <button class="usage" title="Model and what this conversation has used (/usage)" onclick={() => parse("/usage")?.command.run("", hooks)}>
        {footerUsage}
      </button>
    </div>
  </footer>
  {/if}
</aside>

<style>
  .setup {
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 12px;
  }
  .hello {
    display: flex;
    gap: 10px;
    margin-bottom: 10px;
  }
  .hello p {
    margin: 4px 0 0;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .bot {
    flex: none;
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    border-radius: 50%;
    background: var(--select-soft);
    color: var(--select);
  }
  .todo {
    margin: 10px 0 0;
    padding: 6px 10px;
    border-left: 3px solid var(--warn);
    border-radius: var(--radius);
    background: var(--warn-soft);
    font-size: calc(12.5px * var(--text));
  }
  .start {
    margin-top: 10px;
    width: 100%;
    justify-content: center;
  }
  .tool.on {
    color: var(--select);
  }
  .drawer {
    position: relative;
    width: 420px;
    flex: none;
    display: flex;
    flex-direction: column;
    border-left: 1px solid var(--line);
    background: var(--surface);
    min-height: 0;
  }
  header {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 6px 6px 12px;
    border-bottom: 1px solid var(--line);
  }
  .who {
    flex: 1;
    display: flex;
    flex-direction: column;
    line-height: 1.25;
    min-width: 0;
  }
  .who span {
    font-size: calc(11.5px * var(--text));
  }
  .tool {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--ink-2);
  }
  .tool:hover:not(:disabled) {
    background: var(--surface-3);
  }
  .list {
    flex: 1;
    overflow: auto;
    padding: 10px 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: calc(13px * var(--text));
  }
  .intro {
    margin: 0;
  }
  .ideas {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .idea {
    text-align: left;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface-2);
    padding: 6px 8px;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .idea:hover {
    border-color: var(--select);
    color: var(--ink);
  }
  /* A line of the conversation: a mark in a narrow column, then what was said. */
  .you,
  .say,
  .call .head,
  .status {
    display: grid;
    grid-template-columns: 14px minmax(0, 1fr);
    column-gap: 6px;
    align-items: baseline;
  }
  .mark {
    font-family: var(--mono, ui-monospace, monospace);
    color: var(--ink-3);
    line-height: 1.45;
  }
  .dot {
    font-size: 10px;
    color: var(--ink);
  }
  .you {
    padding: 5px 8px 5px 2px;
    border-radius: var(--radius);
    background: var(--surface-2);
    color: var(--ink-2);
  }
  .you .body {
    white-space: pre-wrap;
    line-height: 1.45;
  }
  .sent-pics {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }
  .sent-pics img {
    max-width: 120px;
    max-height: 90px;
    border-radius: 4px;
    border: 1px solid var(--line);
  }
  .md {
    line-height: 1.45;
    min-width: 0;
  }
  .md :global(p) {
    margin: 0 0 6px;
  }
  .md :global(p:last-child) {
    margin-bottom: 0;
  }
  .md :global(p.h) {
    font-weight: 600;
  }
  .md :global(ul),
  .md :global(ol) {
    margin: 0 0 6px;
    padding-left: 20px;
  }
  .md :global(code) {
    background: var(--surface-3);
    padding: 0 3px;
    border-radius: 3px;
    font-size: calc(12px * var(--text));
  }
  .md :global(pre) {
    margin: 0 0 6px;
    padding: 6px 8px;
    border-radius: var(--radius);
    background: var(--surface-2);
    border: 1px solid var(--line);
    overflow: auto;
    font-size: calc(11.5px * var(--text));
  }
  .md :global(pre code) {
    background: none;
    padding: 0;
  }
  .md :global(table) {
    border-collapse: collapse;
    margin: 4px 0 8px;
    font-size: calc(12px * var(--text));
  }
  .md :global(th),
  .md :global(td) {
    border: 1px solid var(--line);
    padding: 2px 6px;
    text-align: left;
  }
  .live .md::after {
    content: "▍";
    color: var(--ink-3);
    animation: blink 1s steps(1) infinite;
  }
  @keyframes blink {
    50% {
      opacity: 0;
    }
  }
  /* A tool call: its name and input on one line, the start of its result under it, the whole call when opened. */
  .call summary {
    display: block;
    cursor: pointer;
    list-style: none;
  }
  .call summary::-webkit-details-marker {
    display: none;
  }
  .call .dot {
    color: var(--ink-3);
  }
  .call .dot.ok {
    color: var(--good);
  }
  .call.bad .dot {
    color: var(--bad);
  }
  .what {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .args {
    color: var(--ink-3);
  }
  .sub {
    display: grid;
    grid-template-columns: 14px minmax(0, 1fr);
    column-gap: 6px;
    padding-left: 20px;
    color: var(--ink-3);
    font-size: calc(12px * var(--text));
  }
  .gist {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .call.bad .sub {
    color: var(--bad);
  }
  .call.bad .gist,
  .call[open] .gist {
    white-space: normal;
  }
  .elbow {
    font-family: var(--mono, ui-monospace, monospace);
  }
  .changed {
    color: var(--select);
  }
  .full {
    margin: 4px 0 0 20px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface-2);
    font-size: calc(12px * var(--text));
  }
  .io {
    padding: 4px 8px;
    color: var(--ink-3);
    word-break: break-all;
  }
  pre {
    margin: 0;
    padding: 6px 8px;
    max-height: 220px;
    overflow: auto;
    white-space: pre-wrap;
    font-size: calc(11.5px * var(--text));
    border-top: 1px solid var(--line);
  }
  .full img {
    display: block;
    max-width: 100%;
    border-top: 1px solid var(--line);
  }
  .spent {
    padding-left: 20px;
    font-size: calc(11.5px * var(--text));
    color: var(--ink-3);
  }
  .local {
    padding: 6px 8px;
    border-left: 2px solid var(--line-strong);
    color: var(--ink-2);
    font-size: calc(12.5px * var(--text));
  }
  .note {
    font-size: calc(12px * var(--text));
    color: var(--ink-3);
  }
  .note.error {
    color: var(--bad);
  }
  .status {
    font-size: calc(12.5px * var(--text));
    color: var(--select);
  }
  .status .muted {
    grid-column: 2;
    font-size: calc(11.5px * var(--text));
  }
  .spin {
    display: inline-block;
    text-align: center;
    animation: spin 2.4s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .spin,
    .live .md::after {
      animation: none;
    }
  }
  /* The box: a ">" like a terminal's prompt, the pictures above the words, the commands menu over it. */
  footer {
    position: relative;
    padding: 8px;
    border-top: 1px solid var(--line);
  }
  .box {
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    background: var(--surface);
  }
  .box:focus-within {
    border-color: var(--select);
  }
  .box.drag {
    border-style: dashed;
    border-color: var(--select);
    background: var(--select-soft);
  }
  .row {
    display: flex;
    align-items: flex-end;
    gap: 4px;
    padding: 4px 4px 4px 10px;
  }
  .prompt {
    align-self: flex-start;
    padding-top: 5px;
    font-family: var(--mono, ui-monospace, monospace);
    color: var(--ink-3);
  }
  textarea {
    flex: 1;
    min-height: 28px;
    max-height: 180px;
    field-sizing: content;
    resize: none;
    border: 0;
    outline: none;
    background: transparent;
    color: var(--ink);
    font: inherit;
    font-size: calc(13px * var(--text));
    line-height: 1.45;
    padding: 4px 2px;
  }
  .go {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 50%;
    background: var(--select);
    color: #fff;
  }
  .go:disabled {
    background: var(--surface-3);
    color: var(--ink-3);
  }
  .go.stop {
    background: var(--ink-2);
  }
  .pics {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 6px 8px 0;
  }
  .pic {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border: 1px solid var(--line);
    border-radius: 6px;
    overflow: hidden;
    background: var(--surface-2);
  }
  .pic img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .pic .file {
    padding: 2px;
    font-size: 9px;
    color: var(--ink-2);
    word-break: break-all;
    text-align: center;
  }
  .pic button {
    position: absolute;
    top: 2px;
    right: 2px;
    display: grid;
    place-items: center;
    width: 16px;
    height: 16px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgb(0 0 0 / 60%);
    color: #fff;
  }
  .hints {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-top: 4px;
    padding: 0 4px;
    font-size: calc(11px * var(--text));
    color: var(--ink-3);
  }
  .hints span {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .usage {
    flex: none;
    border: 0;
    padding: 0;
    background: transparent;
    color: var(--ink-3);
    font: inherit;
  }
  .usage:hover {
    color: var(--ink);
  }
  .menu {
    position: absolute;
    left: 8px;
    right: 8px;
    bottom: calc(100% - 4px);
    max-height: 280px;
    overflow: auto;
    padding: 4px;
    border: 1px solid var(--line-strong);
    border-radius: 8px;
    background: var(--surface);
    box-shadow: var(--shadow-pop);
    z-index: 5;
  }
  .menu button {
    display: flex;
    gap: 10px;
    width: 100%;
    padding: 5px 8px;
    border: 0;
    border-radius: 5px;
    background: transparent;
    text-align: left;
    font-size: calc(12.5px * var(--text));
    color: var(--ink-2);
  }
  .menu button.on {
    background: var(--select-soft);
    color: var(--ink);
  }
  .cmd {
    flex: none;
    min-width: 92px;
    font-family: var(--mono, ui-monospace, monospace);
    color: var(--select);
  }
  .cmd i {
    color: var(--ink-3);
    font-style: normal;
  }
  .about {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>

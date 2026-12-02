<script lang="ts">
  import { Bug, Calculator, Lightbulb, ImagePlus, X, ExternalLink, FolderOpen } from "@lucide/svelte";
  import Modal from "../Modal.svelte";
  import { call } from "../api";
  import { app, toast } from "../state.svelte";
  import { MAC } from "../keys";
  import { report, KINDS, details, issueLink, recentErrors, type Kind } from "./report.svelte";

  // The report: what kind, a title, the form's own questions, and what goes with it (pictures, version and computer,
  // recent errors, the design), each one the user can leave out. Sending opens GitHub's form filled in.

  const ICONS: Record<Kind, typeof Bug> = { bug: Bug, wrong: Calculator, idea: Lightbulb };
  let errors = $derived(recentErrors());
  let k = $derived(KINDS[report.kind]);
  let main = $derived(k.fields.find((f) => f.main)!);
  // From an error in the Problems list, the error itself says what happened; otherwise the main question is needed.
  let ready = $derived(!!(report.fields[main.id] ?? "").trim() || (report.kind === "bug" && report.errors.length > 0));
  let sending = $state(false);
  /** After sending: where the files went, for the steps to finish on GitHub. */
  let sent = $state<{ folder: string; folderName: string; copied: boolean; pictures: string[]; design?: string } | null>(null);
  let showText = $state(false);

  function close() {
    report.open = false;
    sent = null;
  }

  async function addPicture() {
    const r = await call<{ path: string | null }>("app_choose_file", { mode: "open", types: "png,jpg,jpeg,gif" }).catch(() => null);
    if (!r?.path) return;
    const name = r.path.split(/[\\/]/).pop() ?? "picture";
    // The thumbnail: the file through the engine would be a long way round; its name is enough.
    report.pictures = [...report.pictures, { path: r.path, src: "", name }];
  }

  async function send() {
    sending = true;
    try {
      const needFiles = report.pictures.length > 0 || (report.withDesign && !!app.design);
      if (needFiles) {
        sent = await call("app_report_files", {
          pictures: report.pictures.map((p) => (p.base64 ? { name: "", base64: p.base64 } : { path: p.path })),
          ...(report.withDesign && app.design ? { designId: app.design.designId } : {}),
        });
      }
      window.open(issueLink(), "_blank", "noopener");
      if (!needFiles) close();
    } catch (e: any) {
      toast(String(e?.message ?? e));
    } finally {
      sending = false;
    }
  }

  const paste = MAC ? "⌘V" : "Ctrl+V";

  /** The form as GitHub will show it: each field's heading and what goes in it. */
  const HEADINGS: Record<string, string> = { title: "Title", app: "Where you use it", os: "Computer", version: "Version", logs: "Logs", design: "Design" };
  function preview(): string {
    const q = new URLSearchParams(issueLink().split("?")[1]);
    const out: string[] = [];
    for (const [key, v] of q) {
      if (key === "template") continue;
      const head = k.fields.find((f) => f.id === key)?.label ?? HEADINGS[key] ?? key;
      out.push(`${head}\n${v}`);
    }
    return out.join("\n\n");
  }
</script>

{#if report.open}
  <Modal title="Report a problem or an idea" {close} width={640}>
    {#if sent}
      <div class="done">
        <p><b>GitHub's form is open in your browser,</b> filled in. Sign in to GitHub if it asks (an account is free), then:</p>
        <ol>
          {#if sent.copied}
            <li>Click in the box <i>{main.label}</i> and paste ({paste}): the {report.pictures.length > 1 ? "first picture is" : "picture is"} on the clipboard.</li>
          {/if}
          {#if sent.pictures.length > (sent.copied ? 1 : 0) || sent.design}
            <li>Drag {sent.design ? "the design's .zip" : ""}{sent.design && sent.pictures.length > (sent.copied ? 1 : 0) ? " and " : ""}{sent.pictures.length > (sent.copied ? 1 : 0) ? (sent.copied ? "the other pictures" : "the pictures") : ""} from {sent.folderName} into {sent.copied ? "the same box" : `the box ${main.label}`}.
              <button class="btn small" onclick={() => call("app_reveal", { path: sent!.design ?? sent!.pictures[0] }).catch((e) => toast(String(e?.message ?? e)))}><FolderOpen size={13} /> Show in {sent.folderName}</button>
            </li>
          {/if}
          <li>Read it over (it is public), then <b>Submit new issue</b>.</li>
        </ol>
        <p class="muted small">Saved in {sent.folder}: {[...sent.pictures, ...(sent.design ? [sent.design] : [])].map((p) => p.split(/[\\/]/).pop()).join(", ")}</p>
        <div class="row">
          <button class="btn" onclick={() => window.open(issueLink(), "_blank", "noopener")}><ExternalLink size={14} /> Open the form again</button>
          <button class="btn primary" onclick={close}>Done</button>
        </div>
      </div>
    {:else}
      <div class="kinds" role="radiogroup" aria-label="What kind of report">
        {#each Object.entries(KINDS) as [id, kk] (id)}
          {@const Icon = ICONS[id as Kind]}
          <button role="radio" aria-checked={report.kind === id} class="kind" class:on={report.kind === id} onclick={() => (report.kind = id as Kind)} title={kk.about}>
            <Icon size={16} /> {kk.label}
          </button>
        {/each}
      </div>
      <p class="muted small about">{k.about}</p>

      <label class="field">Title
        <input class="input" bind:value={report.title} placeholder={report.kind === "idea" ? "e.g. Size the vent holes of the avionics bay" : "A few words: what and where"} />
      </label>
      {#each k.fields as f (f.id)}
        <label class="field"><span>{f.label}{#if f.main}<b class="req" title="Needed">*</b>{/if}</span>
          <textarea class="input" rows={f.main ? 5 : 3} placeholder={f.hint} bind:value={report.fields[f.id]}></textarea>
        </label>
      {/each}

      <h4>Goes with it</h4>
      <div class="pics">
        {#each report.pictures as p, i (i)}
          <figure class="pic" title={p.name}>
            <button class="rm" aria-label="Leave out {p.name}" title="Leave this picture out" onclick={() => (report.pictures = report.pictures.filter((_, j) => j !== i))}><X size={12} /></button>
            {#if p.src}<img src={p.src} alt={p.name} />{:else}<span class="file">{p.name}</span>{/if}
            <figcaption>{p.name}</figcaption>
          </figure>
        {/each}
        <button class="pic add" onclick={addPicture} title="Add a picture file: a photo, a plot, another screenshot"><ImagePlus size={20} /><span>Add a picture</span></button>
      </div>
      {#if report.noShot && !report.pictures.length}<p class="muted small">{report.noShot}</p>{/if}

      <label class="check"><input type="checkbox" bind:checked={report.withDetails} />
        <span>Version and computer <span class="muted">({details().split("\n").slice(0, 2).join("; ")})</span></span></label>
      {#if app.design}
        <label class="check"><input type="checkbox" bind:checked={report.withDesign} />
          <span>The design, {app.design.name} <span class="muted">(a copy as it is now, zipped, to attach; it shows the whole rocket)</span></span></label>
      {/if}
      {#if errors.length}
        <div class="errs">
          <span class="muted small">Recent errors (their details, as in the Problems list):</span>
          {#each errors as l (l.n)}
            <label class="check err"><input type="checkbox" checked={report.errors.includes(l.n)}
              onchange={(e) => (report.errors = (e.target as HTMLInputElement).checked ? [...report.errors, l.n] : report.errors.filter((n) => n !== l.n))} />
              <span class="etext">{l.text}</span></label>
          {/each}
        </div>
      {/if}

      <details bind:open={showText}>
        <summary class="muted small">What GitHub gets</summary>
        {#if showText}<pre class="preview">{preview()}</pre>{/if}
      </details>

      <p class="muted small note">Reports are public on GitHub: leave out anything private. Pictures and the design are saved to your Downloads folder to
        drop into the form (a link cannot carry files); the first picture is also copied, to paste.</p>
      <div class="row">
        <button class="btn" onclick={close}>Cancel</button>
        <button class="btn primary" disabled={!ready || sending} title={ready ? "Opens GitHub's form, filled in, in your browser" : `Fill in "${main.label}" first`} onclick={send}>
          <ExternalLink size={14} /> {sending ? "Preparing…" : "Continue on GitHub"}
        </button>
      </div>
    {/if}
  </Modal>
{/if}

<style>
  .kinds {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .kind {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 32px;
    padding: 0 12px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink-2);
    font-size: calc(13px * var(--text));
  }
  .kind.on {
    border-color: var(--select);
    background: color-mix(in srgb, var(--select) 12%, var(--surface));
    color: var(--ink);
    font-weight: 600;
  }
  .about {
    margin: 6px 0 10px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 10px;
    color: var(--ink-2);
    font-size: calc(13px * var(--text));
  }
  .field .input {
    width: 100%;
  }
  input.input {
    height: 30px;
  }
  textarea.input {
    resize: vertical;
    min-height: 56px;
    padding: 6px 8px;
    font: inherit;
    line-height: 1.4;
  }
  .req {
    color: var(--bad, #c0392b);
    margin-left: 2px;
  }
  h4 {
    margin: 14px 0 8px;
    font-size: calc(13px * var(--text));
  }
  .pics {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 8px;
  }
  .pic {
    position: relative;
    width: 132px;
    height: 96px;
    margin: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    overflow: hidden;
    background: var(--surface-2);
    display: flex;
    flex-direction: column;
  }
  .pic img {
    flex: 1;
    min-height: 0;
    object-fit: cover;
    object-position: top left;
  }
  .pic .file {
    flex: 1;
    display: grid;
    place-items: center;
    padding: 4px;
    font-size: calc(11px * var(--text));
    color: var(--ink-2);
    text-align: center;
    word-break: break-all;
  }
  .pic figcaption {
    padding: 2px 6px;
    font-size: calc(11px * var(--text));
    color: var(--ink-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    border-top: 1px solid var(--line);
  }
  .pic .rm {
    position: absolute;
    z-index: 1;
    top: 4px;
    right: 4px;
    display: grid;
    place-items: center;
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: rgb(0 0 0 / 60%);
    color: #fff;
  }
  .pic.add {
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-style: dashed;
    color: var(--ink-2);
    font-size: calc(12px * var(--text));
  }
  .pic.add:hover {
    color: var(--ink);
    border-color: var(--select);
  }
  .check {
    display: flex;
    align-items: baseline;
    line-height: 1.4;
    gap: 6px;
    margin: 4px 0;
    font-size: calc(13px * var(--text));
  }
  .check .muted {
    font-size: calc(12px * var(--text));
  }
  .errs {
    margin-top: 6px;
  }
  .err .etext {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  details {
    margin-top: 10px;
  }
  summary {
    cursor: pointer;
  }
  .preview {
    max-height: 220px;
    overflow: auto;
    margin: 6px 0 0;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--surface-2);
    font-size: calc(11.5px * var(--text));
    white-space: pre-wrap;
    word-break: break-word;
  }
  .note {
    margin: 12px 0 0;
    line-height: 1.45;
  }
  .row {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 12px;
  }
  .done ol {
    padding-left: 20px;
    line-height: 1.6;
  }
  .done li .btn {
    margin-left: 6px;
  }
  .small {
    font-size: calc(12px * var(--text));
  }
</style>

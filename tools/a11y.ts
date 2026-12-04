#!/usr/bin/env bun
/**
 * axe-core over headless Chrome, driven from Bun over the DevTools Protocol.
 *
 *   bun run tools/a11y.ts <base-url> <path> [<path> ...]
 *   bun run tools/a11y.ts --bundle out/demos/maple-avenue-barber-shop
 *
 * Prints one JSON document: per page, the axe violations (id, impact, help, the
 * nodes that failed). Exit code 1 when any page has a violation, so it can be used
 * as a gate as well as a report.
 *
 * Why not a browser-automation package: this repository has no runtime
 * dependencies, and a second one (plus its browser download) to run one audit is a
 * cost we do not need. Bun ships `WebSocket`, Chrome ships a debugging port, and
 * axe-core ships one self-contained script — that is the whole toolchain.
 *
 * What an axe result is: a rule the page's *markup and rendered DOM* break. It is
 * not a test with a screen reader, and it cannot tell you whether the reading
 * order makes sense, whether a label's words are useful, or whether a keyboard
 * user can reach what they need. See test/a11y.test.ts for the list of things this
 * cannot answer.
 */

import { spawn, type Subprocess } from "bun";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const AXE_PATH = resolve(import.meta.dir, "..", "node_modules", "axe-core", "axe.min.js");
const CHROME = process.env.SS_CHROME ?? "/usr/local/bin/chromium";

export interface AxeNode {
  target: string[];
  html: string;
  failureSummary?: string;
}

export interface AxeViolation {
  id: string;
  impact: string | null;
  help: string;
  helpUrl: string;
  nodes: AxeNode[];
}

export interface PageAudit {
  url: string;
  violations: AxeViolation[];
  /** Rules that could not be decided on this page (axe "incomplete"). */
  incomplete: { id: string; help: string; nodes: number }[];
}

/** One control in the tab order, as it paints while it has focus. */
export interface FocusedControl {
  tag: string;
  text: string;
  href: string;
  outlineWidth: number;
  outlineStyle: string;
  outlineColor: string;
  outlineOffset: string;
  boxShadow: string;
  width: number;
  height: number;
}

/** A focus indicator is "visible" if it draws an outline or a ring of its own. */
export function focusIsVisible(c: FocusedControl): boolean {
  if (c.outlineStyle !== "none" && c.outlineWidth > 0) return true;
  return c.boxShadow !== "none" && c.boxShadow !== "";
}

/** One Chrome, one page target, reused for every URL in a run. */
export class ChromeSession {
  private proc: Subprocess | null = null;
  private ws: WebSocket | null = null;
  private sessionId = "";
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private loadWaiters: (() => void)[] = [];
  private profileDir = "";

  async start(): Promise<void> {
    this.profileDir = await mkdtemp(join(tmpdir(), "ss-axe-profile-"));
    const port = 9000 + Math.floor(Math.random() * 900);
    this.proc = spawn({
      cmd: [
        CHROME,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--hide-scrollbars",
        "--force-device-scale-factor=1",
        `--user-data-dir=${this.profileDir}`,
        `--remote-debugging-port=${port}`,
        "about:blank",
      ],
      stdout: "ignore",
      stderr: "ignore",
    });

    let wsUrl = "";
    for (let i = 0; i < 100; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/version`);
        if (r.ok) {
          wsUrl = (await r.json()).webSocketDebuggerUrl;
          if (wsUrl) break;
        }
      } catch {
        /* not up yet */
      }
      await Bun.sleep(100);
    }
    if (!wsUrl) throw new Error(`chrome did not open a debugging port on ${port}`);

    this.ws = new WebSocket(wsUrl);
    await new Promise<void>((res, rej) => {
      this.ws!.onopen = () => res();
      this.ws!.onerror = () => rej(new Error("could not connect to chrome's debugging port"));
    });
    this.ws.onmessage = (ev) => this.onMessage(ev.data as string);

    const targets = await this.send("Target.getTargets");
    const page = targets.targetInfos.find((t: any) => t.type === "page");
    if (!page) throw new Error("chrome has no page target");
    const attached = await this.send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
    this.sessionId = attached.sessionId;

    await this.cmd("Page.enable");
    await this.cmd("Runtime.enable");
    // A phone-sized viewport, because that is the case the demos are designed for
    // and axe decides a few rules (target size, contrast on hidden text) by layout.
    await this.cmd("Emulation.setDeviceMetricsOverride", {
      width: 360,
      height: 800,
      deviceScaleFactor: 2,
      mobile: true,
    });
  }

  private onMessage(raw: string): void {
    const msg = JSON.parse(raw);
    if (msg.id && this.pending.has(msg.id)) {
      const { resolve: res, reject: rej } = this.pending.get(msg.id)!;
      this.pending.delete(msg.id);
      if (msg.error) rej(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? "")})`));
      else res(msg.result);
      return;
    }
    if (msg.method === "Page.loadEventFired") {
      const waiters = this.loadWaiters;
      this.loadWaiters = [];
      for (const w of waiters) w();
    }
  }

  private send(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws!.send(payload);
    });
  }

  /** A command in the attached page session (the flattened form). */
  private cmd(method: string, params: Record<string, unknown> = {}): Promise<any> {
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params, sessionId: this.sessionId });
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws!.send(payload);
    });
  }

  /** Navigate and wait for the load event, then for the page to go quiet. */
  async goto(url: string): Promise<void> {
    const loaded = new Promise<void>((res) => this.loadWaiters.push(res));
    await this.cmd("Page.navigate", { url });
    await Promise.race([loaded, Bun.sleep(15000)]);
    // Fonts and images settle after `load`; axe measures rendered boxes, so wait a
    // moment rather than auditing a half-laid-out page.
    await this.cmd("Runtime.evaluate", {
      expression: "document.fonts ? document.fonts.ready.then(() => true) : true",
      awaitPromise: true,
      returnByValue: true,
    });
    await Bun.sleep(150);
  }

  async evaluate<T>(expression: string, awaitPromise = false): Promise<T> {
    const r = await this.cmd("Runtime.evaluate", {
      expression,
      awaitPromise,
      returnByValue: true,
      allowUnsafeEvalBlockedByCSP: true,
    });
    if (r.exceptionDetails) {
      throw new Error(
        `evaluate failed: ${r.exceptionDetails.exception?.description ?? r.exceptionDetails.text}`,
      );
    }
    return r.result.value as T;
  }

  /** Inject axe and run it on the current page. */
  async axe(): Promise<PageAudit["violations"]> {
    const source = await readFile(AXE_PATH, "utf8");
    const run = `
      (async () => {
        ${source}
        const results = await axe.run(document, {
          resultTypes: ["violations"],
          reporter: "v2",
          // Two rules axe ships switched off because their replacements are narrower:
          // a duplicate id is not always a defect (a styling hook may repeat), but on a
          // generated page every id is an anchor a link points at, so a repeat is a real
          // bug — and it is one the brief names.
          rules: {
            "duplicate-id": { enabled: true },
            "duplicate-id-active": { enabled: true },
          },
        });
        return results.violations.map((v) => ({
          id: v.id,
          impact: v.impact ?? null,
          help: v.help,
          helpUrl: v.helpUrl,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            html: n.html,
            failureSummary: n.failureSummary,
          })),
        }));
      })()
    `;
    return this.evaluate<AxeViolation[]>(run, true);
  }

  /**
   * Walk the tab order and report what each focused control looks like.
   *
   * axe has no rule for this: whether a focused control is *visible* is a question about
   * computed style at the moment of focus, not about markup. The key is sent through
   * DevTools rather than called as `element.focus()` — `:focus-visible` (which is what the
   * stylesheet draws with) only matches after a real keyboard interaction, so a scripted
   * focus would measure the unfocused state and pass a page that shows nothing.
   */
  async tabOrder(maxSteps = 120): Promise<FocusedControl[]> {
    const seen: FocusedControl[] = [];
    for (let i = 0; i < maxSteps; i++) {
      await this.cmd("Input.dispatchKeyEvent", {
        type: "rawKeyDown",
        key: "Tab",
        code: "Tab",
        windowsVirtualKeyCode: 9,
        nativeVirtualKeyCode: 9,
      });
      await this.cmd("Input.dispatchKeyEvent", {
        type: "keyUp",
        key: "Tab",
        code: "Tab",
        windowsVirtualKeyCode: 9,
        nativeVirtualKeyCode: 9,
      });
      const info = await this.evaluate<(FocusedControl & { seen: boolean }) | null>(`
        (() => {
          const el = document.activeElement;
          if (!el || el === document.body || el === document.documentElement) return null;
          if (el.__ssTabSeen) return { seen: true };
          el.__ssTabSeen = true;
          const s = getComputedStyle(el);
          const box = el.getBoundingClientRect();
          return {
            seen: false,
            tag: el.tagName.toLowerCase(),
            text: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 40),
            href: el.getAttribute("href") || "",
            outlineWidth: parseFloat(s.outlineWidth) || 0,
            outlineStyle: s.outlineStyle,
            outlineColor: s.outlineColor,
            outlineOffset: s.outlineOffset,
            boxShadow: s.boxShadow,
            width: Math.round(box.width),
            height: Math.round(box.height),
          };
        })()
      `);
      if (!info || info.seen) break;
      seen.push(info);
    }
    return seen;
  }

  async stop(): Promise<void> {
    try {
      this.ws?.close();
    } catch {
      /* already gone */
    }
    this.proc?.kill();
    await Bun.sleep(100);
    if (this.profileDir) await rm(this.profileDir, { recursive: true, force: true });
  }
}

/** Audit one list of URLs with one Chrome. */
export async function auditPages(urls: string[]): Promise<PageAudit[]> {
  const chrome = new ChromeSession();
  await chrome.start();
  const out: PageAudit[] = [];
  try {
    for (const url of urls) {
      await chrome.goto(url);
      out.push({ url, violations: await chrome.axe(), incomplete: [] });
    }
  } finally {
    await chrome.stop();
  }
  return out;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const bundleFlag = args.indexOf("--bundle");
  let urls: string[] = [];
  if (bundleFlag >= 0) {
    const dir = resolve(args[bundleFlag + 1]);
    const { readdir } = await import("node:fs/promises");
    const files = (await readdir(dir)).filter((f) => f.endsWith(".html")).sort();
    urls = files.map((f) => `file://${join(dir, f)}`);
  } else {
    const [base, ...paths] = args;
    if (!base || paths.length === 0) {
      process.stderr.write("usage: bun run tools/a11y.ts <base-url> <path>...\n");
      process.exit(2);
    }
    urls = paths.map((p) => new URL(p, base).toString());
  }
  const results = await auditPages(urls);
  process.stdout.write(JSON.stringify(results, null, 2) + "\n");
  const failing = results.filter((r) => r.violations.length > 0);
  process.exit(failing.length > 0 ? 1 : 0);
}

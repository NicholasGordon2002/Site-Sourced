#!/usr/bin/env bun
/**
 * **What a machine can check about accessibility, on every page we ship.**
 *
 *   bun test test/a11y.test.ts
 *
 * Two demonstrations are built from their fixtures exactly as the owner reviews them
 * (nested card CTAs, the outlined ghost controls, the graphics layer), and every page of
 * both — 19 of them — is loaded in headless Chrome and run through axe-core. Our own
 * site's five pages are audited too, against the dev server when one is answering.
 *
 * Three things are asserted, and each one is a page rule rather than a preference:
 *
 *   1. **axe reports no violation** on any page. axe is a rule engine over the rendered
 *      DOM: it knows a control has an accessible name, that a heading does not skip a
 *      level, that every id is unique, that the document declares a language, and that
 *      nothing floats outside a landmark. It does not know whether the name is *useful*.
 *   2. **Every control in the tab order shows a focus indicator.** axe has no rule for
 *      this — it is a question about computed style at the moment of focus — so the tab
 *      key is sent through DevTools and the focused element's outline is read back.
 *      `:focus-visible` only matches after a real keyboard interaction, so a scripted
 *      `.focus()` would measure the unfocused state and pass a page that shows nothing.
 *   3. **A page that regresses fails here**, naming the page and the rule, so the next
 *      change that breaks one is a red test rather than a discovery in the field.
 *
 * **What this cannot tell us — and must never be read as telling us.** axe and this file
 * say nothing about whether the page *works* for a person using a screen reader: the
 * reading order a real assistive technology announces, whether a label's words make
 * sense out of context, whether the skip link lands somewhere useful, whether a menu
 * that opens with a keystroke can be closed with one, or what a browser's own reader mode
 * makes of the page. Those need a person with a screen reader, and no automated pass
 * substitutes for one. Colour contrast *is* covered, but only for the text axe can
 * resolve against a plain background — text over a photograph is reported as
 * "incomplete", not as a pass, and the demos' contrast figures come from the measured
 * pixel work in the design notes, not from here.
 */
import { expect, test } from "bun:test";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { buildBundle } from "../src/demo/build.ts";
import { ChromeSession, focusIsVisible, type AxeViolation } from "../tools/a11y.ts";

const FIXTURES = resolve(import.meta.dir, "fixtures");
const DEMOS = ["maple-avenue-barber-shop", "northshore-garden-works"] as const;
const SITE = process.env.SS_SITE_URL ?? "http://127.0.0.1:3000";
const SITE_PAGES = ["/", "/privacy", "/thanks", "/send-failed", "/demo"];

/** The switches the owner reviews these two demonstrations with. */
const REVIEW_SWITCHES: Record<string, string> = {
  DEMO_SERVICE_CARD_ACTION_BAR: "nested",
  DEMO_GHOST_CONTROLS: "surface",
  DEMO_GRAPHICS: "layer",
};

let outRoot = "";

async function buildDemo(slug: string): Promise<string> {
  const record = JSON.parse(await Bun.file(join(FIXTURES, `${slug}.json`)).text());
  // The fixtures name their form access key in the environment (`env:SS_FORMSPARK_FORM_ID`),
  // which the CLI reads from the gitignored `.env.local` and a test run does not have. This
  // test is about the markup the form renders, not about where it posts, so it supplies a
  // stand-in id rather than reading a real one.
  const standIn = process.env.SS_FORMSPARK_FORM_ID === undefined;
  if (standIn) process.env.SS_FORMSPARK_FORM_ID = "a11y-test-stand-in";
  const saved = new Map(Object.keys(REVIEW_SWITCHES).map((k) => [k, process.env[k]]));
  for (const [k, v] of Object.entries(REVIEW_SWITCHES)) process.env[k] = v;
  try {
    const built = await buildBundle(record, {
      outRoot,
      cacheDir: join(outRoot, "cache"),
      recordDir: FIXTURES,
      noImages: false,
      refresh: false,
      onNote: () => {},
    });
    return built.dir;
  } finally {
    for (const [k, v] of saved) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    if (standIn) delete process.env.SS_FORMSPARK_FORM_ID;
  }
}

function describeViolations(page: string, violations: AxeViolation[]): string {
  return violations
    .map((v) => `${page}: ${v.id} (${v.impact}) — ${v.nodes.length} node(s): ${v.nodes[0]?.target.join(" ")}`)
    .join("\n");
}

test(
  "no page of either demonstration breaks an axe rule",
  async () => {
    outRoot = await mkdtemp(join(tmpdir(), "ss-a11y-"));
    const pages: { page: string; file: string }[] = [];
    for (const slug of DEMOS) {
      const dir = await buildDemo(slug);
      const files = (await readdir(dir)).filter((f) => f.endsWith(".html")).sort();
      expect(`${slug}: ${files.length > 0}`).toBe(`${slug}: true`);
      for (const file of files) pages.push({ page: `${slug}/${file}`, file: `file://${join(dir, file)}` });
    }
    // The two bundles are 19 pages together; a build that stopped shipping one would
    // make this pass for the wrong reason.
    expect(pages.length).toBe(19);

    const chrome = new ChromeSession();
    await chrome.start();
    const problems: string[] = [];
    try {
      for (const { page, file } of pages) {
        await chrome.goto(file);
        const violations = await chrome.axe();
        if (violations.length > 0) problems.push(describeViolations(page, violations));
      }
    } finally {
      await chrome.stop();
    }
    expect(problems.join("\n")).toBe("");
  },
  240_000,
);

test(
  "every control in the tab order shows a focus indicator",
  async () => {
    const chrome = new ChromeSession();
    await chrome.start();
    const problems: string[] = [];
    const counts: string[] = [];
    try {
      for (const slug of DEMOS) {
        const dir = join(outRoot, slug);
        const files = (await readdir(dir)).filter((f) => f.endsWith(".html")).sort();
        for (const file of files) {
          await chrome.goto(`file://${join(dir, file)}`);
          const controls = await chrome.tabOrder();
          counts.push(`${slug}/${file}:${controls.length}`);
          for (const c of controls) {
            if (!focusIsVisible(c)) {
              problems.push(`${slug}/${file}: <${c.tag}> "${c.text}" shows no focus indicator`);
            }
          }
        }
      }
    } finally {
      await chrome.stop();
    }
    // A page whose tab order is empty would pass the loop above without testing
    // anything, so the walk itself is asserted: the home page has controls.
    expect(counts.some((c) => Number(c.split(":")[1]) > 5)).toBe(true);
    expect(problems.join("\n")).toBe("");
  },
  240_000,
);

/**
 * **The printed-details heading takes no decorative mark.**
 *
 * "Email and phone" is an h2 because it is the first heading under the contact page's h1;
 * as an h3 it skipped a level, which axe reports. But every theme draws a mark above each
 * `.section h2` with a `::before`, so the tag change alone put a 24px box above those words
 * — +15px of height on all 11 contact pages, the one visual difference the change was meant
 * to avoid. `src/demo/render.ts` resets it (`.section .contact-fallback h2::before`), and
 * **axe cannot see this**: a decorative pseudo-element is not a violation, so a future theme
 * that paints its mark more strongly would put it back with every automated pass green.
 * Hence it is measured here, on both demonstrations' contact pages: exactly one such heading,
 * its border-box exactly one line box tall, and its `::before` resolving to `content: none`.
 */
test(
  "the printed-details heading is one line box with no decorative mark",
  async () => {
    const chrome = new ChromeSession();
    await chrome.start();
    const problems: string[] = [];
    let pagesChecked = 0;
    try {
      for (const slug of DEMOS) {
        const dir = join(outRoot, slug);
        const files = (await readdir(dir))
          .filter((f) => f.startsWith("contact") && f.endsWith(".html"))
          .sort();
        expect(`${slug} contact pages built: ${files.length > 0}`).toBe(`${slug} contact pages built: true`);
        for (const file of files) {
          pagesChecked += 1;
          await chrome.goto(`file://${join(dir, file)}`);
          const found = await chrome.evaluate<
            { height: number; lineHeight: number; content: string }[]
          >(`(() => {
            const cs = (el, pseudo) => getComputedStyle(el, pseudo || null);
            return [...document.querySelectorAll(".contact-fallback h2")].map((el) => ({
              height: el.getBoundingClientRect().height,
              lineHeight: parseFloat(cs(el).lineHeight),
              content: cs(el, "::before").content,
            }));
          })()`);
          const where = `${slug}/${file}`;
          if (found.length !== 1) {
            problems.push(`${where}: ${found.length} .contact-fallback h2 element(s), expected exactly 1`);
            continue;
          }
          const { height, lineHeight, content } = found[0]!;
          if (content !== "none") {
            problems.push(`${where}: the heading's ::before resolves to content ${content}, not none`);
          }
          // A fractional layout height is fine; a mark, a padding or a second line is not.
          if (Math.abs(height - lineHeight) > 0.5) {
            problems.push(
              `${where}: the heading's box is ${height}px tall, its line-height ${lineHeight}px — more than one line box`,
            );
          }
        }
      }
    } finally {
      await chrome.stop();
    }
    // Both demonstrations' contact pages: 5 for Maple (one plus a page per service) and
    // 6 for Northshore. A build that shipped fewer would pass the loop above for the
    // wrong reason.
    expect(pagesChecked).toBe(11);
    expect(problems.join("\n")).toBe("");
  },
  240_000,
);

test(
  "no page of our own site breaks an axe rule",
  async () => {
    let reachable = false;
    try {
      reachable = (await fetch(new URL("/", SITE), { signal: AbortSignal.timeout(4000) })).ok;
    } catch {
      reachable = false;
    }
    if (!reachable) {
      // The site is a separate app served by the platform, not part of this build. Its
      // half of the audit runs wherever that server answers; the demos above are the
      // half this repository can always prove.
      process.stdout.write(`site audit skipped: nothing answering at ${SITE}\n`);
      return;
    }
    const chrome = new ChromeSession();
    await chrome.start();
    const problems: string[] = [];
    try {
      for (const path of SITE_PAGES) {
        await chrome.goto(new URL(path, SITE).toString());
        const violations = await chrome.axe();
        if (violations.length > 0) problems.push(describeViolations(`site${path}`, violations));
      }
    } finally {
      await chrome.stop();
    }
    expect(problems.join("\n")).toBe("");
  },
  240_000,
);

test("the audit's temporary build is cleaned up", async () => {
  if (outRoot) await rm(outRoot, { recursive: true, force: true });
  expect(true).toBe(true);
});

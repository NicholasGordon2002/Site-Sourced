#!/usr/bin/env bun
/**
 * Every page carries link-preview metadata that repeats the page.
 *
 *   bun test test/preview-meta.test.ts
 *
 * A demonstration's link arrives in a prospect's inbox or message thread, so the preview
 * — the title and the line of description under it — is the first thing they see of it.
 * Until 4 Dec 2026 the pages carried only `<title>`, `<meta name="description">` and
 * `noindex`, so a pasted address previewed as a bare URL.
 *
 * The rule, and why each half of it is a rule rather than a preference:
 *
 *   1. `og:title` is the page's own `<title>`, word for word, and `og:description` its
 *      existing `<meta name="description">`. A preview is not a second place to make a
 *      claim the page does not make.
 *   2. `og:type` is `website` and `twitter:card` is `summary`.
 *   3. There is no `og:url` (a bundle has no canonical absolute address — it is opened
 *      from a file, a local server or the published path) and no `og:image` (no preview
 *      picture is a fact the record carries).
 *
 * Both demos are built exactly as the owner reviews them — nested card CTAs, the outlined
 * ghost controls, the graphics layer — and every page of both is checked: 19 of them.
 *
 * **Proof the clause fails, run by hand on 4 Dec 2026** (one edit, reversed with
 * `git checkout -- src/demo/render.ts`): remove the `twitter:card` line from
 * `previewMeta` in `src/demo/render.ts`, rebuild the Maple Avenue fixture, and the build
 * refuses it — see the header of the PR for the verbatim output.
 */
import { expect, test } from "bun:test";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { buildBundle, previewMetaProblems } from "../src/demo/build.ts";

const FIXTURES = resolve(import.meta.dir, "fixtures");
const DEMOS = ["maple-avenue-barber-shop", "northshore-garden-works"] as const;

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
  // test is about the head of the page, not about where the form posts, so it supplies a
  // stand-in id rather than reading a real one.
  const standIn = process.env.SS_FORMSPARK_FORM_ID === undefined;
  if (standIn) process.env.SS_FORMSPARK_FORM_ID = "preview-meta-test-stand-in";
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

/** Every `.html` file in a built bundle, by name, with its bytes. */
async function pagesOf(dir: string): Promise<{ file: string; html: string }[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const pages: { file: string; html: string }[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".html")) continue;
    pages.push({ file: entry.name, html: await readFile(join(dir, entry.name), "utf8") });
  }
  return pages.sort((a, b) => a.file.localeCompare(b.file));
}

/* ---------------------------------------- the clause: one doctored page per shape it refuses */

const HEAD = (extra: string) => `<!doctype html><html><head>
  <title>Contact — Example Barber Shop</title>
  <meta name="description" content="Ask Example Barber Shop a question.">
  ${extra}
</head><body></body></html>`;

const ALL_FOUR = `<meta property="og:title" content="Contact — Example Barber Shop">
  <meta property="og:description" content="Ask Example Barber Shop a question.">
  <meta property="og:type" content="website">
  <meta name="twitter:card" content="summary">`;

const problems = (html: string, file = "contact.html") =>
  previewMetaProblems([{ id: "contact", file, html }]);

test("a page carrying all four tags, repeating its own title and description, passes", () => {
  expect(problems(HEAD(ALL_FOUR))).toEqual([]);
});

test("each of the four tags is required, and a missing one is named", () => {
  const cases: [string, string][] = [
    ['<meta property="og:title"', "og:title"],
    ['<meta property="og:description"', "og:description"],
    ['<meta property="og:type"', "og:type"],
    ['<meta name="twitter:card"', "twitter:card"],
  ];
  for (const [drop, name] of cases) {
    const html = HEAD(ALL_FOUR.split("\n").filter((line) => !line.includes(drop)).join("\n"));
    const found = problems(html);
    expect(found.length).toBe(1);
    expect(found[0]).toContain(name);
    expect(found[0]).toContain("contact.html");
  }
});

test("a preview that says something the page does not say is refused", () => {
  // og:title disagreeing with the page's own title.
  const wrongTitle = problems(HEAD(ALL_FOUR.replace('og:title" content="Contact — Example Barber Shop"', 'og:title" content="Best barber in Hamilton"')));
  expect(wrongTitle.length).toBe(1);
  expect(wrongTitle[0]).toContain("not the page's own <title>");
  // og:description disagreeing with the page's own meta description.
  const wrongDescription = problems(HEAD(ALL_FOUR.replace('og:description" content="Ask Example Barber Shop a question."', 'og:description" content="Book today, 50% off"')));
  expect(wrongDescription.length).toBe(1);
  expect(wrongDescription[0]).toContain("not the page's own meta description");
  // The wrong values, not just the missing ones.
  expect(problems(HEAD(ALL_FOUR.replace('og:type" content="website"', 'og:type" content="business.business"')))[0]).toContain('og:type is "business.business"');
  expect(problems(HEAD(ALL_FOUR.replace('twitter:card" content="summary"', 'twitter:card" content="summary_large_image"')))[0]).toContain('twitter:card is "summary_large_image"');
});

test("og:url and og:image are refused on a bundle page", () => {
  const withUrl = problems(HEAD(`${ALL_FOUR}\n  <meta property="og:url" content="https://example.test/contact.html">`));
  expect(withUrl.length).toBe(1);
  expect(withUrl[0]).toContain("og:url");
  const withImage = problems(HEAD(`${ALL_FOUR}\n  <meta property="og:image" content="images/hero-900.jpg">`));
  expect(withImage.length).toBe(1);
  expect(withImage[0]).toContain("og:image");
});

/* ------------------------------------------------------------- the rule, on every shipped page */

test("all four tags are on every page of both demonstrations, and repeat the page", async () => {
  outRoot = await mkdtemp(join(tmpdir(), "ss-preview-meta-"));
  try {
    const seen: string[] = [];
    for (const slug of DEMOS) {
      const dir = await buildDemo(slug);
      const pages = await pagesOf(dir);
      expect(pages.length).toBeGreaterThan(0);
      for (const page of pages) {
        // The clause the build runs, applied to the page as it ships: no problem means the
        // four tags are present, og:title equals the page's `<title>` and og:description
        // its meta description, and neither og:url nor og:image is there.
        expect({ page: `${slug}/${page.file}`, problems: previewMetaProblems([{ id: "index", file: page.file, html: page.html }]) })
          .toEqual({ page: `${slug}/${page.file}`, problems: [] });
        seen.push(`${slug}/${page.file}`);
      }
    }
    // The two bundles are 19 pages together; a build that stopped shipping one would
    // otherwise shrink this test silently.
    expect(seen.length).toBe(19);
  } finally {
    await rm(outRoot, { recursive: true, force: true });
  }
}, 60_000);

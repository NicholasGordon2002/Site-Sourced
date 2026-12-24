#!/usr/bin/env bun
/**
 * The hero lead wraps between service names, never inside one.
 *
 *   bun test test/hero-lead-wrap.test.ts
 *
 * The designer's 320px pass (24 Dec 2026) found Maple Avenue's home hero tagline
 * splitting a service name across lines — "Kids'" on one line and "cut" on the next.
 * The lead is `serviceNames.join(" · ")`, so every space inside a name was a line-break
 * opportunity. `heldServiceName` (copy.ts) now holds the spaces inside each name with a
 * non-breaking space, so the only break opportunities left are between the names.
 *
 * What this pins down:
 *
 *   (a) every rendered home page of both demos and of the delivered test records prints
 *       each service name it names held together — no plain space inside a name;
 *   (b) the check really fires: a hero lead that prints "Kids' cut" is reported by name;
 *   (c) `.hero-lead` carries `overflow-wrap: break-word` on both stylesheets, so a name
 *       wider than a whole line at 320px (the delivered stress record's 44-character
 *       names) breaks rather than overflows.
 *
 * No network, no filesystem writes. Fixtures are fictional.
 */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolveBuildParts } from "../src/demo/build.ts";
import { composePrivacy, profileFor } from "../src/demo/copy.ts";
import { renderCss, renderPages, type RenderContext, type RenderedPage } from "../src/demo/render.ts";
import { northshoreCss, northshoreThemeDecision } from "../src/demo/theme-northshore.ts";
import type { BusinessRecord } from "../src/demo/types.ts";

const NBSP = "\u00a0";

function recordFrom(path: string): BusinessRecord {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as BusinessRecord;
}

const FIXTURES = [
  recordFrom("./fixtures/maple-avenue-barber-shop.json"),
  recordFrom("./fixtures/northshore-garden-works.json"),
  { ...recordFrom("./records/business-phase.json"), form_access_key: "test-form-id" },
  { ...recordFrom("./records/kettleby-creek-pet-and-garden-shop-client.json"), form_access_key: "test-form-id" },
];

function pagesOf(record: BusinessRecord): RenderedPage[] {
  const slug = record.slug ?? "hero-lead-fixture";
  const { form, delivery, copy } = resolveBuildParts(record, slug);
  const ctx: RenderContext = {
    record,
    copy,
    profile: profileFor(record),
    form,
    delivery,
    privacy: composePrivacy(record, form, delivery),
    images: [],
    slug,
    generatedAt: "2026-12-24T00:00:00.000Z",
  };
  return renderPages(ctx);
}

/** The text a visitor reads: tags dropped, the html entities `esc` writes decoded. */
function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;|&#x0*a0;|&#xA0;/gi, NBSP)
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** The hero lead paragraph of a rendered home page, as visible text ("" if there is none). */
function heroLeadOf(html: string): string {
  const at = html.indexOf('class="hero-lead"');
  if (at === -1) return "";
  const open = html.indexOf(">", at);
  const close = html.indexOf("</p>", open);
  if (open === -1 || close === -1) return "";
  return visibleText(html.slice(open + 1, close));
}

/**
 * The rule: a service name the lead names must be held on one line. A plain space inside
 * the name is a break opportunity, which is the defect; a name the lead does not mention
 * (the compact line names only the first and last) is skipped.
 */
function heroLeadBreakProblems(heroLead: string, serviceNames: readonly string[]): string[] {
  const out: string[] = [];
  for (const name of serviceNames) {
    const held = name.replace(/\s+/g, NBSP);
    if (held === name) continue; // a one-word name has no space to break at
    if (heroLead.includes(name)) {
      out.push(`the hero lead prints "${name}" with a plain space — it can wrap inside the name`);
    } else if (!heroLead.includes(held) && heroLead.includes(name.split(/\s+/)[0]!)) {
      out.push(`the hero lead names "${name}" but not held together with a non-breaking space`);
    }
  }
  return out;
}

/* ------------------------------------------------------------- (a) the rendered pages */
for (const record of FIXTURES) {
  const label = record.slug ?? record.name;
  const names = (record.services ?? []).map((s) => s.name);

  test(`${label}: the home hero lead breaks no service name`, () => {
    const home = pagesOf(record).find((p) => p.file === "index.html")!;
    const lead = heroLeadOf(home.html);
    expect(lead).not.toBe("");
    expect(heroLeadBreakProblems(lead, names)).toEqual([]);
  });

  test(`${label}: the names the lead does name are there, held together`, () => {
    const lead = heroLeadOf(pagesOf(record).find((p) => p.file === "index.html")!.html);
    const named = names.filter((n) => lead.includes(n.replace(/\s+/g, NBSP)));
    expect(named.length).toBeGreaterThan(0);
    // The compact line names the first and last; every other record names them all.
    if (record.slug !== "northshore-garden-works") expect(named).toEqual(names);
  });
}

/* ------------------------------------------------- (b) the check can actually fail */
test("the rule fires on a hero lead that prints a service name with a plain space", () => {
  expect(heroLeadBreakProblems("Haircut · Beard trim · Hot shave · Kids' cut", ["Kids' cut"])).toEqual([
    'the hero lead prints "Kids\' cut" with a plain space — it can wrap inside the name',
  ]);
  // Held with the character or the entity, the rule passes.
  expect(heroLeadBreakProblems(`Haircut · Kids'${NBSP}cut`, ["Kids' cut"])).toEqual([]);
  expect(heroLeadBreakProblems(`Kids'${NBSP}cut`, ["Kids' cut"])).toEqual([]);
  // A name the lead does not name at all (the compact line's middle names) is not a problem.
  expect(heroLeadBreakProblems(`Five services recorded, from Lawn${NBSP}cutting${NBSP}and${NBSP}edging to Snow${NBSP}clearing.`, [
    "Lawn cutting and edging",
    "Spring and fall clean-up",
    "Snow clearing",
  ])).toEqual([]);
});

test("heroLeadOf reads the lead out of the home page, entities decoded", () => {
  expect(heroLeadOf('<p class="hero-lead">Haircut · Kids&#39; cut</p>')).toBe("Haircut · Kids' cut");
  expect(heroLeadOf('<p class="hero-lead">Kids&nbsp;cut</p>')).toBe(`Kids${NBSP}cut`);
  expect(heroLeadOf("<p>no lead here</p>")).toBe("");
});

/* ------------------------------- (c) an over-long name breaks rather than overflows */
test("both stylesheets let .hero-lead break a name wider than the line", () => {
  const maple = renderCss(profileFor(FIXTURES[0]!), "maple-avenue-barber-shop");
  expect(maple).toMatch(/\.hero-lead\s*\{[^}]*overflow-wrap:\s*break-word/);
  const northshore = northshoreCss();
  expect(northshore).toMatch(/\.hero-lead\s*\{[^}]*overflow-wrap:\s*break-word/);
  // The theme is the one Northshore ships; the maple rule is the base stylesheet.
  expect(northshoreThemeDecision({ slug: "northshore-garden-works", phase: "demo" }).enabled).toBe(true);
});

test("the delivered stress record's 44-character name is held as one run, with the break-word net", () => {
  const stress = FIXTURES[3]!;
  const lead = heroLeadOf(pagesOf(stress).find((p) => p.file === "index.html")!.html);
  const longest = (stress.services ?? []).map((s) => s.name).sort((a, b) => b.length - a.length)[0]!;
  expect(longest.length).toBeGreaterThan(40);
  expect(lead).toContain(longest.replace(/\s+/g, NBSP));
  expect(lead).not.toContain(longest);
  const css = renderCss(profileFor(stress), stress.slug!, { phase: "business" });
  expect(css).toMatch(/\.hero-lead\s*\{[^}]*overflow-wrap:\s*break-word/);
});

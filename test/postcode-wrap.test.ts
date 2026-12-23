#!/usr/bin/env bun
/**
 * A printed postcode never breaks across two lines.
 *
 *   bun test test/postcode-wrap.test.ts
 *
 * The designer's 360px pass (22 Dec 2026) found Northshore's address splitting its postal
 * code across lines — "…Stoney Creek, ON L8G" on one line and "1A1" on the next — on the
 * home page, the about page and the footer. A plain space inside a postcode is a line-break
 * opportunity; the printed address now holds it with a non-breaking space, and
 * `addressLine` itself is untouched because the maps links encode that string.
 *
 * What this pins down:
 *
 *   (a) every rendered page of both demos, and of the delivered test record, prints the
 *       postcode with no plain space in it — the form a browser can wrap at;
 *   (b) the check really fires: a page that prints "L8G 1A1" is reported by name;
 *   (c) the maps link still encodes the unbroken `addressLine`, so the fix did not travel
 *       into the URL.
 *
 * No network, no filesystem writes. Fixtures are fictional.
 */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { addressLine, printedAddressLine } from "../src/demo/addresses.ts";
import { resolveBuildParts } from "../src/demo/build.ts";
import { composePrivacy, profileFor } from "../src/demo/copy.ts";
import { renderPages, type RenderContext, type RenderedPage } from "../src/demo/render.ts";
import type { BusinessRecord } from "../src/demo/types.ts";

const NBSP = "\u00a0";

function recordFrom(path: string): BusinessRecord {
  return JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as BusinessRecord;
}

const FIXTURES = [
  recordFrom("./fixtures/northshore-garden-works.json"),
  recordFrom("./fixtures/maple-avenue-barber-shop.json"),
  { ...recordFrom("./records/business-phase.json"), form_access_key: "test-form-id" },
];

function pagesOf(record: BusinessRecord): RenderedPage[] {
  const slug = record.slug ?? "postcode-fixture";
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
    generatedAt: "2026-12-22T00:00:00.000Z",
  };
  return renderPages(ctx);
}

/** The text a visitor reads: tags dropped, the html entities for a non-breaking space decoded. */
function visibleText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;|&#x0*a0;|&#xA0;/gi, NBSP);
}

/**
 * The rule: any page that prints the postcode at all must print it held together. A plain
 * space inside the postcode is a break opportunity, which is the defect.
 */
function postcodeBreakProblems(pages: RenderedPage[], postcode: string): string[] {
  const pc = postcode.trim();
  if (!pc) return [];
  const held = pc.replace(/\s+/g, NBSP);
  const out: string[] = [];
  for (const p of pages) {
    const text = visibleText(p.html);
    if (text.includes(pc)) {
      out.push(`${p.file} prints "${pc}" with a plain space — the postcode can wrap`);
    } else if (text.includes(pc.slice(0, 3)) && !text.includes(held)) {
      out.push(`${p.file} prints the postcode "${pc}" but not held together with a non-breaking space`);
    }
  }
  return out;
}

/* ------------------------------------------------------------- (a) the rendered pages */
for (const record of FIXTURES) {
  const postcode = record.address!.postcode;
  const label = record.slug ?? record.name;

  test(`${label}: no rendered page breaks the postcode "${postcode}"`, () => {
    const pages = pagesOf(record);
    expect(postcodeBreakProblems(pages, postcode)).toEqual([]);
  });

  test(`${label}: the home, about, contact and footer of every page hold it together`, () => {
    const pages = pagesOf(record);
    const held = postcode.replace(/\s+/g, NBSP);
    // The three places the designer saw the split, plus the footer on the pages that print it.
    for (const file of ["index.html", "about.html", "contact.html"]) {
      const html = pages.find((p) => p.file === file)!.html;
      expect(visibleText(html)).toContain(held);
    }
    const footerPages = pages.filter((p) => p.file !== "privacy.html");
    for (const p of footerPages) {
      expect(visibleText(p.html)).toContain(held);
    }
  });
}

/* ------------------------------------------------- (b) the check can actually fail */
test("the rule fires on a page that prints a postcode with a plain space", () => {
  const doctored: RenderedPage[] = [
    { id: "index", file: "index.html", html: "<footer>15 Dandelion Drive, Stoney Creek, ON L8G 1A1</footer>" },
  ];
  expect(postcodeBreakProblems(doctored, "L8G 1A1")).toEqual([
    'index.html prints "L8G 1A1" with a plain space — the postcode can wrap',
  ]);
  // A split across markup is the same break opportunity and is caught the same way.
  const split: RenderedPage[] = [{ id: "index", file: "index.html", html: "<footer>ON L8G<span> 1A1</span></footer>" }];
  expect(postcodeBreakProblems(split, "L8G 1A1")).toEqual([
    'index.html prints "L8G 1A1" with a plain space — the postcode can wrap',
  ]);
  // Held with either the character or the entity, the rule passes.
  const held: RenderedPage[] = [{ id: "index", file: "index.html", html: `<footer>ON L8G${NBSP}1A1</footer>` }];
  expect(postcodeBreakProblems(held, "L8G 1A1")).toEqual([]);
  const entity: RenderedPage[] = [{ id: "index", file: "index.html", html: "<footer>ON L8G&nbsp;1A1</footer>" }];
  expect(postcodeBreakProblems(entity, "L8G 1A1")).toEqual([]);
});

/* ------------------------------------------- (c) the fix stays out of the maps links */
test("addressLine keeps the plain space, and the maps link still encodes it", () => {
  for (const record of FIXTURES) {
    const postcode = record.address!.postcode;
    expect(addressLine(record)).toContain(postcode);
    expect(printedAddressLine(record)).toBe(addressLine(record).replace(postcode, postcode.replace(/\s+/g, NBSP)));

    const html = pagesOf(record).find((p) => p.file === "contact.html")!.html;
    // The directions link is built from addressLine, which still carries the plain space.
    expect(html).toContain(encodeURIComponent(addressLine(record)));
  }
});

test("printedAddressLine leaves a record with no postcode alone", () => {
  const bare = { ...FIXTURES[0], address: { street: "1 Ladybug Lane", city: "Hamilton", province: "ON", postcode: "" } };
  expect(printedAddressLine(bare)).toBe("1 Ladybug Lane, Hamilton, ON");
  expect(printedAddressLine({ ...FIXTURES[0], address: undefined })).toBe("");
});

#!/usr/bin/env bun
/**
 * Copy pass 2 (22 Dec 2026): a sentence must be true of the page it is printed on.
 *
 *   bun test test/copy-pass-2.test.ts
 *
 * The eight sentences in `ops/brief-demo-copy-pass-2.md` were found on the rendered
 * staged pages. Each test below asserts the new wording on the rendered bundle and
 * refuses the old sentence, so a later edit that types the old one back in fails here.
 * Items 1–6 and 8 are generator strings (both demos and every future client build carry
 * them); item 7 is the Northshore fixture's own `new_client_note`.
 *
 * No file is written and nothing is sent anywhere.
 */
import { expect, test } from "bun:test";

import { resolveBuildParts } from "../src/demo/build.ts";
import { composePrivacy, profileFor } from "../src/demo/copy.ts";
import { renderPages, type RenderContext } from "../src/demo/render.ts";
import type { BusinessRecord } from "../src/demo/types.ts";

const SLUG = "example-barber-shop";
const GENERATED = "2026-12-22T00:00:00.000Z";

/** Render every page of a bundle exactly as the build does. */
function bundle(rec: BusinessRecord) {
  const { form, delivery, copy } = resolveBuildParts(rec, rec.slug ?? SLUG);
  const privacy = composePrivacy(rec, form, delivery);
  const ctx: RenderContext = {
    record: rec,
    copy,
    profile: profileFor(rec),
    form,
    delivery,
    privacy,
    images: [],
    slug: rec.slug ?? SLUG,
    generatedAt: GENERATED,
  };
  return { copy, pages: renderPages(ctx), privacy };
}

async function fixture(file: string): Promise<BusinessRecord> {
  const parsed = JSON.parse(await Bun.file(`${import.meta.dir}/fixtures/${file}`).text()) as BusinessRecord;
  // A literal key keeps these tests about the sentences, not about the gitignored env.
  return { ...parsed, form_access_key: "test-form-id" };
}

const DEMOS = ["maple-avenue-barber-shop.json", "northshore-garden-works.json"] as const;
const html = (pages: { file: string; html: string }[], file: string): string => pages.find((p) => p.file === file)!.html;

/** The paragraphs of one privacy-notice section, as the rendered page prints them. */
function privacySection(page: string, heading: string, next: string): string {
  const start = page.indexOf(`<h2>${heading}</h2>`);
  const end = page.indexOf(`<h2>${next}</h2>`, start);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return page.slice(start, end);
}

/* ------------------------------------- 1. the privacy page's own lead and description */
test("the privacy page's lead and preview name the contact form, not 'this page'", async () => {
  for (const file of DEMOS) {
    const rec = await fixture(file);
    const { pages } = bundle(rec);
    const privacy = html(pages, "privacy.html");
    const lead = "How we handle a message sent through the contact form on this site.";
    expect(privacy).toContain(`<p class="lead">${lead}</p>`);
    // The meta and og descriptions are built from the same sentence (`pageDescription`).
    expect(privacy).toContain(`<meta name="description" content="${lead} An unsolicited design proposal from Site Sourced for ${rec.name}.">`);
    expect(privacy).toContain(`<meta property="og:description" content="${lead} An unsolicited design proposal from Site Sourced for ${rec.name}.">`);
    // The old sentence is gone from every page of the bundle.
    for (const p of pages) expect(p.html).not.toContain("sent from this page");
  }
});

/* ------------------------------------------- 2. "What this page is" sends the reader nowhere */
test("What this page is sends the reader to the contact form, not to the privacy page", async () => {
  for (const file of DEMOS) {
    const rec = await fixture(file);
    const privacy = html(bundle(rec).pages, "privacy.html");
    expect(privacy).toContain("does not receive anything you send through this site&#39;s contact form.");
    expect(privacy).not.toContain("does not receive anything you send from it");
  }
});

/* ------------------------------------------------- 3. Where it goes points at the section */
test("the privacy notice's Where it goes points at the section below, not at the privacy notice", async () => {
  for (const file of DEMOS) {
    const rec = await fixture(file);
    const { pages } = bundle(rec);
    const privacy = html(pages, "privacy.html");
    expect(privacy).toContain(
      "The &quot;How long it is kept&quot; section below says how long, and when it is deleted.",
    );
    expect(privacy).not.toContain("the privacy notice says how long it is kept");
    // The contact page keeps the pointer: there the notice is another page.
    expect(html(pages, "contact.html")).toContain(
      "the privacy notice says how long it is kept and when it is deleted.",
    );
  }
});

/* ------------------------------------- 4. the spam-held message is stated once, and named */
test("the spam-held message is stated once, in How long it is kept, and nobody unnamed acts on it", async () => {
  for (const file of DEMOS) {
    const rec = await fixture(file);
    const privacy = html(bundle(rec).pages, "privacy.html");
    // Once, in the retention section (the provider's own fact).
    expect(privacy.split("under Spam").length - 1).toBe(1);
    const retention = privacySection(privacy, "How long it is kept", "Your choices");
    expect(retention).toContain("it is held under Spam, stays there for up to 30 days");
    // Not repeated in "Your choices", and no unnamed "account holder" anywhere on the page.
    const choices = privacySection(privacy, "Your choices", "Complaints");
    expect(choices).not.toContain("Spam");
    expect(choices).not.toContain("account holder");
    expect(privacy).not.toContain("the account holder");
  }
});

/* ------------------------------------------- 5. the privacy footer names only what it prints */
test("the privacy page's footer attribution names only the name and city it prints", async () => {
  const FULL = "Fictional example business: the name, address, phone number, hours and services on this page";
  const SHORT = "Fictional example business: the name and city on this page";
  for (const file of DEMOS) {
    const rec = await fixture(file);
    const { pages } = bundle(rec);
    const privacy = html(pages, "privacy.html");
    expect(privacy).toContain(SHORT);
    expect(privacy).not.toContain(FULL);
    // The pages that print those details keep the full line.
    expect(html(pages, "index.html")).toContain(FULL);
    expect(html(pages, "contact.html")).toContain(FULL);
  }
});

/* ---------------------------------------- 6. the printed-details heading follows the record */
test("the printed-details heading names only what the record carries", async () => {
  for (const file of DEMOS) {
    const rec = await fixture(file);
    const index = html(bundle(rec).pages, "index.html");
    // Both demos record a phone number and no email address.
    expect(index).toContain("<h2>Phone</h2>");
    expect(index).not.toContain("<h2>Email and phone</h2>");
  }
  const base: BusinessRecord = {
    name: "Example Barber Shop",
    category: "Barber shop",
    source_kind: "fictional",
    form_recipient: "site-sourced-311e0184@ctomail.io",
    form_delivery: "demo",
    form_provider: "formspark",
    form_access_key: "test-form-id",
  };
  const heading = (over: Partial<BusinessRecord>) =>
    resolveBuildParts({ ...base, ...over }, SLUG).copy.fallback.heading;
  expect(heading({ email: "shop@example-barber.ca", phone: "+1 905-555-0142" })).toBe("Email and phone");
  expect(heading({ phone: "+1 905-555-0142" })).toBe("Phone");
  expect(heading({ email: "shop@example-barber.ca" })).toBe("Email");
  expect(heading({})).toBe("Contact details");
});

/* ---------------------------------------------- 7. Northshore's own record sentence agrees */
test("Northshore's new-client note no longer calls the busiest stretch the easiest", async () => {
  const rec = await fixture("northshore-garden-works.json");
  expect(rec.new_client_note).toBe(
    "New clients are easiest to fit in once the spring clean-ups and the first cut of the year are out of the way. Those two stretches are the busiest of the season, so the quieter weeks are the best time to start.",
  );
  expect(rec.new_client_note).not.toContain("easiest to fit in at the start of a season");
  const about = html(bundle(rec).pages, "about.html");
  expect(about).toContain("once the spring clean-ups and the first cut of the year are out of the way");
  expect(about).not.toContain("easiest to fit in at the start of a season");
});

/* ------------------------------------ 8. the fictional hours caveat is true of invented hours */
test("a fictional record's hours caveat is true of invented hours; a listed record keeps the recorded wording", async () => {
  const INVENTED = "The hours on this page are invented for a fictional example business. They are part of the example, not a real schedule.";
  const RECORDED = "Hours as recorded for this business. They can change without notice, so it is worth checking with the business before relying on them.";
  for (const file of DEMOS) {
    const rec = await fixture(file);
    const index = html(bundle(rec).pages, "index.html");
    expect(index).toContain(INVENTED);
    expect(index).not.toContain(RECORDED);
    expect(index).not.toContain("checking with the business");
  }
  const listed = await fixture("red-hill-property-care.json");
  const listedIndex = html(bundle(listed).pages, "index.html");
  expect(listedIndex).toContain(RECORDED);
  expect(listedIndex).not.toContain(INVENTED);
});

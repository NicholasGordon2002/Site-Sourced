#!/usr/bin/env bun
/**
 * The **delivered** phase against the worst-shaped record we have.
 *
 *   bun test test/delivered-stress.test.ts
 *
 * The demonstration phase was measured against `test/fixtures/kettleby-creek-pet-and-garden-shop.json`
 * on 1 Dec (a 34-character name, eight long services, a 90-word about, hours on three days, no
 * email, no booking URL). The delivered phase — the folder a **paying client** receives — was last
 * proved on 30 Sept against the ordinary barbershop record, so the first real client would have
 * been the test case for a record shaped like this one.
 *
 * `test/records/kettleby-creek-pet-and-garden-shop-client.json` is that same content as a client's
 * own site: the form delivers to the business, the record is client-supplied, and the proposal
 * furniture is refused. It lives outside `test/fixtures/` because that directory is the published
 * demonstration set and this record must never become a fifth demo.
 *
 * What this pins, from a real `buildBundle` on disk:
 *
 *   1. the hostile record builds at all as a client's own site, and the folder carries the site
 *      and the client's own README — no `manifest.json`, our own record beside it;
 *   2. none of the demonstration furniture (banner, footer disclaimer, takedown line, `noindex`,
 *      demonstration form notice) reaches a page or the README;
 *   3. the hostile content survives intact: every one of the eight services gets its own contact
 *      page, the name reaches every page, and the recorded hours are printed;
 *   4. the phase is enforced, not assumed: the same record pointed at our own inbox is refused by
 *      name, so this file's green is a check that can go red.
 *
 * The layout half of the same pass — no sideways overflow at 360px and 320px, and the hero's words
 * clear of the phone header — was measured in the browser against this bundle at both widths; it is
 * not reproducible in a unit test and is not claimed here.
 */
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

import { BUILD_RECORD_SUFFIX, buildBundle, internalRecordProblems, readBundleTexts } from "../src/demo/build.ts";
import { GHOST_CONTROLS_VAR } from "../src/demo/ghost-controls.ts";
import { GRAPHICS_VAR } from "../src/demo/graphics-wiring.ts";
import { SERVICE_CARD_ACTION_VAR } from "../src/demo/service-card-action.ts";
import type { BusinessRecord, DeliveredBuildRecord } from "../src/demo/types.ts";

const ROOT = join(import.meta.dir, "..");
/** The record the delivered twin is written from, and the directory its images live in. */
const RECORD = JSON.parse(
  await Bun.file(join(ROOT, "test", "records", "kettleby-creek-pet-and-garden-shop-client.json")).text(),
) as BusinessRecord;
/** The images this record names sit with the demonstration fixtures, so both builds share them. */
const RECORD_DIR = join(ROOT, "test", "fixtures");

/** A test must not need a secret: the form id is a per-client value, and nothing here checks it. */
const DELIVERED: BusinessRecord = { ...RECORD, form_access_key: "test-form-id" };

/** Site Sourced's own test inbox — the address that turns this record back into a demonstration. */
const OUR_INBOX = "site-sourced-311e0184@ctomail.io";

const NAME = RECORD.name;
const SLUG = RECORD.slug!;

/**
 * The three review switches, by the name the build reads.
 *
 * Our normal build shell exports them, so a build here would otherwise write a different record
 * depending on the shell it was started from. This file controls its own environment: each build
 * pins the three off and puts the shell back exactly as it was found.
 */
const REVIEW_SWITCHES = [SERVICE_CARD_ACTION_VAR, GHOST_CONTROLS_VAR, GRAPHICS_VAR] as const;

interface Built {
  dir: string;
  files: string[];
  texts: { file: string; contents: string }[];
  record: DeliveredBuildRecord | null;
}

/** A folder the test owns, removed whatever the test does. */
async function temp<T>(body: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "delivered-stress-"));
  try {
    return await body(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Build a record the way the CLI does, into a folder the test owns. */
async function build(record: BusinessRecord, into: string): Promise<Built> {
  const shell = new Map(REVIEW_SWITCHES.map((name) => [name, process.env[name]]));
  for (const name of REVIEW_SWITCHES) delete process.env[name];
  try {
    const result = await buildBundle(record, {
      outRoot: into,
      cacheDir: join(into, "cache"),
      recordDir: RECORD_DIR,
      noImages: false,
      refresh: false,
      onNote: () => {},
    });
    const files = (await readdir(result.dir, { recursive: true, withFileTypes: true }))
      .filter((e) => e.isFile())
      .map((e) => relative(result.dir, join(e.parentPath ?? result.dir, e.name)))
      .sort();
    const recordPath = join(into, `${SLUG}${BUILD_RECORD_SUFFIX}`);
    const built: DeliveredBuildRecord | null = existsSync(recordPath)
      ? (JSON.parse(await Bun.file(recordPath).text()) as DeliveredBuildRecord)
      : null;
    return { dir: result.dir, files, texts: await readBundleTexts(result.dir), record: built };
  } finally {
    for (const name of REVIEW_SWITCHES) {
      const value = shell.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

let cached: Promise<Built> | null = null;
/** The delivered bundle of the stress record, built once for the whole file. */
const delivered = (): Promise<Built> =>
  (cached ??= temp((dir) => build(DELIVERED, dir).then((b) => ({ ...b, dir: b.dir }))));

/** The pages only: what a visitor receives, without the README or the stylesheet. */
const pages = (b: Built) => b.texts.filter((t) => t.file.endsWith(".html"));
const page = (b: Built, file: string): string => pages(b).find((p) => p.file === file)!.contents;
const readme = (b: Built): string => b.texts.find((t) => t.file === "README.txt")!.contents;

/* ------------------------------------------------------------- what a client actually receives */

test("the hostile record builds as a client's own site, and the folder holds only the site", async () => {
  const b = await delivered();
  // The eight services each get their own contact page: eight, plus contact.html.
  const contactPages = b.files.filter((f) => f === "contact.html" || f.startsWith("contact-"));
  expect(contactPages.length).toBe(9);
  for (const required of ["index.html", "services.html", "about.html", "privacy.html", "README.txt", "styles.css", "site.js"]) {
    expect(b.files).toContain(required);
  }
  // A client's folder carries the site and the client's own README, nothing of ours: a
  // demonstration keeps `manifest.json` inside its folder, and that file must not be here.
  expect(b.files).not.toContain("manifest.json");
  expect(internalRecordProblems({ mode: "business", carried: b.texts })).toEqual([]);
  // Our own record of the build lives beside the folder, never inside it.
  expect(b.record).not.toBeNull();
  expect(b.record!.phase).toBe("business");
  expect(b.record!.slug).toBe(SLUG);
  expect([...b.record!.files].sort()).toEqual(b.files);
});

test("no demonstration furniture reaches a page or the README", async () => {
  const b = await delivered();
  for (const p of pages(b)) {
    expect(`${p.file}: ${/proposal-banner/.test(p.contents) ? "carries the proposal banner element" : "clean"}`).toBe(
      `${p.file}: clean`,
    );
    expect(`${p.file}: ${/name="robots"[^>]*noindex/i.test(p.contents) ? "carries a noindex marker" : "clean"}`).toBe(
      `${p.file}: clean`,
    );
    expect(`${p.file}: ${/take it down/i.test(p.contents) ? "carries the takedown promise" : "clean"}`).toBe(
      `${p.file}: clean`,
    );
    // The form notice is the client's own: a visitor's message reaches the business, not us.
    if (p.file === "contact.html") {
      expect(p.contents).toContain("This form sends your message to Kettleby Creek Pet and Garden Shop");
      expect(p.contents).not.toContain("demonstration");
    }
  }
  const text = readme(b);
  expect(text).not.toContain("DEMONSTRATION — not the business's website");
  expect(text).not.toContain("demonstration");
  // The README the client reads names their own address as where notifications go.
  expect(text).toContain(RECORD.email!);
});

test("the hostile content survives the build, service by service", async () => {
  const b = await delivered();
  // The 34-character name reaches every page's title, not a truncated or escaped stand-in.
  for (const p of pages(b)) {
    expect(`${p.file}: ${/<title>[^<]*Kettleby Creek Pet and Garden Shop/.test(p.contents) ? "named" : "unnamed"}`).toBe(
      `${p.file}: named`,
    );
  }
  // Every recorded service is a card of its own, and has a contact page with that service
  // already chosen in the form — the eight-service record is not collapsed to a shorter list.
  const servicesHtml = page(b, "services.html");
  for (const svc of RECORD.services!) {
    expect(`${svc.name}: ${servicesHtml.includes(`<h2>${svc.name}</h2>`) ? "carded" : "missing"}`).toBe(
      `${svc.name}: carded`,
    );
    const slug = svc.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const html = page(b, `contact-${slug}.html`);
    expect(`${svc.name}: ${/<option[^>]*selected/.test(html) ? "pre-chosen" : "not chosen"}`).toBe(
      `${svc.name}: pre-chosen`,
    );
  }
  // Hours on three days, as recorded, and the 90-word about.
  const about = page(b, "about.html");
  expect(about).toContain("Wed–Thu");
  expect(about).toContain("Sat");
  expect(about).toContain("a shop cat named Bramble");
  // No booking URL in the record: no page may claim an appointment can be booked.
  for (const p of pages(b)) {
    expect(`${p.file}: ${/\bBook Now\b/i.test(p.contents) ? "claims a booking" : "clean"}`).toBe(`${p.file}: clean`);
  }
});

/* --------------------------------------------------------- the phase is enforced, not assumed */

test("the same record pointed at our own inbox is refused, by name", async () => {
  await temp(async (tmp) => {
    const failure = await build(
      // A record that says it delivers to the business while the endpoint sends to us.
      { ...DELIVERED, form_recipient: OUR_INBOX },
      tmp,
    ).then(
      () => "",
      (err: Error) => err.message,
    );
    expect(failure).toContain('"form_delivery": "business"');
    expect(failure).toContain("delivers to the other");
    // A refused build leaves no half-written bundle, and no record beside it.
    expect(existsSync(join(tmp, SLUG))).toBe(false);
    expect(existsSync(join(tmp, `${SLUG}${BUILD_RECORD_SUFFIX}`))).toBe(false);
  });
});

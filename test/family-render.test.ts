#!/usr/bin/env bun
/**
 * The family rendering layer — what each family's build actually renders, and the
 * checks that keep it honest (`/home/team/shared/WORKFLOW.md` rule 6; the family core's
 * own tests live in `family.test.ts`).
 *
 *   bun test test/family-render.test.ts
 *
 * Nine things, each one a way the layer could quietly start lying:
 *
 *   1. the form asks exactly the fields this family's set carries, and a field the
 *      record cannot support does not appear — the omission and its reason are recorded;
 *   2. the preferred-days control offers only days a `hours` row states as open, a
 *      `"Closed"` row contributes none, and with no days at all the group does not exist;
 *   3. a service card is ONE link covering the whole card, with nothing interactive
 *      nested inside it, whose visible action line is named after its recorded service,
 *      which is at least 44px and given a focus ring of its own (both read from the
 *      stylesheet), and which points at the page built for that service — and every
 *      clause of that check can fail;
 *   4. Family B's three steps are derived from the delivery mode — on a demo page nobody
 *      at the business reads the message, so "they contact you" is not said — and
 *      Family A carries no such block;
 *   5. the extras card is the record's own facts, and `Walk-ins welcome.` only where the
 *      record carries `accepts_walk_ins: true`;
 *   6. the submit button prints the label the family resolved;
 *   7. the pages are the sections this family's order table names, in that order;
 *   8. every refusal above has a positive control (the honest page still builds);
 *   9. the frozen strings are untouched by any of it.
 *
 * No network. Only the four fictional fixtures are read from disk.
 */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { complianceChecks, resolveBuildParts } from "../src/demo/build.ts";
import { composeCopy, composePrivacy, familyFields, profileFor, UI } from "../src/demo/copy.ts";
import { resolveDelivery } from "../src/demo/delivery.ts";
import { extrasLines, SECTION_ORDER, inquirySteps, serviceCardProblems, type ServiceCardShape } from "../src/demo/family-render.ts";
import { serviceActionLabel } from "../src/demo/family.ts";
import { resolveForm } from "../src/demo/forms.ts";
import { renderCss, renderPages, servicePageFile, type RenderContext, type RenderedPage } from "../src/demo/render.ts";
import {
  SERVICE_CARD_ACTION_NESTED_CARD_CLASS,
  type ServiceCardActionDecision,
} from "../src/demo/service-card-action.ts";
import type { BusinessRecord, ManifestImage } from "../src/demo/types.ts";

const SLUG = "family-render-test";
const NO_IMAGES: ManifestImage[] = [];
const FIXTURES = join(import.meta.dir, "fixtures");

/** A record shaped like a real prospect's, in demonstration delivery. */
function record(overrides: Partial<BusinessRecord> & { name: string; category: string }): BusinessRecord {
  return {
    source_kind: "public-listings",
    email: "shop@example-barber.ca",
    form_recipient: "site-sourced-311e0184@ctomail.io",
    form_delivery: "demo",
    form_provider: "formspark",
    form_access_key: "test-form-id",
    ...overrides,
  };
}

const SERVICES = [{ name: "Haircut" }, { name: "Kids' cut" }];
const BARBER = record({
  name: "Example Barber Shop",
  category: "Barber shop",
  phone: "+1 905-555-0142",
  services: SERVICES,
  hours: [
    { days: "Mon–Fri", hours: "9:00 am – 6:00 pm" },
    { days: "Sun", hours: "Closed" },
    { days: "By appointment", hours: "varies" },
  ],
});
const GARDENER = record({
  name: "Example Garden Works",
  category: "Landscaping",
  phone: "+1 905-555-0177",
  services: [{ name: "Spring cleanup" }, { name: "Hedge trimming" }],
  hours: [{ days: "Mon–Fri", hours: "7:30 am – 5:00 pm" }],
});

interface Rendered {
  record: BusinessRecord;
  pages: RenderedPage[];
  ctx: RenderContext;
}

/** Render the five pages for a record exactly as the build does. */
function render(rec: BusinessRecord): Rendered {
  const { form: form, delivery: delivery, copy: copy } = resolveBuildParts(rec, SLUG);
  const ctx: RenderContext = {
    record: rec,
    copy,
    profile: profileFor(rec),
    form,
    delivery,
    privacy: composePrivacy(rec, form, delivery),
    images: NO_IMAGES,
    slug: SLUG,
    generatedAt: "2026-10-04T00:00:00.000Z",
  };
  return { record: rec, pages: renderPages(ctx), ctx };
}

const page = (rendered: Rendered, file: string): string => rendered.pages.find((p) => p.file === file)!.html;

/** The build's own self-check, over the pages as rendered (or as doctored). */
function checks(rendered: Rendered, overrides: RenderedPage[] = rendered.pages): string[] {
  return complianceChecks({
    pages: overrides,
    record: rendered.record,
    copy: rendered.ctx.copy,
    form: rendered.ctx.form,
    delivery: rendered.ctx.delivery,
    images: NO_IMAGES,
    privacy: rendered.ctx.privacy,
  });
}

/** One page with a string swapped or injected — the smallest simulation of a typo. */
function doctored(rendered: Rendered, file: string, from: string, to: string): RenderedPage[] {
  return rendered.pages.map((p) => (p.file === file ? { ...p, html: p.html.replace(from, to) } : p));
}

function fixture(name: string): BusinessRecord {
  return JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), "utf8")) as BusinessRecord;
}

/* ---------------------------------------------- 1. the fields each family's form asks */

test("an appointment form asks the appointment questions, in two field sets", () => {
  const barber = render(BARBER);
  const contact = page(barber, "contact.html");
  // Your details, then the request itself (design spec §2).
  expect(contact).toContain("Your details");
  expect(contact).toContain("The appointment");
  // The phone is required here and the email is not — the opposite of Family B.
  expect(contact).toMatch(/id="cf-phone"[^>]*required/);
  expect(contact).not.toMatch(/id="cf-email"[^>]*required/);
  // The record lists services, so the select offers them and nothing else.
  expect(contact).toContain("<select ");
  expect(contact).toContain('<option value="Haircut"');
  expect(contact).toContain('<option value="Kids&#39; cut"');
  // The recorded options come from the record, so they are in its words.
  expect(contact).toContain("Preferred day(s)");
  expect(contact).toContain("Preferred time");
  // Family A's own question: how long since the last one (a clinical record asks it).
  expect(checks(barber)).toEqual([]);
});

test("an inquiry form asks the job questions, and only the ones the record supports", () => {
  const gardener = render(GARDENER);
  const contact = page(gardener, "contact.html");
  expect(contact).toContain("About the job");
  expect(contact).toMatch(/id="cf-email"[^>]*required/);
  expect(contact).not.toMatch(/id="cf-phone"[^>]*required/);
  expect(contact).toContain("Type of job");
  expect(contact).toContain("Describe what you need");
  expect(contact).toContain("How soon?");
  // Landscaping is a site-work category, so the location question is asked.
  expect(contact).toContain("Where is the job?");
  // ...and the appointment questions are not.
  expect(contact).not.toContain("Preferred time");
  expect(checks(gardener)).toEqual([]);
});

test("a field the record cannot support does not appear, and the omission is recorded", () => {
  const noServices = record({ name: "Example Barbers", category: "Barber shop", hours: [{ days: "Mon", hours: "9 am – 5 pm" }] });
  const fields = familyFields(noServices);
  const contact = page(render(noServices), "contact.html");

  expect(fields.omitted.map((o) => o.field)).toContain(UI.fieldService);
  expect(fields.omitted.map((o) => o.why).join(" ")).toContain("a gap is never filled with generic copy");
  expect(contact).not.toContain(UI.fieldService);
  expect(contact).not.toContain("<select ");
  // A gap is not filled with a generic extras line either.
  expect(page(render(noServices), "about.html")).not.toContain('class="extras-item"');
});

/* ---------------------------------------------------- 2. the preferred-days control */

test("preferred days come only from the days a hours row states as open", () => {
  const fields = familyFields(BARBER);
  expect(fields.preferredDays.days).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri"]);
  // The negative half is the one that matters: "Closed" and an unreadable rule
  // contribute nothing, and each is accounted for in the recorded basis.
  expect(fields.preferredDays.basis).toContain('"Sun" (Closed) contributes no days');
  expect(fields.preferredDays.basis).toContain('"By appointment" (varies) is a rule we cannot read');
  const contact = page(render(BARBER), "contact.html");
  expect(contact).toContain('name="days" value="Sat"'.replace("Sat", "Mon"));
  expect(contact).not.toContain('name="days" value="Sun"');
});

test("with no day stated as open, the group does not exist — legend included", () => {
  const closed = record({ name: "Example Barbers", category: "Barber shop", hours: [{ days: "Mon–Sun", hours: "Closed" }] });
  const contact = page(render(closed), "contact.html");
  expect(contact).not.toContain('name="days"');
  expect(contact).not.toContain(UI.fieldPreferredDays);
  expect(familyFields(closed).preferredDays.days).toEqual([]);

  // ...and a chip for a day no row states as open is refused by name.
  const injected = doctored(render(BARBER), "contact.html", '<p class="form-actions">', '<input type="checkbox" name="days" value="Sun"><p class="form-actions">');
  expect(checks(render(BARBER), injected).join("\n")).toContain('offers "Sun", which no recorded hours row states as open');
});

/* --------------------------------------------------------- 3. the service-card action */
/** The `<li>` block holding one service card, exactly as the page renders it. */
function card(rendered: Rendered, file: string, service: string): string {
  const list = /<ul class="services">([\s\S]*?)<\/ul>/.exec(page(rendered, file))?.[1] ?? "";
  const found = list
    .split(/<li\b[^>]*>/)
    .slice(1)
    .map((chunk) => chunk.slice(0, chunk.indexOf("</li>")))
    .find((html) => new RegExp(`<h[1-6]>${service}</h[1-6]>`).test(html) || html.includes(`>${service}</h`));
  expect(found).toBeTruthy();
  return found!;
}
/** The stylesheet a bundle really ships, so the 44px clause is read, not asserted. */
const REAL_CSS = renderCss(profileFor(BARBER), SLUG);
/** `serviceCardProblems` itself, over these pages, with a stylesheet of our choosing. */
function cardProblems(rendered: Rendered, pages = rendered.pages, css = REAL_CSS): string[] {
  return serviceCardProblems({
    pages,
    record: rendered.record,
    family: rendered.ctx.copy.conversion.family,
    pageForService: servicePageFile,
    css,
  });
}
/** One page with several strings swapped — the smallest simulation of a wrong file. */
function doctoredMany(rendered: Rendered, file: string, swaps: [string, string][]): RenderedPage[] {
  return rendered.pages.map((p) => {
    if (p.file !== file) return p;
    let html = p.html;
    for (const [from, to] of swaps) html = html.replace(from, to);
    return { ...p, html };
  });
}

test("a service card is ONE link covering the whole card, with nothing interactive inside it", () => {
  const barber = render(BARBER);
  const first = card(barber, "services.html", "Haircut");
  const servicesPage = page(barber, "services.html");
  // The card and the link are the same thing: the heading, the note and the action line
  // all sit inside the one <a>, and the list item holds nothing beside it.
  expect(servicesPage).toContain(
    '<li>\n            <a class="card service-tile" href="contact-haircut.html#form"><h2>Haircut</h2>',
  );
  expect(first.trim()).toMatch(/^<a class="card service-tile" href="contact-haircut\.html#form">[\s\S]*<\/a>$/);
  expect((first.match(/<a\b/g) ?? []).length).toBe(1);
  // No nested interactive element of any kind, so the tab stop is the card itself.
  expect(first).not.toMatch(/<(button|input|select|textarea|details|summary|iframe|object|embed)\b/i);
  expect(first).not.toContain("tabindex");
  expect(first).not.toContain("aria-label");
  // The action line is text inside the link — the words the rejected nested button
  // carried, kept because they are what makes the target honest.
  expect(first).toContain('<p class="service-action">Request Haircut</p>');
  expect(first).not.toContain('<a class="button"');
  expect(first).not.toContain("service-card");
  // The words are the family's own (`family.ts`), applied to the recorded name — which is
  // how a visitor who taps "Request Hot shave" lands on a form that says "Hot shave".
  expect(serviceActionLabel("appointment", "Haircut")).toBe("Request Haircut");
  expect(serviceActionLabel("inquiry", "Haircut")).toBe("Ask about Haircut");
  const gardener = render(GARDENER);
  expect(card(gardener, "services.html", "Spring cleanup")).toContain(
    '<p class="service-action">Ask about Spring cleanup</p>',
  );
  // Family B may ask about the job; it may never promise a price.
  expect(page(gardener, "services.html")).not.toContain("Get a quote");
  // The honest pages pass every clause, including 44px and the focus ring, on the
  // stylesheet the bundle really ships.
  expect(checks(barber)).toEqual([]);
  expect(cardProblems(barber)).toEqual([]);
  expect(cardProblems(gardener)).toEqual([]);
  // A keyboard visitor can see which card they are on: the ring is the card's own.
  expect(REAL_CSS).toContain(".services .service-tile:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }");
});

test("every clause of the service-card check can fail, and says what broke", () => {
  const barber = render(BARBER);
  const broken = (from: string, to: string) => cardProblems(barber, doctored(barber, "services.html", from, to)).join(" | ");

  const CARD = '<a class="card service-tile" href="contact-haircut.html#form">';
  // 1. the card is exactly one link, and nothing interactive is nested inside it — the
  //    clause the owner asked for in one sentence.
  expect(broken(CARD, '<a href="#top">Back to top</a>' + CARD)).toContain("carries 2 links, not one");
  expect(broken(CARD, CARD + '<a class="button" href="contact-beard-trim.html#form">Request Beard trim</a>')).toContain(
    "nests an interactive element (<a>) inside its own link",
  );
  expect(broken(CARD, CARD + '<button class="button">Request Haircut</button>')).toContain(
    "nests an interactive element (<button>) inside its own link",
  );
  expect(broken(CARD, CARD + '<input type="text" name="x">')).toContain("nests an interactive element (<input>)");
  expect(broken(CARD, CARD + '<select name="y"></select>')).toContain("nests an interactive element (<select>)");
  expect(broken(CARD, CARD + '<details><summary>More</summary>ok</details>')).toContain(
    "nests an interactive element (<details>, <summary>)",
  );
  expect(broken(CARD, CARD + '<span tabindex="0">More</span>')).toContain("puts a tabindex inside its own link");
  // 2. the link is the whole card, so nothing of the card may sit beside it.
  expect(broken(CARD + "<h2>Haircut</h2>", "<h2>Haircut</h2>" + CARD)).toContain(
    "the card carries content outside its own link",
  );
  expect(broken(CARD + "<h2>Haircut</h2>", "<h2>Haircut</h2>" + CARD)).toContain("sits outside its link");
  // The hole the gate's script-only check left open: an inline handler on the card.
  expect(broken(CARD, '<a class="card service-tile" onclick="book()" href="contact-haircut.html#form">')).toContain(
    "carries an inline event handler (onclick)",
  );
  // 3. the heading is the record's own name, at the level its page uses.
  expect(broken("<h2>Haircut</h2>", "<h2>Haircut and beard</h2>")).toContain("which the record does not list as a service");
  expect(broken("<h2>Haircut</h2>", "<h3>Haircut</h3>")).toContain("this page's service names are <h2>");
  // 4. the action line is the family's label for that same recorded name — as text.
  expect(broken('<p class="service-action">Request Haircut</p>', '<p class="service-action">Request this</p>')).toContain(
    'the card\'s action line reads "Request this" while the appointment family\'s label for "Haircut" is "Request Haircut"',
  );
  expect(broken('<p class="service-action">Request Haircut</p>', "")).toContain("carries no action line");
  expect(broken(CARD, '<a class="card service-tile" aria-label="Request" href="contact-haircut.html#form">')).toContain(
    "carries an aria-label",
  );
  // 5. the destination is the page built for that service, carries #form, and has the
  //    service chosen there.
  expect(broken('href="contact-haircut.html#form"', 'href="contact-kids-cut.html#form"')).toContain(
    "the page built for that recorded service is contact-haircut.html",
  );
  expect(broken('href="contact-haircut.html#form"', 'href="contact-fade.html#form"')).toContain("which this bundle does not contain");
  expect(broken('href="contact-haircut.html#form"', 'href="contact-haircut.html"')).toContain('with "no fragment", not "#form"');
  expect(cardProblems(barber, doctored(barber, "contact-haircut.html", '<option value="Haircut" selected>', '<option value="Haircut">')).join(" | ")).toContain(
    "carries 0 options marked selected, not one",
  );
  expect(
    cardProblems(
      barber,
      doctoredMany(barber, "contact-haircut.html", [
        ['<option value="Haircut" selected>', '<option value="Haircut">'],
        ['<option value="Kids&#39; cut">', '<option value="Kids&#39; cut" selected>'],
      ]),
    ).join(" | "),
  ).toContain('chosen while the card that links here carries "Haircut"');
  // 6. the whole card is a target of 44px or more, per the stylesheet the bundle ships.
  expect(cardProblems(barber, barber.pages, ".service-tile { min-height: 1rem; }").join(" | ")).toContain(
    "the whole-card target (class=\"card service-tile\") is at most 16px tall",
  );
  expect(cardProblems(barber, barber.pages, ".service-action { padding: 0; }").join(" | ")).toContain(
    "given no min-height by any rule naming its own classes",
  );
  // 7. the card, not the site at large, carries the focus ring of a keyboard visitor.
  const RING = ".services .service-tile:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }";
  const SIZED = ".services .service-tile { min-height: 2.75rem; }\n";
  expect(cardProblems(barber, barber.pages, SIZED + RING)).toEqual([]);
  expect(cardProblems(barber, barber.pages, SIZED).join(" | ")).toContain(
    "no rule naming the card's own classes (class=\"card service-tile\") matches :focus or :focus-visible",
  );
  expect(cardProblems(barber, barber.pages, SIZED + ".services .service-tile:focus-visible { outline: none; }").join(" | ")).toContain(
    "is 0px, which is not a ring a visitor can see",
  );
  expect(cardProblems(barber, barber.pages, SIZED + ".services .service-tile:focus-visible { outline: 1px solid var(--accent); }").join(" | ")).toContain(
    "is 1px, which is not a ring a visitor can see",
  );
  // 8. a card that carries a booking word is refused by the family's own guard.
  expect(broken('<p class="service-action">Request Haircut</p>', '<p class="service-action">Book now</p>')).toContain(
    "a page in the appointment family",
  );
  // A per-service page nothing links to, and a card that links nowhere, both fail.
  const stripped = barber.pages.map((p) =>
    p.file === "services.html" || p.file === "index.html"
      ? { ...p, html: p.html.replace(/<a class="card service-tile" href="contact-haircut\.html#form">[\s\S]*?<\/a>/, "") }
      : p,
  );
  const noCard = cardProblems(barber, stripped).join(" | ");
  expect(noCard).toContain("carries 0 links, not one");
  expect(noCard).toContain("contact-haircut.html: nothing links to this page");
  // A page that starts rendering the service list must declare its cards' heading level.
  const renamed = barber.pages.map((p) => (p.file === "services.html" ? { ...p, file: "offerings.html" } : p));
  expect(cardProblems(barber, renamed).join(" | ")).toContain("renders the service list at a heading level this check does not know");
});
/* ------------------------------- 3b. the nested-CTA card shape (owner, 10 Oct 2026) */
/**
 * The same clauses, read the other way round. The shape is **passed in** — the decision
 * below is handed to the renderer and to the check, exactly as `build.ts` hands it — so this
 * test proves two things at once: each nested clause can fail, and a build that renders one
 * shape cannot be checked against the other shape's clauses. The nested shape's page-level
 * clauses (a page that renders a list without the cards, a page that wears them without a
 * list, one card per recorded service) live with the switch that turns the shape on, in
 * `service-card-action.test.ts`.
 */
test("the nested-CTA shape's clauses can fail too, and the shape is passed in rather than inferred", () => {
  const SHAPE: ServiceCardShape = "nested-cta";
  const base = render(BARBER);
  const decision: ServiceCardActionDecision = {
    enabled: true,
    shape: SHAPE,
    raw: "nested",
    unrecognised: null,
    page: "services.html",
    basis: "test",
  };
  const nested: Rendered = { ...base, pages: renderPages({ ...base.ctx, serviceCardAction: decision }) };
  const CSS = renderCss(profileFor(BARBER), SLUG, { serviceCardAction: SHAPE });
  const problems = (pages = nested.pages, css = CSS) =>
    serviceCardProblems({
      pages,
      record: nested.record,
      family: "appointment",
      pageForService: servicePageFile,
      css,
      cardShape: SHAPE,
    });
  const every = (file: string, from: string | RegExp, to: string): RenderedPage[] =>
    nested.pages.map((p) => (p.file === file ? { ...p, html: p.html.replaceAll(from, to) } : p));
  const CTA = `<a class="service-cta" href="contact-haircut.html#form">Request Haircut</a>`;

  // The honest page renders the shape on both pages that list services, and passes every
  // clause — measured on the CTA, not on the card.
  expect(nested.pages.filter((p) => p.html.includes(SERVICE_CARD_ACTION_NESTED_CARD_CLASS)).map((p) => p.file).sort()).toEqual([
    "index.html",
    "services.html",
  ]);
  expect(problems()).toEqual([]);

  // 1. exactly one control, and it is the anchor at the card's foot.
  const ctaless = every("services.html", CTA, `<span class="service-cta">Request Haircut</span>`);
  expect(problems(ctaless).join(" | ")).toContain("carries 0 links, not one");
  // A second link on the card, and any other control beside the CTA, are refused.
  const twoLinks = every("services.html", CTA, `${CTA}<a href="contact.html#form">More</a>`);
  expect(problems(twoLinks).join(" | ")).toContain("carries 2 links, not one");
  const secondControl = every("services.html", "</a></div>", "</a><button>Book</button></div>");
  expect(problems(secondControl).join(" | ")).toContain("with a CTA at its foot also carries <button>");
  const notAtFoot = every("services.html", "</a></div>", "</a><p>Extra</p></div>");
  expect(problems(notAtFoot).join(" | ")).toContain("the CTA is not the card's foot");
  const bodyless = every("services.html", `<div class="service-tile-body"><h2>Haircut</h2></div>`, "");
  expect(problems(bodyless).join(" | ")).toContain("carries no body of its own");
  // 2. the body is inert text: a heading that moves inside the anchor makes the anchor the
  //    card again, which is the shape this variant replaces.
  const wrapped = every("services.html", CTA, `<a class="service-cta" href="contact-haircut.html#form"><h2>Haircut</h2>${CTA}</a>`);
  expect(problems(wrapped).join(" | ")).toContain("sits inside the CTA");
  // ...and a control inside an anchor is what that shape would look like: refused by name.
  expect(problems(wrapped).join(" | ")).toContain("nests an interactive element (<a>) inside its own link");
  // 3 and 4. the words are the family's own, and the destination is derived from the name.
  const typed = every("services.html", ">Request Haircut</a>", ">Book Now</a>");
  expect(problems(typed).join(" | ")).toContain(
    'the card\'s CTA reads "Book Now" while the appointment family\'s label for "Haircut" is "Request Haircut"',
  );
  const wrongWay = every("services.html", CTA, `<a class="service-cta" href="contact-kids-cut.html#form">Request Haircut</a>`);
  expect(problems(wrongWay).join(" | ")).toContain("the page built for that recorded service is contact-haircut.html");
  // 6 and 7. the CTA, not the card, is the target — its own 44px floor and its own ring.
  expect(problems(nested.pages, `${CSS}\n.service-cta { min-height: 1rem; }\n`).join(" | ")).toContain(
    'the card\'s CTA (the card\'s only control) (class="service-cta") is at most 16px tall',
  );
  expect(
    problems(nested.pages, `${CSS}\n.services .service-tile--cta .service-cta:focus-visible { outline: none; }\n`).join(" | "),
  ).toContain('the focus ring the stylesheet gives the CTA (class="service-cta") is 0px');
  // The shape is passed in, never inferred: the same pages read as the whole-card shape —
  // which is what a check that sniffed the markup would do — are refused outright.
  expect(
    serviceCardProblems({
      pages: nested.pages,
      record: nested.record,
      family: "appointment",
      pageForService: servicePageFile,
      css: CSS,
    }).length,
  ).toBeGreaterThan(0);
});

test("a card's destination has the card's service chosen, and no JavaScript takes part", () => {
  const rendered = render(BARBER);
  const mine = page(rendered, "contact-kids-cut.html");
  expect(mine).toContain('<option value="Kids&#39; cut" selected>');
  expect(mine).toContain("contact-form");
  expect(mine).toContain("<title>Contact: Kids&#39; cut");
  // Every page that carries the form loads the bundle's one script, and nothing else does.
  const formPages = rendered.pages.filter((p) => p.html.includes("contact-form"));
  expect(formPages.map((p) => p.file).sort()).toEqual(["contact-haircut.html", "contact-kids-cut.html", "contact.html"]);
  for (const page of rendered.pages) expect(page.html.includes("site.js")).toBe(page.html.includes("contact-form"));
  // The plain contact page keeps its own honest default — the answer that asks nothing.
  expect(page(rendered, "contact.html")).toContain('<option value="Not sure" selected>');
});

test("the plain contact page's service select marks one honest default, and zero is refused", () => {
  // Family B's plain contact page must not open showing the first recorded service as
  // chosen — that would put a service in front of a visitor who has not named a job.
  const gardener = render(GARDENER);
  const contact = page(gardener, "contact.html");
  expect(contact).toContain('<option value="Something else" selected>');
  const select = /<select[^>]*\bname="service"[\s\S]*?<\/select>/.exec(contact)?.[0] ?? "";
  expect([...select.matchAll(/<option value="([^"]*)"\s+selected>/g)].map((m) => m[1])).toEqual(["Something else"]);
  expect(checks(gardener)).toEqual([]);

  // A Family B contact.html with nothing marked selected is refused by name: the browser
  // would show "Spring cleanup" as though the visitor had chosen it.
  const zero = doctored(gardener, "contact.html", '<option value="Something else" selected>', '<option value="Something else">');
  expect(checks(gardener, zero).join(" | ")).toContain(
    "contact.html: its service select carries 0 options marked selected",
  );

  // ...and a plain contact page that opens with a recorded service chosen is refused too.
  const wrong = doctoredMany(gardener, "contact.html", [
    ['<option value="Something else" selected>', '<option value="Something else">'],
    ['<option value="Spring cleanup">', '<option value="Spring cleanup" selected>'],
  ]);
  expect(checks(gardener, wrong).join(" | ")).toContain(
    'contact.html: its service select has "Spring cleanup" chosen while the plain contact page\'s honest default for the inquiry family is "Something else"',
  );

  // Family A's plain contact page still marks its own honest default.
  const barber = render(BARBER);
  expect(checks(barber)).toEqual([]);
});

/* --------------------------------------------------------------- 4. the inquiry steps */

test("Family B's steps are derived from the delivery mode: nobody at the business reads a demo", () => {
  const demo = render(GARDENER); // the fixture recipient is our own inbox -> demo mode
  expect(demo.ctx.delivery.mode).toBe("demo");
  const index = page(demo, "index.html");
  expect(index).toContain('id="how"');
  expect(index).toContain("How an inquiry works");
  expect(demo.ctx.copy.steps).toEqual(["Describe the job", "Site Sourced receives this demonstration message", "Site Sourced replies to you"]);
  for (const step of demo.ctx.copy.steps) expect(index).toContain(step);
  // The block sits between the recorded services and the hours.
  expect(index.indexOf('id="services"')).toBeLessThan(index.indexOf('id="how"'));
  expect(index.indexOf('id="how"')).toBeLessThan(index.indexOf('id="hours"'));

  // A page in the business phase says the business receives it and answers it.
  const client = record({
    ...GARDENER,
    email: "garden@example-garden.ca",
    form_recipient: "garden@example-garden.ca",
    form_delivery: "business",
  });
  expect(inquirySteps("business", { business: GARDENER.name, us: "Site Sourced" })).toEqual([
    "Describe the job",
    "The business gets your message",
    "They contact you",
  ]);
  expect(render(client).ctx.delivery.mode).toBe("business");
});

test("an appointment page carries no such block, and one injected into it is refused", () => {
  const barber = render(BARBER);
  expect(page(barber, "index.html")).not.toContain('class="steps"');
  expect(barber.ctx.copy.steps).toEqual([]);
  const injected = doctored(barber, "index.html", 'id="services"', 'id="services"');
  expect(checks(barber, injected)).toEqual([]);
  const withSteps = doctored(barber, "index.html", "</main>", '<ol class="steps"><li>x</li></ol></main>');
  expect(checks(barber, withSteps).join("\n")).toContain("belongs to the inquiry family only");
});

/* ------------------------------------------------------------------ 5. the extras card */

test("the extras card prints the record's own facts, and the one boolean as it was approved", () => {
  const withExtras = record({
    ...BARBER,
    service_area: "Hamilton and the surrounding area",
    accepts_walk_ins: true,
    pricing_note: "Cuts are priced by length.",
  });
  const lines = extrasLines({ record: withExtras, profileKey: "salon", labels: UI });
  expect(lines.map((l) => l.value)).toEqual([
    "Hamilton and the surrounding area",
    "Cuts are priced by length.",
    "Walk-ins welcome.",
  ]);
  expect(lines.map((l) => l.source)).toEqual(["verbatim", "verbatim", "boolean-derived"]);
  const about = page(render(withExtras), "about.html");
  expect(about).toContain("Good to know");
  expect(about).toContain("Walk-ins welcome.");

  // false and absent both print nothing at all.
  expect(extrasLines({ record: record({ ...BARBER, accepts_walk_ins: false }), profileKey: "salon", labels: UI })).toEqual([]);
  expect(page(render(BARBER), "about.html")).not.toContain('class="extras-item"');

  // ...and a page printing the line without the record's own assertion is refused.
  const lying = doctored(render(BARBER), "about.html", "</main>", '<p class="extras-item">Walk-ins welcome.</p></main>');
  expect(checks(render(BARBER), lying).join("\n")).toContain("does not carry accepts_walk_ins: true");
});

/* ------------------------------------------------------------------ 6. the submit label */

test("the submit button prints the family's own call to action", () => {
  const barber = render(BARBER);
  expect(page(barber, "contact.html")).toContain('<button class="button" type="submit">Request an appointment</button>');
  expect(page(barber, "index.html")).toContain(">Request an appointment<");
  expect(page(render(GARDENER), "contact.html")).toContain('type="submit">Ask for a quote</button>');

  // Our own fictional fixture: the neutral call to action, and the plain submit label.
  const maple = fixture("maple-avenue-barber-shop");
  const simple = render(maple);
  expect(simple.ctx.copy.contactLabel.source).toBe("fictional fixture");
  expect(page(simple, "contact.html")).toContain('type="submit">Send message</button>');
  expect(page(simple, "index.html")).toContain(">Contact Us<");

  // A page whose button says something else fails, naming the file and the label.
  const doctoredLabel = doctored(barber, "contact.html", ">Request an appointment<", ">Book Now<");
  const problems = checks(barber, doctoredLabel).join("\n");
  expect(problems).toContain("the submit button prints");
  expect(problems).toContain("Request an appointment");
});

/* ------------------------------------------------------------------- 7. section order */

test("each page carries the sections its family's order table names", () => {
  expect(SECTION_ORDER.appointment.index).toEqual(["hero", "about-short", "services", "hours", "cta"]);
  expect(SECTION_ORDER.inquiry.index).toContain("how");
  for (const rec of [BARBER, GARDENER]) {
    const rendered = render(rec);
    for (const p of rendered.pages) expect(page(rendered, p.file).length).toBeGreaterThan(0);
    expect(checks(rendered)).toEqual([]);
  }
  // A page that loses a block is refused, so a page cannot quietly change shape.
  const lost = doctored(render(GARDENER), "about.html", 'id="about"', 'id="about-removed"');
  expect(checks(render(GARDENER), lost).join("\n")).toContain('missing its "about-full" block');
});

/* ------------------------------------------------------- 8. the other checks still run */

test("the extra form field is refused, so the notice and the page cannot drift apart", () => {
  const rendered = render(BARBER);
  const injected = doctored(rendered, "contact.html", '<p class="form-actions">', '<input name="budget"><p class="form-actions">');
  expect(checks(rendered, injected).join("\n")).toContain('asks for a "budget" field');
});

test("every fixture renders a button that is its own family's call to action", () => {
  // The build's own self-check runs over all four in `bun run demo:fixtures`; here the
  // point is the label, which no fixture may borrow from the other family.
  // Three of the four fixtures are our own invented businesses, so they carry the
  // neutral pair; red-hill-property-care declares a public listing, so it is a build from
  // a real record and keeps its family's own words.
  const expected: [string, string, "fictional fixture" | "family-aware"][] = [
    ["maple-avenue-barber-shop", "Send message", "fictional fixture"],
    ["king-west-dental", "Send message", "fictional fixture"],
    ["northshore-garden-works", "Send message", "fictional fixture"],
    ["red-hill-property-care", "Ask for a quote", "family-aware"],
  ];
  for (const [name, label, source] of expected) {
    const rendered = render(fixture(name));
    expect(page(rendered, "contact.html")).toContain(`type="submit">${label}</button>`);
    expect(rendered.ctx.copy.contactLabel.source).toBe(source);
  }
  expect(render(record({ name: "Example Dental", category: "Dental clinic", email: "x@example-dental.ca" })).ctx.copy.contactLabel.source).toBe(
    "family-aware",
  );
});

/* ------------------------------- 10. the hidden half: request_type on every form page */

test("every form page carries its own family's hidden request_type", () => {
  // The one value a visitor never sees and cannot check: it tells the provider which
  // family's page a submission came from. `render.ts` writes it; nothing asserted it.
  const barber = render(BARBER); // appointment
  const gardener = render(GARDENER); // inquiry
  for (const [rendered, family] of [
    [barber, "appointment"],
    [gardener, "inquiry"],
  ] as const) {
    // Both families, and every page that carries a form — the contact page **and** the
    // per-service contact pages, which render the same form.
    const forms = rendered.pages.filter((p) => p.html.includes('id="contact-form"'));
    expect(forms.length).toBeGreaterThan(1);
    for (const p of forms) {
      expect(page(rendered, p.file)).toContain(`<input type="hidden" name="request_type" value="${family}">`);
    }
    expect(checks(rendered)).toEqual([]);
  }
  // ...and on all four shipped fixtures, each against the family the build resolved.
  for (const name of ["maple-avenue-barber-shop", "king-west-dental", "northshore-garden-works", "red-hill-property-care"]) {
    const rendered = render(fixture(name));
    const family = rendered.ctx.copy.conversion.family;
    for (const p of rendered.pages.filter((p) => p.html.includes('id="contact-form"'))) {
      expect(page(rendered, p.file)).toContain(`name="request_type" value="${family}"`);
    }
  }
});

test("a request_type naming the other family fails the build", () => {
  const rendered = render(BARBER);
  const wrong = doctored(rendered, "contact.html", 'name="request_type" value="appointment"', 'name="request_type" value="inquiry"');
  expect(checks(rendered, wrong).join("\n")).toContain('the hidden request_type says "inquiry" while this bundle is the appointment family');
});

test("a form with no hidden request_type fails the build", () => {
  const rendered = render(GARDENER);
  const stripped = doctored(rendered, "contact.html", '<input type="hidden" name="request_type" value="inquiry">\n', "");
  expect(checks(rendered, stripped).join("\n")).toContain("carries no hidden request_type field");
});

/* ------------------- 11. the hidden half's other value: the notification title */
test("every form page carries the notification title the build derives, never one typed in", () => {
  // The build writes this value *between* resolving the form and rendering it
  // (`build.ts` `resolveBuildParts`), because it needs the family and the phase, and
  // `resolveForm` knows neither. This harness models that same ordering — that is what
  // makes the clause below a check on the page a visitor gets rather than on a page that
  // simply lacks the value (the state every harness was in until 9 Oct).
  const barber = render(BARBER); // appointment, demonstration phase
  expect(barber.ctx.delivery.mode).toBe("demo");
  for (const p of barber.pages.filter((page) => page.html.includes('id="contact-form"'))) {
    expect(p.html).toContain(
      '<input type="hidden" name="_email.template.title" value="Appointment request from Example Barber Shop (Site Sourced demo)">',
    );
  }
  expect(checks(barber)).toEqual([]);
  // The inquiry family, in its own words: "Quote request", never "Appointment request" —
  // and the demo suffix present, because nobody at the business reads this message.
  const gardener = render(GARDENER);
  expect(gardener.ctx.delivery.mode).toBe("demo");
  for (const p of gardener.pages.filter((page) => page.html.includes('id="contact-form"'))) {
    expect(p.html).toContain('value="Quote request from Example Garden Works (Site Sourced demo)"');
  }
  expect(checks(gardener)).toEqual([]);
});
test("a notification title claiming the wrong phase fails the build", () => {
  const rendered = render(BARBER);
  const leaked = doctored(
    rendered,
    "contact.html",
    'value="Appointment request from Example Barber Shop (Site Sourced demo)"',
    'value="Appointment request from Example Barber Shop"',
  );
  const report = checks(rendered, leaked).join("\n");
  expect(report).toContain('the hidden "_email.template.title" says "Appointment request from Example Barber Shop"');
  expect(report).toContain('while this bundle\'s own facts derive "Appointment request from Example Barber Shop (Site Sourced demo)"');
});
test("a form with no notification title fails the build", () => {
  const rendered = render(BARBER);
  const stripped = doctored(
    rendered,
    "contact.html",
    '<input type="hidden" name="_email.template.title" value="Appointment request from Example Barber Shop (Site Sourced demo)">\n',
    "",
  );
  expect(checks(rendered, stripped).join("\n")).toContain('carries no hidden "_email.template.title" field');
});
test("a title under a key the provider does not read fails the build", () => {
  // A title the provider never reads is a title the notification does not carry, however
  // right the words are: the check reads the key, not the sentence.
  const rendered = render(BARBER);
  const wrongKey = doctored(rendered, "contact.html", 'name="_email.template.title"', 'name="_subject"');
  expect(checks(rendered, wrongKey).join("\n")).toContain('carries no hidden "_email.template.title" field');
});

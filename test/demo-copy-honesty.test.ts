#!/usr/bin/env bun
/**
 * A demonstration speaks in its own voice, and may not contradict the page it sits on.
 *
 *   bun test test/demo-copy-honesty.test.ts
 *
 * The six sentences this pins were found on the built pages on 8 Dec 2026 (the audit is
 * `ops/copy-fixes-2026-12-08.md`): a lead that sent the reader to an invented number the
 * same page forbade using, a failure line pointing at those example details, a form notice
 * promising a deletion nobody scheduled, a legend asking how "they" should reach you on a
 * page that says the business will never see the message, and a privacy date that had
 * drifted from the constant the seal guards.
 *
 * Each clause is proved able to fire by feeding it the shipped sentence, and proved not to
 * fire on the sentence that replaced it — plus the decoys that must stay quiet (a real
 * record's "printed with it", the privacy notice's own provider fact, a family-A legend).
 *
 * Nothing is sent anywhere and no file is written.
 */
import { expect, test } from "bun:test";
import { demoCopyProblems, PRIVACY_LAST_UPDATED } from "../src/demo/copy.ts";
import type { BusinessRecord } from "../src/demo/types.ts";

const record: BusinessRecord = {
  name: "Maple Avenue Barber Shop",
  category: "Barber shop",
  form_recipient: "site-sourced-311e0184@ctomail.io",
  form_delivery: "demo",
  form_provider: "formspark",
  form_access_key: "test-form-id",
  source_kind: "fictional",
  phone: "+1 905-555-0142",
};

const page = (file: string, html: string) => ({ file, html });
const check = (pages: { file: string; html: string }[], over: { fictional?: boolean; family?: "appointment" | "inquiry" } = {}) =>
  demoCopyProblems({
    record,
    fictional: over.fictional ?? true,
    family: over.family ?? "appointment",
    pages,
  });

/* ---------------------------------------------------------------- A: the contact lead */
test("a fictional record's lead may not send the reader to the number printed for it", () => {
  const shipped = `<p class="lead">To reach ${record.name} itself, use the phone number printed with it.</p>`;
  const problems = check([page("contact.html", shipped)]);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toStartWith(
    'contact.html: sends the reader to the details printed for Maple Avenue Barber Shop ("To reach Maple Avenue Barber Shop itself, use the phone number printed with it")',
  );
  expect(problems[0]).toContain("that record is a fictional example business");

  // The same sentence is the page's description, word for word — so it is refused there too.
  const description = `<meta name="description" content="To reach ${record.name} itself, use the phone number printed with it.">`;
  expect(check([page("contact.html", description)])).toHaveLength(1);

  // The sentence that replaced it says what is true, and is not refused.
  const fixed = `<p class="lead">This is a demonstration page for a fictional example business: the form below sends your message to Site Sourced rather than to ${record.name}, and the details printed here are examples.</p>`;
  expect(check([page("contact.html", fixed)])).toEqual([]);

  // A record whose details are real keeps the sentence: it is true there, and the check is
  // about fiction, not about the words.
  expect(check([page("contact.html", shipped)], { fictional: false })).toEqual([]);
});

test("a fictional record's contact call to action keeps its first sentence and drops the route", () => {
  // What the page prints now: the demonstration half alone. The clause that sent the reader
  // to the printed number is gone, and nothing else on the page moved.
  const now = `<p class="muted">This is a demonstration site, so the message form comes to Site Sourced rather than to ${record.name}.</p>`;
  expect(check([page("services.html", now)])).toEqual([]);
});

/* ------------------------------------------------------- B: the form's failure line */
test("a fictional record's failure line may not point at the example details", () => {
  const shipped = `<form data-failure="Sorry, that didn't send. Please use the contact details printed with this form.">`;
  const problems = check([page("contact.html", shipped)]);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('the form\'s failure line points at "the contact details printed with this form"');
  expect(problems[0]).toContain("the only details printed with the form are the example ones the page forbids using");

  const fixed = `<form data-failure="Sorry, that didn't send. Nothing was sent, so please try again.">`;
  expect(check([page("contact.html", fixed)])).toEqual([]);
});

/* --------------------------------------------- C: the notice's absolute on retention */
test("no page may promise a copy is kept until someone deletes it", () => {
  const shipped = `<p>Formspark emails it to Site Sourced and also keeps a copy in Site Sourced's own Formspark account until Site Sourced deletes it.</p>`;
  const problems = check([page("contact.html", shipped)]);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('promises a copy is kept "until Site Sourced deletes it"');

  const fixed = `<p>Formspark emails it to Site Sourced and also keeps a copy in Site Sourced's own Formspark account; the privacy notice says how long it is kept and when it is deleted.</p>`;
  expect(check([page("contact.html", fixed)])).toEqual([]);

  // The decoy: the privacy notice's own provider fact is not this shape ("until it is
  // deleted there" is a statement of what the service does, not an absolute about us).
  const fact = `<p>Your message is kept in Formspark's account until it is deleted there, and Formspark never removes it by itself.</p><p class="muted updated">Last updated: ${PRIVACY_LAST_UPDATED}.</p>`;
  expect(check([page("privacy.html", fact)])).toEqual([]);
});

/* ------------------------------------------------------------- D: the field legend */
test("on a family-B record no legend may ask how they should reach you", () => {
  const shipped = `<legend>How should they reach you? <span class="optional">(optional)</span></legend>`;
  const problems = check([page("contact.html", shipped)], { family: "inquiry" });
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('a field legend asks "How should they reach you? (optional)"');
  expect(problems[0]).toContain("the message is ours, so the question about how to answer it is ours to ask");

  const fixed = `<legend>How should we reach you? <span class="optional">(optional)</span></legend>`;
  expect(check([page("contact.html", fixed)], { family: "inquiry" })).toEqual([]);

  // Family A carries no such field, so the clause is gated on the family rather than
  // firing on a phrase it does not own (a check must not fire on a shape the bundle never
  // renders — WORKFLOW.md).
  expect(check([page("contact.html", shipped)], { family: "appointment" })).toEqual([]);
});

/* ------------------------------------------------- F: the biggest call action */
test("on a fictional record the call button carries the example label, visibly", () => {
  const shipped = `<a class="button button--paper" href="tel:+19055550142">Call +1 905-555-0142</a>`;
  const problems = check([page("index.html", shipped)]);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('the call button dialling the invented number reads "Call +1 905-555-0142" with no example label');
  expect(problems[0]).toContain('must say "Phone (example):"');

  const now = `<a class="button button--paper" href="tel:+19055550142">Phone (example): +1 905-555-0142</a>`;
  expect(check([page("index.html", now)])).toEqual([]);

  // A label a sighted reader never sees is not a label: the span is stripped before the
  // words are read, so an sr-only "Phone (example):" is refused like a missing one.
  const hidden = `<a class="button button--paper" href="tel:+19055550142"><span class="visually-hidden">Phone (example): </span>Call +1 905-555-0142</a>`;
  expect(check([page("index.html", hidden)])).toHaveLength(1);

  // The two links that are not buttons stay out of scope: the printed-details row labels
  // its own link in the sentence beside it, and the footer's small print is not a button.
  const printed = `<p>Phone (example): <a href="tel:+19055550142">+1 905-555-0142</a></p><p class="footer-contact"><a href="tel:+19055550142">+1 905-555-0142</a></p>`;
  expect(check([page("contact.html", printed)])).toEqual([]);

  // A real record's button dials the business's own number, where the plain verb is right.
  expect(check([page("index.html", shipped)], { fictional: false })).toEqual([]);
});

/* --------------------------------------------------------------- E: the notice date */
test("the notice's date is one constant, and a second literal is refused", () => {
  const shipped = `<p class="muted updated">Last updated: 4 October 2026.</p>`;
  const problems = check([page("privacy.html", shipped)]);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('prints "Last updated: 4 October 2026." but the notice\'s date is a single constant, 1 December 2026');

  const now = `<p class="muted updated">Last updated: ${PRIVACY_LAST_UPDATED}.</p>`;
  expect(check([page("privacy.html", now)])).toEqual([]);

  // A notice that lost its date is refused too: the seal cannot see the date, so this is
  // the only thing that keeps the page dated at all.
  const undated = check([page("privacy.html", "<p>A privacy notice.</p>")]);
  expect(undated).toHaveLength(1);
  expect(undated[0]).toContain('no page prints a "Last updated:" line');
});

/**
 * Site Sourced — where a record's business details came from, and what a page is
 * therefore allowed to say about them.
 *
 * The plan's rule is that a page may not claim what it does not do, and "where the
 * business's details came from" is one of those claims. It used to be hard-coded in
 * the template: every page credited OpenStreetMap and told the visitor its details came
 * from *public listings*, whatever `record.source` said. On a fixture for a business
 * that never touched OpenStreetMap and was never published anywhere, both sentences
 * were false — and the four-page build would have enshrined them five times over.
 *
 * So the source is now **explicit in the record** (`source_kind`) and everything a page
 * says about it is derived here — the wording is chosen, the record is not:
 *
 *   openstreetmap    real business details pulled from OpenStreetMap via Overpass. The
 *                    page must carry the "© OpenStreetMap contributors" / ODbL credit,
 *                    and the details are published publicly, so the printed caveat that
 *                    pins them to public listings applies unchanged.
 *   public-listings  details read off a listing the business itself published
 *                    (a directory entry, a social page, its own consent-evidence page).
 *                    No mapping data is credited, because none was used.
 *   fictional        a made-up example business, built to prove the engine and to show
 *                    a prospect the layout. Nothing about it was ever published, so the
 *                    page must say the details are invented — crediting OpenStreetMap
 *                    or "public listings" here is exactly the false claim this module
 *                    exists to prevent.
 *   client-supplied  the business told us its own details: a delivered client's site, whose
 *                    hours, address, number and services the owner gave us or confirmed at
 *                    intake. Nothing was read off a listing and nothing was invented, so the
 *                    page carries no sourcing sentence and no printed-details caveat — the
 *                    "as published in public listings … please confirm" line would be asking
 *                    a visitor to double-check facts the client themselves supplied. **Only a
 *                    delivered site may declare it**: a demonstration is an unsolicited
 *                    proposal built from details we had to go and find, so `provenanceProblems`
 *                    refuses `client-supplied` on a demo bundle by name.
 *
 * A record that declares nothing gets no page: `provenanceProblems` refuses the bundle,
 * because we cannot choose an attribution on the record's behalf and printing none
 * while printing the details would leave them reading as the business's own.
 *
 * The frozen strings are untouched. The banner, the footer disclaimer, the `noindex`
 * meta, the illustration label, the contact-details caveat (for the sources it is true
 * of) and the delivery notice are byte-identical; what changes is **which** of the
 * derived lines applies, and each is asserted by the build and by tests.
 */

import { printedDetails, type PrintedDetail } from "./addresses.ts";
import type { BusinessRecord } from "./types.ts";

/**
 * The build phase, as far as provenance is concerned. The same two values
 * `delivery.ts` derives, spelled out here so this module needs nothing from the form:
 * `demo` is an unsolicited proposal on our own domain, `business` a delivered site.
 */
export type ProvenancePhase = "demo" | "business";

/**
 * Where a record's business details came from. Explicit, because the attribution and
 * the caveat are derived from it and neither can be guessed.
 */
export type RecordSourceKind = "openstreetmap" | "public-listings" | "fictional" | "client-supplied";

export const RECORD_SOURCE_KINDS: RecordSourceKind[] = [
  "openstreetmap",
  "public-listings",
  "fictional",
  "client-supplied",
];

export function isRecordSourceKind(value: unknown): value is RecordSourceKind {
  return typeof value === "string" && (RECORD_SOURCE_KINDS as string[]).includes(value);
}

/**
 * Wording a page may only carry when the record's details really came from
 * OpenStreetMap. Checked in the build, so the OSM credit cannot survive on a page whose
 * record never touched OSM — that is how the credit ended up on a fictional fixture.
 */
export const OSM_ONLY_FRAGMENTS = ["© OpenStreetMap contributors", "public mapping data"] as const;

/**
 * The contact-details caveat, for sources whose details really are published.
 *
 * The owner approved this wording on 4 Oct 2026 and, in the same breath, settled the one
 * thing it has to get right: **the enumeration follows the page, never the deck.** The
 * sentence names the details the page actually prints — the address when one is recorded,
 * the phone number when the page shows one, the email address when it has one — and a
 * detail the record does not carry is never named. So a record with no phone prints the
 * owner's sentence exactly as approved ("The address and email address for … are as
 * published in public listings — please confirm them …"), and a demo that keeps the
 * business's publicly listed number prints the longer list instead. `printedDetails`
 * decides the list; nothing here is typed per record, and a page whose caveat names a
 * different set of details than it prints fails the build.
 *
 * An empty list (no details printed at all) produces `""`: a caveat qualifies printed
 * details, and a page that prints none has none to qualify.
 */
export function listingsCaveat(businessName: string, details: PrintedDetail[]): string {
  if (details.length === 0) return "";
  const list =
    details.length === 1 ? details[0]! : `${details.slice(0, -1).join(", ")} and ${details[details.length - 1]!}`;
  const plural = details.length > 1;
  return (
    `The ${list} for ${businessName} on this page ${plural ? "are" : "is"} as published in public listings — ` +
    `please confirm ${plural ? "them" : "it"} with the business before relying on ${plural ? "them" : "it"}.`
  );
}

/**
 * The caveat for a fictional example business, where the frozen line would be a lie:
 * its details appear in no listing anywhere. Same shape and same place on the page as
 * the frozen line, and it claims nothing about deliverability — it asks, instead of
 * asserting, so it cannot be false if a fixture's invented address happens to look
 * real.
 */
export function fictionalCaveat(businessName: string): string {
  return `The contact details for ${businessName} on this page are invented for a fictional example business — this page is a demonstration, not a real business's site, so please do not use them to contact anyone.`;
}

export interface Provenance {
  /** The record's declared source, or `null` when it declares none we recognise. */
  kind: RecordSourceKind | null;
  /** The footer's provenance sentence: what a visitor reads about where the details came from. */
  attribution: string;
  /**
   * The same sentence as HTML for the footer, where the one credit that carries a
   * licence — "ODbL 1.0" for OpenStreetMap — is a link rather than plain text. For the
   * other sources this equals `attribution` (no markup). The footer renders it without
   * `esc()`, so it may only carry our own constant text and the ODbL link — no record
   * field reaches it (the provenance tail no longer names the business).
   */
  attributionHtml: string;
  /**
   * The same sentence for the privacy notice's own footer. The notice prints only the
   * business's name and city — never its address, phone, hours or services — so a
   * fictional attribution there names only what that page prints; the full line stays on
   * every page that does print those details. Equal to `attribution` for every other
   * source, whose sentence names no individual detail.
   */
  privacyAttribution: string;
  privacyAttributionHtml: string;
  /** What qualifies the printed contact details. `""` only on a delivered site. */
  caveat: string;
  /** The About paragraph's sentence about where the details came from. */
  aboutLine: string;
  /**
   * Whether a visitor could have read these details somewhere public — true for
   * OpenStreetMap and for a public listing, false for a fictional example business.
   * Page copy that describes the *standing* of the details ("as published for this
   * barber shop", "the details published for X") is written from this, so the class of
   * claim that produced the hard-coded footer cannot survive anywhere else on the page.
   */
  published: boolean;
  /** Plain-English reason for the determination, carried into the bundle manifest. */
  basis: string;
}

/**
 * The sentence a **delivered** site may carry about where its details came from, per
 * source — the business-phase half of the same derivation.
 *
 * The demonstration's sentence ("Business details come from public listings about this
 * business." / "…from public mapping data…") is a claim about *our* sourcing: it is true
 * of a proposal built from what we could find, and it is exactly what a client's own
 * site must not say about itself. A delivered site's details are the client's own,
 * confirmed at hand-off — the contact-details caveat that qualifies unconfirmed details
 * is gone for the same reason (`copy.ts`) — so the sourcing clause goes with it.
 *
 * Two things survive, and only two:
 *
 *   - the **authorship line** (`TAIL_COMMON`, below) — who wrote and drew the page;
 *   - the **OpenStreetMap credit**, where the data really is OpenStreetMap's. That one
 *     is a licence obligation of the ODbL, which travels with the data onto a client's
 *     own site, so it is reworded as a plain credit rather than dropped: what a
 *     delivered page states is whose data it contains, not where our copy came from.
 *
 * A **fictional** record has no business-phase variant at all: a made-up business cannot
 * own a website, and `provenanceProblems` refuses that combination outright.
 */
const BUSINESS_SOURCING: Record<
  "openstreetmap" | "public-listings" | "client-supplied",
  { attribution: string; aboutLine: string }
> = {
  openstreetmap: {
    attribution: "Map data © OpenStreetMap contributors, available under the ODbL 1.0.",
    aboutLine: "",
  },
  "public-listings": {
    attribution: "",
    aboutLine: "",
  },
  // Nothing of ours to credit: the details are the client's own, so the delivered page
  // carries the authorship line (`TAIL`) and no sourcing sentence at all.
  "client-supplied": {
    attribution: "",
    aboutLine: "",
  },
};

/** One page's worth of copy, derived from the record's declared source. */
export function resolveProvenance(record: BusinessRecord, phase: ProvenancePhase = "demo"): Provenance {
  const kind = isRecordSourceKind(record.source_kind) ? record.source_kind : null;
  const name = record.name;

  // The tail, shared by the two published variants. It states what the page does about
  // search engines (noindex) without asserting that the business has a site of its own
  // (finding 10): a lead with no website must not be told the page competes with a site
  // it lacks. The business name no longer appears in this sentence, so the plain and
  // HTML forms are the same string — nothing in the tail needs escaping any more.
  //
  // The **noindex sentence is phase furniture** (WORKFLOW.md rule 9, cross-check finding
  // 8): it is true of an unsolicited proposal on our own domain and false on a delivered
  // site, whose client is not asked to hide from search engines. So it is derived from
  // the phase rather than printed unconditionally. The phase defaults to `demo` — the
  // direction that says *more* about who built the page — and the build passes the phase
  // it resolved, while `phaseFurnitureProblems` refuses the sentence outright in
  // `business` mode, so a build that forgot to pass it cannot ship either wording.
  const TAIL_COMMON = "Copy, layout and imagery: Site Sourced. No logo, photograph or text was taken from any other website.";
  const business = phase === "business";
  const TAIL = business ? TAIL_COMMON : `${TAIL_COMMON} This page is marked noindex, so it does not appear in search results.`;

  // The details the caveat may name: exactly the ones a printed-details page prints for
  // this record (addresses.ts). Recomputed here rather than passed in, so the sentence
  // and the enumeration cannot be composed from different things.
  const details = printedDetails(record);

  // The same phase fact in the fictional variant's own sentence, kept short because it
  // closes a longer line.
  const NOINDEX_SHORT = business ? "" : " This page is marked noindex.";

  // The licence text travels as a link to the licence, not as bare words (ruling R12).
  const ODBL_LINK = `<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL 1.0</a>`;

  // What a delivered site says instead: nothing about our sourcing, plus the licence
  // credit where the data is OpenStreetMap's (`BUSINESS_SOURCING`).
  const delivered = (k: "openstreetmap" | "public-listings" | "client-supplied") =>
    [BUSINESS_SOURCING[k].attribution, TAIL].filter(Boolean).join(" ");

  switch (kind) {
    case "openstreetmap":
      return business
        ? {
            kind,
            attribution: delivered(kind),
            attributionHtml: `Map data © OpenStreetMap contributors, available under the ${ODBL_LINK}. ${TAIL}`,
            privacyAttribution: delivered(kind),
            privacyAttributionHtml: `Map data © OpenStreetMap contributors, available under the ${ODBL_LINK}. ${TAIL}`,
            caveat: "",
            aboutLine: BUSINESS_SOURCING[kind].aboutLine,
            published: true,
            basis: `the record's details came from OpenStreetMap (source_kind "openstreetmap") and this bundle is a delivered site, so the page carries the ODbL credit the data requires ("© OpenStreetMap contributors", linked licence) and states nothing about our sourcing: on a delivered site the details are the client's own, confirmed at hand-off, so neither the "public mapping data" clause nor the printed-details caveat is printed`,
          }
        : {
            kind,
            attribution: `Business details come from public mapping data (© OpenStreetMap contributors, ODbL 1.0). ${TAIL}`,
            attributionHtml: `Business details come from public mapping data (© OpenStreetMap contributors, ${ODBL_LINK}). ${TAIL}`,
            privacyAttribution: `Business details come from public mapping data (© OpenStreetMap contributors, ODbL 1.0). ${TAIL}`,
            privacyAttributionHtml: `Business details come from public mapping data (© OpenStreetMap contributors, ${ODBL_LINK}). ${TAIL}`,
            caveat: listingsCaveat(name, details),
            aboutLine: `Every detail here — hours, address, contact details — came from public listings. Nothing on this page was copied from another website, and anything wrong or missing can be corrected in minutes.`,
            published: true,
            basis: `the record's details came from OpenStreetMap (source_kind "openstreetmap"), so the page credits OpenStreetMap and the ODbL and pins the printed details to public listings`,
          };
    case "public-listings":
      return business
        ? {
            kind,
            attribution: delivered(kind),
            attributionHtml: delivered(kind),
            privacyAttribution: delivered(kind),
            privacyAttributionHtml: delivered(kind),
            caveat: "",
            aboutLine: BUSINESS_SOURCING[kind].aboutLine,
            published: true,
            basis: `the record's details came from public listings (source_kind "public-listings") and this bundle is a delivered site, so the page carries the authorship line only: the "come from public listings" sentence and the printed-details caveat describe an unconfirmed proposal whose details we had to find, and a client's own site is neither`,
          }
        : {
            kind,
            attribution: `Business details come from public listings about this business. ${TAIL}`,
            attributionHtml: `Business details come from public listings about this business. ${TAIL}`,
            privacyAttribution: `Business details come from public listings about this business. ${TAIL}`,
            privacyAttributionHtml: `Business details come from public listings about this business. ${TAIL}`,
            caveat: listingsCaveat(name, details),
            aboutLine: `Every detail here — hours, address, contact details — came from public listings. Nothing on this page was copied from another website, and anything wrong or missing can be corrected in minutes.`,
            published: true,
            basis: `the record's details came from public listings (source_kind "public-listings"), so the page credits public listings and credits no mapping data`,
          };
    case "client-supplied":
      // The client's own facts. Two things follow, and only two: the page carries the
      // authorship line and **no** sourcing sentence (there is no listing to credit and no
      // mapping data to licence), and it prints **no** printed-details caveat — asking a
      // visitor to "please confirm" the address the client themselves gave us would be
      // wrong about where it came from. `published` is false because nothing here is known
      // to be published anywhere: the details may exist only in the client's own reply to
      // our intake, so "as published for this barber shop" is not a claim we can make. The
      // delivered copy says "recorded for this …" for exactly that reason (`copy.ts`).
      return {
        kind,
        attribution: delivered(kind),
        attributionHtml: delivered(kind),
        privacyAttribution: delivered(kind),
        privacyAttributionHtml: delivered(kind),
        caveat: "",
        aboutLine: BUSINESS_SOURCING[kind].aboutLine,
        published: false,
        basis: business
          ? `the record's details were supplied by the client themselves (source_kind "client-supplied") and this bundle is a delivered site, so the page carries the authorship line only: no "come from public listings" sentence, no "public mapping data" credit and no printed-details caveat, because nothing here was read off a listing we had to find — the details are the client's own`
          : `the record's details were supplied by the client themselves (source_kind "client-supplied"), which only a delivered site may claim: a demonstration is an unsolicited proposal built from details we had to go and find, so provenanceProblems refuses this bundle by name. The page is composed with the authorship line only — no listing claim and no printed-details caveat`,
      };
    case "fictional":
      return {
        kind,
        attribution: `Fictional example business: the name, address, phone number, hours and services on this page were invented by Site Sourced to show the layout, and nothing here was taken from a real business, a public listing or a website. Copy, layout and imagery: Site Sourced.${NOINDEX_SHORT}`,
        attributionHtml: `Fictional example business: the name, address, phone number, hours and services on this page were invented by Site Sourced to show the layout, and nothing here was taken from a real business, a public listing or a website. Copy, layout and imagery: Site Sourced.${NOINDEX_SHORT}`,
        // The privacy notice prints the business's name and city and none of its address,
        // phone, hours or services, so its attribution names only what that page prints.
        privacyAttribution: `Fictional example business: the name and city on this page were invented by Site Sourced to show the layout, and nothing here was taken from a real business, a public listing or a website. Copy, layout and imagery: Site Sourced.${NOINDEX_SHORT}`,
        privacyAttributionHtml: `Fictional example business: the name and city on this page were invented by Site Sourced to show the layout, and nothing here was taken from a real business, a public listing or a website. Copy, layout and imagery: Site Sourced.${NOINDEX_SHORT}`,
        caveat: fictionalCaveat(name),
        aboutLine: `Every detail here — hours, address, contact details — is invented for this fictional example business. Nothing on this page was copied from another website, and anything wrong or missing can be corrected in minutes.`,
        published: false,
        basis: `the record's source_kind is "fictional", so the page says the business is a made-up example invented by Site Sourced and credits no listing and no mapping data`,
      };
    default:
      return {
        kind: null,
        attribution: "",
        attributionHtml: "",
        privacyAttribution: "",
        privacyAttributionHtml: "",
        caveat: "",
        aboutLine: "",
        published: false,
        basis: `the record declares no source_kind, so no attribution and no caveat can be derived for it`,
      };
  }
}

/** A literal string as a regular expression — the business name is not a pattern. */
function escapePattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The details a page's caveat names, or `null` when the page carries no such caveat.
 *
 * Read out of the page's own text rather than taken from the composer, because the point
 * of the check is the sentence a visitor reads: it answers "which details did the page
 * promise to be as published?", which is the half of the owner's rule (4 Oct) that a
 * composer cannot be trusted with any more than a template can.
 */
export function caveatDetailsNamedIn(text: string, businessName: string): string[] | null {
  const m = new RegExp(`The (.+?) for ${escapePattern(businessName)} on this page (?:is|are) as published in public listings`).exec(text);
  if (!m) return null;
  return m[1]!
    .split(/,\s*|\s+and\s+/)
    .map((d) => d.trim())
    .filter(Boolean);
}

/**
 * A rendered page reduced to the text a visitor reads: markup tags stripped, then the
 * entities `render.ts`'s `esc()` writes decoded again. The provenance gate compares
 * this text against `Provenance.attribution` (plain text) — never against
 * `attributionHtml`'s link markup, because a pin on `<a href>` would break the next time
 * the link is touched, and never against an escaped form, because an escaped name would
 * never equal its own page text.
 */
export function pageText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/**
 * The sentences that may only appear while a bundle is a **demonstration**, as the words
 * a visitor would read. They are the sourcing half of the phase gate (WORKFLOW.md rule 9):
 * each of them describes an unsolicited proposal built from details we had to go and find
 * — "come from public listings", "as published in public listings … please confirm them",
 * "public mapping data". A client's own site is none of those things, so on a delivered
 * bundle they are refused rather than rewritten, and the composition that keeps them off
 * the page in the first place is `resolveProvenance`'s business-phase branch.
 *
 * Detection is by the words, not by "is this string missing": the business-phase strings
 * are shorter versions of the demonstration ones, so an equality test would prove nothing.
 */
export const DEMO_SOURCING_CLAIMS: [string, RegExp][] = [
  ["the sentence that says the details came from public listings", /\b(?:came|come|sourced|taken) from public listings\b/i],
  ["the \"as published in public listings\" caveat", /\bas published in public listings\b/i],
  ["the \"public mapping data\" credit", /\bpublic mapping data\b/i],
];

/**
 * The provenance guard, as sentences a build can print.
 *
 * Called from the single compliance self-check in `build.ts`. Every case below is a
 * bundle that would print something about where its details came from that the record
 * does not support, **or that only a demonstration may say**:
 *
 *   - a record that declares no source at all, so no honest attribution can be chosen,
 *   - a `source_kind` that is not one of the four kinds,
 *   - **a demonstration that declares the client supplied the details** (`client-supplied`
 *     is a delivered site's claim; a proposal has no client to have supplied anything),
 *   - a page that credits OpenStreetMap while the details came from somewhere else,
 *   - a page whose printed details are qualified by a caveat belonging to another
 *     source (the "public listings" line on a fictional business or on a record whose
 *     details the client supplied, or the fictional line on a record whose details really
 *     were published),
 *   - a page that has lost the attribution line altogether,
 *   - a fictional example business presented as anyone's own website,
 *   - **a delivered site that still introduces its details as somebody else's published
 *     listing** — the demonstration's sourcing sentence, its "as published … please
 *     confirm" caveat, or the "public mapping data" clause, on any page or in the
 *     README that ships beside them. This is the rule-9 half of the gate that the plan
 *     states as "a demo may never print a client's claim, and a client's page may never
 *     print a demo's": the business-phase wording is composed without those sentences,
 *     and this clause is what refuses them if a later edit types one back in.
 */
export function provenanceProblems(vars: {
  record: BusinessRecord;
  /** The provenance the bundle's copy was actually composed from. */
  provenance: Provenance;
  pages: { file: string; html: string }[];
  /** The delivery phase — a fictional business can never be anyone's own site. */
  deliveryMode: "business" | "demo";
  /**
   * The delivered README, when the caller has it. It ships inside the bundle and is the
   * first thing anyone opening the folder reads, so the same refusal covers it.
   */
  readme?: string;
}): string[] {
  const { record, provenance, pages, deliveryMode } = vars;
  const problems: string[] = [];
  const declared = record.source_kind;

  if (provenance.kind === null) {
    problems.push(
      `the record does not say where its details came from (source_kind is ${declared === undefined ? "missing" : JSON.stringify(declared)}), so no attribution and no contact-details caveat can be derived for its pages. ` +
        `A page may not credit a source the record does not name, and printing unconfirmed details with no caveat is not an option either: set source_kind to one of ${RECORD_SOURCE_KINDS.map((k) => `"${k}"`).join(", ")} and rebuild.`,
    );
  }
  if (provenance.kind === "fictional" && deliveryMode === "business") {
    problems.push(
      `the record is a fictional example business (source_kind "fictional") but the form delivers to it as a client's own site. A made-up business cannot own a website: fix source_kind, or fix form_recipient.`,
    );
  }
  // The other direction of the same phase rule, for the newest kind: a client's own facts
  // exist only once the client has given them to us, which is a delivered site. An
  // unsolicited proposal has no client, so nothing on it may say the business supplied
  // anything — the claim is refused by name rather than silently downgraded to another
  // source, because a demo built from this record would either credit a listing nobody
  // read or print details with no qualification at all.
  if (provenance.kind === "client-supplied" && deliveryMode === "demo") {
    problems.push(
      `the record's details are declared as supplied by the client themselves (source_kind "client-supplied"), which only a delivered site may claim: this bundle is a demonstration (delivery.mode "demo"), an unsolicited proposal for a business that has agreed to nothing, so no page of it may say the business gave us anything. ` +
        `For a demonstration, declare where the details really came from — ${RECORD_SOURCE_KINDS.filter((k) => k !== "client-supplied")
          .map((k) => `"${k}"`)
          .join(", ")} — or deliver the site (the client's own address as form_recipient) and rebuild.`,
    );
  }

  // The business phase refuses the demonstration's own sourcing sentences. Read on the
  // pages a visitor gets and on the README that ships beside them, because both are
  // read by someone, and a sentence about "public listings" is false on a site whose
  // owner handed us their own confirmed details.
  if (deliveryMode === "business") {
    const surfaces: { file: string; text: string }[] = pages.map((p) => ({
      file: p.file,
      text: pageText(p.html),
    }));
    if (vars.readme !== undefined) surfaces.push({ file: "README.txt", text: vars.readme });
    for (const surface of surfaces) {
      for (const [what, pattern] of DEMO_SOURCING_CLAIMS) {
        const found = pattern.exec(surface.text);
        if (!found) continue;
        const shown = found[0].length > 80 ? `${found[0].slice(0, 79).trimEnd()}…` : found[0];
        problems.push(
          `${surface.file}: carries ${what} ("${shown}") although this bundle is a delivered site (delivery.mode "business"). ` +
            `The demonstration's sourcing lines describe an unsolicited proposal whose details we had to find in a public listing — a client's own site shows the client's own confirmed details instead, so these sentences are composed away by provenance.ts's business phase and refused here if one is typed back in.`,
        );
      }
    }
  }

  for (const page of pages) {
    const on = `on ${page.file}`;
    const text = pageText(page.html);
    // The privacy notice prints none of the business's details, so its attribution names
    // only what that page prints (`privacyAttribution`); every other page carries the full
    // line. Both are derived from the same source_kind.
    const expectedAttribution = page.file === "privacy.html" ? provenance.privacyAttribution : provenance.attribution;
    if (expectedAttribution && !text.includes(expectedAttribution)) {
      problems.push(
        `${on}: the footer's provenance line for this record is not present. Every page states where the details came from, and it is derived from source_kind — ` +
          `expected: "${expectedAttribution}"`,
      );
    }
    if (provenance.kind !== "openstreetmap") {
      for (const fragment of OSM_ONLY_FRAGMENTS) {
        if (text.includes(fragment)) {
          problems.push(
            `${on}: credits OpenStreetMap ("${fragment}") although the record's details came from ${provenance.kind ?? "a source it does not name"} (${provenance.basis}). ` +
              `An attribution the record does not support is a false claim: fix source_kind to "openstreetmap", or drop the credit.`,
          );
        }
      }
    }
    const listingsLine = listingsCaveat(record.name, printedDetails(record));
    const fictionalLine = fictionalCaveat(record.name);
    if (text.includes(fictionalLine) && provenance.kind !== "fictional") {
      problems.push(
        `${on}: says the business is a fictional example although the record's source_kind is ${JSON.stringify(provenance.kind)} — the caveat belongs to the source the record declares.`,
      );
    }
    // `listingsLine` is `""` when the record prints no details at all (there is nothing
    // for the caveat to qualify), and `includes("")` is true for every string — so the
    // emptiness is tested first, not last. Without this guard the clause fires on every
    // page of any record that prints no address, no phone and no email, which is a
    // perfectly honest bundle: an absent caveat is not a false one, and no page can
    // print it.
    if (listingsLine !== "" && provenance.kind === "fictional" && text.includes(listingsLine)) {
      problems.push(
        `${on}: prints the "as published in public listings" caveat although this is a fictional example business (${provenance.basis}). ` +
          `Nothing about it was published in any listing, so the frozen caveat is false here; the fictional caveat is what belongs on the page.`,
      );
    }
    // The same clause for the source the caveat is newest against: the caveat exists to
    // qualify details we had to find and to ask the reader to confirm them. Facts the
    // client gave us are the client's own — they were read off no listing, so the sentence
    // is false about them, and it must never print for them (owner direction: the caveat
    // follows the source, and a client's own facts are never qualified as somebody's
    // listing). Named here rather than left to the phase gate, because this is the rule a
    // reader of the page can check.
    if (listingsLine !== "" && provenance.kind === "client-supplied" && text.includes(listingsLine)) {
      problems.push(
        `${on}: prints the "as published in public listings" caveat although the record's details were supplied by the client themselves (source_kind "client-supplied"). ` +
          `The caveat qualifies details we had to go and find and asks the reader to confirm them; the details the client gave us are their own and appeared in no listing we read, so the caveat must never print for them. The composition prints none — this is what refuses one typed back in.`,
      );
    }

    // The enumeration half of the same rule (owner, 4 Oct): the caveat names the details
    // the page prints, and nothing else. Read out of the page rather than trusted from the
    // composer, so a hard-coded "address and email address" on a record that prints a
    // phone number — or an address no page shows — is refused rather than shipped.
    const named = caveatDetailsNamedIn(text, record.name);
    if (named) {
      const expected = printedDetails(record);
      const sameSet = named.length === expected.length && named.every((detail, i) => detail === expected[i]);
      if (!sameSet) {
        problems.push(
          `${on}: the caveat names ${named.map((d) => `"${d}"`).join(", ")} as published, but this page prints ${expected.length > 0 ? expected.map((d) => `"${d}"`).join(", ") : "none of the business's details"}. ` +
            `The enumeration follows the page, never the deck: a detail the page does not print is never named, and every detail it does print is.`,
        );
      }
    }
  }

  return problems;
}

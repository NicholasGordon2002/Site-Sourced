/**
 * Site Sourced — demo generator types.
 *
 * A record is the only input: everything on the generated page comes from it.
 * Nothing is invented, and nothing is ever fetched from the business's own site.
 */

import type { RecordSourceKind } from "./provenance.ts";
import type { ConversionFamily } from "./family.ts";
import type { BookingMode } from "./booking.ts";

/**
 * `business` — the form delivers to the business's own published address.
 * `demo` — it delivers anywhere else, so the page must say it is a demonstration.
 */
export type FormDeliveryClaim = "business" | "demo";

/** One opening-hours row, already in plain English ("Mon–Fri", "9:00 am – 6:00 pm"). */
export interface HoursRow {
  days: string;
  hours: string;
}

/** One service or treatment offered. `note` is optional and always the client's own words. */
export interface ServiceItem {
  name: string;
  note: string;
}

/**
 * One social account the client keeps up to date, as they gave it: the network's name in
 * their own words, and the account's address. Stored and never printed (`socials` below).
 */
export interface SocialLink {
  /** e.g. "Facebook", "Instagram". The client's own name for the network. */
  network: string;
  /** One absolute `https` URL. */
  url: string;
}

/** Where the business is. `street` may be empty — OSM often has no address. */
export interface RecordAddress {
  street: string;
  city: string;
  province: string;
  postcode: string;
}

/**
 * One responsive size of an image, as it sits inside the bundle: the file, and the
 * width in pixels that the `srcset` descriptor needs. A bundle that carries
 * `hero-600.jpg … hero-1536.jpg` lets a phone download the small one; a bundle with
 * no variants lists none and the page falls back to a single candidate.
 *
 * The width is the file's real pixel width, and `build.ts` re-measures every file
 * before it renders: a record whose stated width disagrees with the file fails the
 * build rather than putting a wrong descriptor in the `srcset`.
 */
export interface ImageVariant {
  /** Path inside the bundle, e.g. `images/hero-600.jpg`. */
  file: string;
  /** The file's real pixel width. */
  width: number;
}

/**
 * Where a picture sits in the page.
 *
 * `hero` and `about` are the two page slots the template has always had. `service` is a
 * **card** picture: it illustrates one recorded service, and it names which one
 * (`service` below), so the card for that service and no other can show it.
 */
export type ImageRole = "hero" | "about" | "service";

/**
 * An image supplied by hand: a CC0/PD file we already hold, a labelled AI fallback, or —
 * on a delivered build only — a photograph the client supplied of their own business.
 */
export interface ImageOverride {
  role: ImageRole;
  /**
   * The recorded service this picture illustrates — **required for `role: "service"` and
   * refused on any other role**, because a card picture belongs to one card. It must name
   * a service the record actually lists; a picture for a service nobody offers has no card
   * to sit on (`serviceCardImageProblems` in build.ts refuses both).
   */
  service?: string;
  /**
   * Absolute or repo-relative path to a local file. Copied into the bundle.
   *
   * Optional when `variants` is given: the widest variant becomes the page's `src`.
   * One of the two must be present.
   */
  file?: string;
  /**
   * Exact licence wording. One of three kinds and nothing else:
   *
   *   - CC0 / public domain — a free-to-use file we already hold;
   *   - starts with "AI-generated" — a labelled placeholder illustration;
   *   - starts with "Client-supplied" — the client's own photograph of their own business.
   *     **A delivered build only**: an unsolicited proposal has no client to have supplied
   *     anything, so a demonstration that declares one is refused by name
   *     (`clientPhotoProblems` in build.ts).
   */
  license: string;
  source_url: string;
  /**
   * Who took the picture. Required for a client-supplied photograph: the credit line the
   * page prints is built from it, so an unattributed picture cannot be credited truthfully
   * and the build refuses it.
   */
  author: string;
  /**
   * The same picture at several widths, prepared with `tools/prepare-images.py`.
   * Listed narrowest first is conventional; the build sorts them by measured width
   * and the widest becomes the page's `src` and its `width`/`height` attributes.
   */
  variants?: ImageVariant[];
}

/**
 * The business record. Field names are deliberately plain so the JSON is readable
 * by a human editing it by hand.
 */
export interface BusinessRecord {
  /** Directory name under `out/demos/`. Derived from `name` when absent. */
  slug?: string;
  name: string;
  /** e.g. "Barber shop", "Landscaping", "Dental clinic". */
  category: string;
  /** Optional human grouping from the lead engine, e.g. "Salons & barbers". */
  category_group?: string;
  /**
   * Which of the two conversion families the page is built for. **Optional, and not a
   * switch**: when the record leaves it out the family is derived from `category` /
   * `category_group` by the classification table in `family.ts`, and either way the rule
   * that decided it is recorded in the manifest (`conversion.basis`). A value that is
   * neither `"appointment"` nor `"inquiry"` fails the build.
   */
  conversion_family?: ConversionFamily;
  /**
   * The business's own booking page, when one was recorded. The family honesty guard
   * reads it today: with a booking page in the record, "book" is a true word about a link
   * that really books, and without one the word is refused on an appointment page
   * (`family.ts`). Rendering it — the booking row, its derived notice and the three
   * modes (`none`/`demo`/`business`) — is the booking-link session's work; nothing here
   * invents a URL, and a record that carries none prints none.
   */
  booking_url?: string;
  /**
   * The business's **current** website, as the client gave it — intake question 14 of
   * `ops/post-agreement-intake-questionnaire.md`. Stored and **never printed**: it is not
   * a booking or a contact action on the page, and a demonstration is built for a business
   * whose site we are replacing. The build refuses a value that is not one absolute `https`
   * URL, and refuses any page that presents it (`websiteUrlProblems`, build.ts). Blank is
   * the same as absent: an owner answering "no website" has nothing to record.
   */
  website_url?: string;
  /**
   * The business's **own Google page**, as the client gave it — intake question 19 of
   * `ops/post-agreement-intake-questionnaire.md`. Stored and **never printed**: a "reviews"
   * block cannot ship (the build refuses the word, and any rating or quote in one would be
   * invented) and the quiet link the plan proposes is a treatment the owner has not ruled on.
   * The build refuses a value that is not one absolute `https` URL, and refuses any page that
   * presents it as a link or a booking action (`reviewsUrlProblems`, build.ts). Blank is the
   * same as absent: an owner with no Google page has nothing to record.
   */
  reviews_url?: string;
  /**
   * The accounts the client actually keeps up to date — intake question 20. Stored and
   * **never printed**, for the same reason as `reviews_url`: a social row needs a layout and
   * a rule about dormant accounts, and neither exists yet. The build refuses anything but a
   * list of `{ network, url }` entries whose `url` is one absolute `https` URL, and refuses
   * any page that presents one as a link or a booking action (`socialsProblems`, build.ts).
   */
  socials?: SocialLink[];
  address?: Partial<RecordAddress>;
  phone?: string;
  email?: string;
  /** Either pre-formatted rows, or the raw OSM `opening_hours` string. */
  hours?: HoursRow[] | string;
  services?: (string | ServiceItem)[];
  /** Any extra facts we hold and may print (never used to invent anything). */
  notes?: string;
  /**
   * The business's own account of itself, one paragraph per entry, in the order they are
   * printed. Printed verbatim (escaped) inside the About section and nowhere else. Absent
   * or empty → the About section prints exactly what it prints today: the identity line,
   * the services summary and the provenance line, and the field never appears in the
   * manifest as content that was meant to be there. A gap is never filled with generic copy.
   */
  about_paragraphs?: string[];
  /**
   * The record's own facts for the extras card (`family-render.ts`), each printed
   * verbatim when present and **absent from the page when they are not** — a gap is
   * never filled with generic copy. `service_area` is the business's own claim, so it
   * is the one thing that may say where it works, and only because they said it.
   */
  service_area?: string;
  licence_note?: string;
  pricing_note?: string;
  new_client_note?: string;
  cancellation_note?: string;
  /**
   * A boolean, and the one extras line a boolean produces: `true` prints the single
   * fixed line "Walk-ins welcome." (lead ruling 4, approved 30 Sept). `false` and
   * absent print nothing. The manifest records the line as boolean-derived rather
   * than verbatim, because it is the record's assertion rendered in our words.
   */
  accepts_walk_ins?: boolean;
  /** Offered as an option in "How soon?" only; never a 24/7 claim of its own. */
  emergency_service?: boolean;
  /** Printed only for the dental and health profiles, where direct billing applies. */
  direct_billing_note?: string;
  /** Where the contact form delivers. Required for a usable form. */
  form_recipient: string;
  /**
   * What this record asserts about the form's delivery. Optional, and **not a
   * switch**: the page's notice is derived by comparing `form_recipient` with
   * `email`, which is the business's own published address (see delivery.ts).
   * When present this must agree with that derivation or the build fails, so a
   * record cannot claim business delivery while routing somewhere else.
   */
  form_delivery?: FormDeliveryClaim;
  /** Provider preset name — see src/demo/forms.ts (`web3forms`, `formspark`, ...). */
  form_provider?: string;
  /** Provider access key / form id. `env:NAME` reads the value from the environment. */
  form_access_key?: string;
  /** Escape hatch for self-hosted or test relays: overrides the preset endpoint. */
  form_endpoint?: string;
  /** Hand-supplied imagery. When absent the generator sources CC0/PD images itself. */
  images?: ImageOverride[];
  /**
   * **What the page's provenance line and contact-details caveat are derived from, and
   * therefore required.** One of `openstreetmap`, `public-listings`, `fictional`,
   * `client-supplied` — see `provenance.ts` for what each one lets a page say. A record
   * whose page prints the business's details without declaring this cannot be built: no
   * attribution can be chosen on the record's behalf, and an attribution the record does
   * not support is a false claim. `client-supplied` (the business told us its own details)
   * is a **delivered site's** claim: a demonstration that declares it is refused by name.
   */
  source_kind?: RecordSourceKind;
  /** Kept out of the page; carried into the manifest for our own records. */
  source?: string;
}

/** A record loaded from disk, with the file it came from. */
export interface LoadedRecord {
  path: string;
  record: BusinessRecord;
}

/** One image that ended up inside the bundle (or a recorded fallback with no file). */
export interface ManifestImage {
  role: ImageRole;
  /**
   * The recorded service a **card** picture illustrates (`role: "service"`), carried into
   * the manifest so the audit trail says which card the picture belongs to. Absent on a
   * hero or about picture, and dropped from the JSON when absent.
   */
  service?: string;
  /** Path inside the bundle, `null` when we fell back to a CSS/SVG treatment. */
  file: string | null;
  /** Where it came from, e.g. "Wikimedia Commons", "css-gradient-fallback". */
  source: string;
  source_url: string;
  license: string;
  license_url?: string;
  author: string;
  retrieved_at: string;
  width?: number;
  height?: number;
  /** Responsive sizes inside the bundle, when they exist. See ImageVariant. */
  variants?: ImageVariant[];
  notes?: string;
}

/** The bundle manifest: our own audit trail, and the hand-over answer sheet. */
/**
 * How the home page's header sits on the hero photograph (owner revisions, 6 Oct 2026),
 * read from the stylesheet the bundle ships: the shared grid cell, the **two light
 * separators** that now delimit the header instead of a wash, the **text shadow** that
 * keeps white glyphs legible over the picture, and the header's own box and row count at
 * the four phone widths, measured in a browser. `null` means the header box could not be
 * read — a build refusal, not a bundle.
 */
export interface ManifestHeaderOverlay {
  cell: string;
  surface: string;
  text_shadow: string;
  measured: string;
  legibility: string;
  inner_pages: string;
}

/**
 * The header's action — the page's **primary-action slot** (owner-approved 6 Oct 2026),
 * read from the pages and the stylesheet the bundle ships: what it says, where it points
 * and on which of the record's facts, which pages omit it and why, and how tall the
 * controls beside it are. `touch_targets` carries the two controls the 44px audit found
 * short (backlog `273f40d1`).
 */
export interface ManifestHeaderAction {
  /** The visible text: `copy.contactLabel.label` for this record's family (rule 8). */
  label: string;
  href: string;
  /** Where that destination came from, in plain English. */
  href_source: string;
  /** The classes the element wears — the slot marker over the button treatment. */
  class: string;
  /** The height those classes declare in the shipped stylesheet, in px. */
  min_height_px: number | null;
  /** The pages that carry it. */
  carries: string[];
  /** The pages that deliberately do not, each with its reason. */
  omitted: { file: string; why: string }[];
  touch_targets: { class: string; min_height_px: number | null; pages: string[] }[];
  basis: string;
}
export interface DemoManifest {
  generator: string;
  generated_at: string;
  slug: string;
  business: {
    name: string;
    category: string;
    city: string;
    phone_printed: boolean;
    email_printed: boolean;
    source: string;
    /**
     * Where the page says its details came from — the record's declared `source_kind`,
     * the exact provenance line derived from it, and the plain-English reason. `null`
     * means the record declared nothing, which fails the build rather than publishing.
     */
    source_kind: RecordSourceKind | null;
    provenance_line: string;
    provenance_basis: string;
  };
  files: string[];
  images: ManifestImage[];
  /** The home header's treatment over the hero photograph, read from the stylesheet. */
  header: ManifestHeaderOverlay | null;
  /** The header's action slot and the touch controls beside it (owner, 6 Oct 2026). */
  header_action: ManifestHeaderAction;
  /**
   * The **Northshore theme** (owner direction, 24 Nov 2026): the experimental design pass on
   * the inquiry demo. Present only when the theme is in force; the block records what the
   * stylesheet carries and that **no page** of the bundle moved for it.
   */
  theme?: {
    enabled: true;
    /** The treatment's name, as the stylesheet's own marker declares it. */
    treatment: string;
    marker: string;
    basis: string;
    scope: string;
    pages_changed: string[];
    note: string;
  };
  /**
   * The **ghost controls** (owner direction, 10 Oct 2026): the outlined button treatment
   * tried on the Maple Avenue review copy — the header's action drawn in the surface's own
   * colour, and the nested card CTA in ink. Recorded so a reviewer reads what the
   * stylesheet carries, on which surfaces, and that **no page** of the bundle moved for it.
   */
  ghost_controls: {
    enabled: boolean;
    /** The treatment this build knows, when it is on. */
    treatment: "follow-surface" | null;
    /** Where it lands when it is on. */
    scope: string | null;
    /** Why — the same basis the warning and the refusal carry. */
    basis: string;
    /** The custom property the treatment declares in the stylesheet, so it can be found. */
    marker: string;
    /** The two selectors the marker is declared on, one per surface. */
    selectors: { photo_header: string; paper_header: string };
    /** What each surface's ghost is drawn in, in words and in the stylesheet's own values. */
    surfaces: { photo_header: string; paper_header: string; card_cta: string };
    /**
     * The measure of the treatment, read off the stylesheet this bundle ships: the resting
     * outline, the outline each state renders (base + the inset ring that state draws), the
     * action's declared height, and the cue the states carry on the photograph — which is the
     * outline, not the fill, with the numbers that decided it (10 Oct 2026 fix).
     */
    numbers: {
      outline_px: number;
      state_outline_px: number;
      state_outline_px_active: number;
      min_height_px: number;
      state_cue: string;
    };
    /** Every file the treatment changes. Empty on purpose: it is a stylesheet treatment. */
    pages_changed: string[];
    note: string;
  };
  /**
   * The booking link, if this bundle has one: which of the three modes it resolved to and
   * the rule that decided it (`booking.ts`), where the anchor points, the exact words it
   * carries, which pages carry it and which deliberately do not, and the privacy
   * paragraph that goes with it. In `none` mode every part is empty — which is what makes
   * "nothing renders" a property of the build rather than a promise about it.
   */
  booking: {
    mode: BookingMode;
    basis: string;
    url: string | null;
    configured_demo_url: string | null;
    label: string | null;
    notice: string | null;
    target: string | null;
    rel: string | null;
    /** Where the anchor sits on the pages that carry it. */
    placement: string | null;
    carries: string[];
    omitted: { file: string; why: string }[];
    /** The privacy page's booking paragraph, or null when there is no booking link. */
    privacy_sentence: string | null;
    /** The header slot's own words, recorded because they must **not** move in demo mode. */
    header: {
      slot: string;
      label: string;
      href: string;
      /** Pages whose header carries this action (recorded on a delivered bundle). */
      carries?: string[];
      /** How the action opens (recorded on a delivered bundle: the booking link leaves the site). */
      target?: string | null;
      rel?: string | null;
    };
    basis_note: string;
  };
  /**
   * Which conversion family this bundle is for, how that was worked out, and the primary
   * contact label it carries with its own basis. Both are derived from the record — the
   * family from the classification table or the record's override, the label from where
   * the record came from — so a reviewer reads the result and the reason together instead
   * of inferring either from the page.
   */
  conversion: {
    family: ConversionFamily;
    /** "record override" when the record names the family, "category table" otherwise. */
    source: "record override" | "category table";
    /** The rule that fired, in plain English. */
    basis: string;
    /** The category profile the record's words selected, and the word that did it. */
    category_profile: string;
    matched_category_word: string | null;
    contact_label: string;
    contact_label_source: "fictional fixture" | "family-aware";
    contact_label_basis: string;
    /**
     * What the family rendering layer put on the pages, recorded so a reviewer reads
     * the result rather than inferring it (WORKFLOW.md rule 6). Every one of these is
     * derived — the four families' furniture, the fields a record can support, the
     * section order, the days the hours rows state as open.
     */
    form: {
      /** The submit button's own label, which is the family's call to action. */
      submit_label: string;
      /** The sentence under the button, derived from the delivery mode and the family. */
      note_under_button: string;
      legends: string[];
      fields: string[];
      /** Fields this family's set carries but this record cannot support, and why. */
      omitted: { field: string; why: string }[];
      preferred_days: { days: string[]; basis: string };
    };
    /** The order the page blocks were rendered in, per page. */
    section_order: Record<string, string[]>;
    /** Family B's three steps, as derived from the delivery mode; empty for Family A. */
    steps: string[];
    /** The extras card's lines: the record's own words, and the one boolean-derived line. */
    extras: { label: string; value: string; source: "verbatim" | "boolean-derived"; field: string }[];
    /**
     * The service-card action: the family's label as a template (`label`, with
     * `label_slot` where the recorded service's name goes), why the label is worded
     * that way, the mechanism that carries the service to the form, and every page it
     * produces.
     *
     * `mechanism` and `nested_interactive` are **shape-aware** (owner direction, 10 Oct
     * 2026): they describe the shape `card_variant.shape` names, because a whole-card
     * sentence on a nested-CTA build would be a false statement about the page a reviewer
     * is looking at.
     */
    service_action: {
      label: string;
      label_slot: string;
      label_basis: string;
      mechanism: string;
      /**
       * The clause that refuses what this shape may not carry: for `whole-card`, the shape
       * the owner rejected on 6 October — a control nested inside the card; for
       * `nested-cta`, the clauses that keep the card a container with exactly one control
       * at its foot. Recorded so a reviewer reads what the gate rejects, not just what it
       * requires.
       */
      nested_interactive: string;
      /**
       * The target as the stylesheet the bundle ships declares it, read the same way
       * `serviceCardProblems` reads it: the classes the acting element wears — the card's
       * link in the `whole-card` shape, the CTA anchor in the `nested-cta` shape — its
       * `min-height` in px and the width of its own focus ring.
       */
      target: { class: string; min_height_px: number | null; focus_ring_px: number | null };
      default_option: string | null;
      pages: { service: string; file: string }[];
      /**
       * The card variant this build renders and the numbers its own target carries, read
       * by a reviewer rather than inferred from the page (`card_variant`): which shape,
       * where it applies, every page that carries it, the control's classes and the
       * measured floor and ring. Both shapes off in every published build.
       */
      card_variant: {
        enabled: boolean;
        shape: "whole-card" | "nested-cta" | null;
        /** The page the variant is scoped to, or "every page of this bundle that renders a service card". */
        scope: string | null;
        basis: string;
        classes: { card: string; body: string; control: string; chevron?: string; chevron_glyph?: string };
        control_measure: { class: string; min_height_px: number | null; focus_ring_px: number | null };
        /** Every page this bundle contains that carries the variant's card class. */
        pages: string[];
        cards: number;
      };
    };
    /**
     * Whether the record carries its own About narrative, and how the page uses it —
     * recorded so a reviewer reads the decision rather than inferring it. `paragraphs`
     * is the number of narrative paragraphs the record carries; `excerpt_paragraphs` is
     * how many of the composed About paragraphs the home page shows.
     */
    narrative: {
      paragraphs: number;
      excerpt_paragraphs: number;
      field: "about_paragraphs";
      basis: string;
    };
  };
  /**
   * Which of the owner's three phone versions the pages print, the number and the label
   * in front of it, and the reason — derived from the build's phase and the record's
   * source, never set by hand (WORKFLOW.md rule 9). Beside `conversion` and `delivery`
   * because it is derived from the same two things.
   */
  phone: {
    mode: "client" | "published" | "example" | "none";
    number: string | null;
    label: string;
    basis: string;
  };
  compliance: {
    /**
     * What the pages tell search engines. `noindex, nofollow` while the bundle is an
     * unsolicited proposal on our own domain, and `""` once it is a client's own site.
     */
    robots_meta: string;
    banner_text: string;
    footer_disclaimer: string;
    /**
     * The phase this bundle was built in and what that decided about the proposal
     * furniture: the lines the demonstration phase requires on every page, or the lines
     * the business phase refuses, each named.
     */
    phase: {
      mode: "demo" | "business";
      basis: string;
      required: string[];
      refused: string[];
    };
    banner_above_the_fold: boolean;
    business_own_assets_used: boolean;
    /** The caveat printed with the business's contact details, or null if none. */
    contact_details_caveat: string | null;
    external_requests_on_load: string[];
    /** Plain-language note on what the page does and does not fetch. */
    external_requests_note: string;
    /**
     * One row per page, because compliance is per page and never inherited: which
     * obligations that page carries, and what the build counted on it. A reviewer
     * (or a later audit) can see the five pages at a glance instead of trusting the
     * one page someone happened to open.
     */
    per_page: {
      file: string;
      banner_above_the_fold: boolean;
      prints_business_details: boolean;
      /** How many times the published-listings caveat appears on that page. */
      caveat_instances: number;
      loads_site_js: boolean;
      /** Which of that page's images are labelled AI-generated illustrations. */
      illustration_labels: string[];
    }[];
  };
  /** The privacy notice the bundle carries, and how it was chosen. */
  privacy: {
    file: string;
    mode: "business" | "demo";
    contact_email: string;
    last_updated: string;
    /**
     * Facts the owner has not supplied, so the notice does not state them. An empty
     * list means the notice is complete; anything in it is work the owner must do
     * before a real prospect sees a page.
     */
    open_items: string[];
    /**
     * What the retention section was composed from, so a reviewer can see the basis
     * rather than infer it: the declared operator practice (`ops/retention-log.md`),
     * the window it supports (null when it supports no number at all), and the
     * provider's own facts as printed.
     */
    retention: {
      declared_cadence: string | null;
      window_printed: string | null;
      practice_sentence: string | null;
      provider_facts: string[];
      source: string;
    };
    /** The fields the collection sentence names — the same list the form renders. */
    collection_fields: string[];
  };
  form: {
    provider: string;
    endpoint: string;
    recipient: string;
    /**
     * Who the form actually reaches, and how that was worked out. `mode` is
     * derived by comparing `recipient` with `business_published_address` — never
     * set by hand — and `notice` is the exact sentence the page shows a visitor.
     */
    delivery: {
      mode: "business" | "demo";
      party: string;
      basis: string;
      recipient: string;
      business_published_address: string | null;
      claimed_by_record: "business" | "demo" | null;
      notice: string;
      success_message: string;
    };
    needs_account: string;
    who_owns_the_account: string;
    stores_submissions: string;
    free_tier: string;
    if_it_lapses: string;
    /** The same list the privacy notice's collection sentence is composed from. */
    fields: string[];
    /** The submit button's label, as the family rendering layer resolved it. */
    submit_label: string;
    fallback_shown: string;
  };
  handoff: {
    external_dependencies: { name: string; purpose: string; owner: string; cost: string; url: string }[];
    recurring_costs: string[];
    day_one_ownership: string[];
  };
  warnings: string[];
}

/** Result of generating one bundle. */
export interface BundleResult {
  slug: string;
  dir: string;
  files: string[];
  images: ManifestImage[];
  warnings: string[];
  bytes: number;
}

/**
 * Our own record of a **delivered** build, written **beside** the bundle and never inside it.
 *
 * A client's folder is the site and the client's own README, nothing of ours
 * (`internalRecordProblems`), so the record that a demonstration keeps in `manifest.json`
 * has nowhere to live once a folder is handed over. The CLI's `--summary` is not a
 * substitute: it carries the slug, the folder, the file list, the bytes and the warnings, and
 * none of the **bases** — why the build is a delivered site, which family it is for, what the
 * booking link resolved to, which of the owner's phone versions the pages print, where the
 * printed details came from, and what the privacy notice's retention half was composed from.
 *
 * So it is written as `<slug>.build-record.json` in the output root, a sibling of the folder
 * it describes. Every base below is **copied from the build's own manifest**, not restated,
 * so the record and the build cannot disagree; `docs/handover-pack.md` §5.1 is the ask.
 */
export interface DeliveredBuildRecord {
  generator: string;
  generated_at: string;
  slug: string;
  /** Always `business`: a demonstration's record is `manifest.json` **inside** its folder. */
  phase: "business";
  /** The bundle folder this record describes, as this build wrote it. */
  dir: string;
  files: string[];
  bytes: number;
  warnings: string[];
  bases: {
    /** The phase decision: the furniture a delivered site must not carry, and why. */
    phase: DemoManifest["compliance"]["phase"];
    /** Who a form submission reaches, and how that was worked out (recipient vs published address). */
    delivery: DemoManifest["form"]["delivery"];
    /** The conversion family, the label it carries, the form it supports and the page order. */
    conversion: {
      family: DemoManifest["conversion"]["family"];
      source: DemoManifest["conversion"]["source"];
      basis: string;
      category_profile: string;
      matched_category_word: string | null;
      contact_label: string;
      contact_label_source: DemoManifest["conversion"]["contact_label_source"];
      contact_label_basis: string;
      form: DemoManifest["conversion"]["form"];
      narrative: DemoManifest["conversion"]["narrative"];
      section_order: Record<string, string[]>;
    };
    /** The booking link: which mode it resolved to, where it points, and on what basis. */
    booking: DemoManifest["booking"];
    /** Which phone version the pages print, and why. */
    phone: DemoManifest["phone"];
    /** Where the page says its details came from, and the line it prints for it. */
    provenance: DemoManifest["business"];
    /** The privacy notice and what its retention section was composed from. */
    privacy: DemoManifest["privacy"];
    /** The form account the client owns, and what the client's README says about it. */
    form: {
      provider: string;
      fields: string[];
      submit_label: string;
      stores_submissions: string;
      free_tier: string;
      if_it_lapses: string;
      fallback_shown: string;
    };
    /** What the pages tell search engines, what they fetch, and the per-page obligations. */
    compliance: {
      robots_meta: string;
      contact_details_caveat: string | null;
      external_requests_on_load: string[];
      per_page: DemoManifest["compliance"]["per_page"];
    };
    /** Every picture in the folder, its source and its licence. */
    images: {
      role: string;
      file: string | null;
      source: string;
      source_url: string;
      license: string;
      author: string;
      retrieved_at: string;
    }[];
    /** What the client is told they own on day one, and what recurs. */
    handoff: DemoManifest["handoff"];
  };
}

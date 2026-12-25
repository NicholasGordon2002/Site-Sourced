/**
 * Site Sourced — bundle assembly and self-check.
 *
 * `buildBundle` writes one self-contained folder: the five contract pages (index.html,
 * services.html, about.html, contact.html, privacy.html), one contact-<service>.html per
 * recorded service (the destination a service card is its own link to, owner revision #4,
 * 6 Oct 2026), styles.css, site.js, favicon.svg, the images, the two self-hosted fonts
 * with their OFL licence text (fonts/), a plain-language README.txt and — while the bundle is
 * a demonstration — manifest.json, the build's own record of itself.
 * Every reference on every page is a relative path to a file in the same folder, so the
 * bundle opens straight from disk (`file://`) and would also drop onto any host unchanged.
 *
 * The self-check is not decoration: if a compliance string is missing, if a local
 * file a page refers to does not exist, or if the copy guard finds a claim we are
 * not allowed to make, the build fails loudly instead of shipping.
 */

import { copyFile, mkdir, readFile, readdir, rm, rmdir, stat } from "node:fs/promises";
import { dirname, join, relative } from "node:path";

import type { BundleResult, BusinessRecord, DeliveredBuildRecord, DemoManifest, ManifestHeaderAction, ManifestImage } from "./types.ts";
import type { BookingCopy, DemoCopy, PrivacyNotice } from "./copy.ts";
import { BOOKING_ANCHOR_CLASS, BOOKING_ARROW, bookingBelongs, DEMO_BOOKING_URL_VAR } from "./booking.ts";
import {
  BOOKING_COMPARISON_FILE,
  BOOKING_COMPARISON_VAR,
  BOOKING_COMPARISON_SWITCH,
  bookingComparisonProblems,
  comparisonDecision,
  renderBookingComparison,
  type ComparisonDecision,
} from "./booking-comparison.ts";
import {
  clientPhotoCredit,
  collectionProblems,
  composeCopy,
  demoCopyProblems,
  composePrivacy,
  familyFields,
  fictionalNarrativeProblems,
  guardCopy,
  illustrationLabel,
  serviceCardIllustrationLabel,
  isClientSuppliedImage,
  isIllustrativeImage,
  narrativeParagraphs,
  normaliseServices,
  printedDetailClaimProblems,
  privacyNoticeProblems,
  profileFor,
  slugify,} from "./copy.ts";
import {
  DEMO_ONLY_PROSE,
  DEMO_README_MARKER,
  EXTERNAL_STYLESHEET_PATTERNS,
  FORBIDDEN_SCRIPT_PATTERNS,
  INTERNAL_RECORD_MARKERS,
  OVERLAY_MARKS,
  PHASE_REFUSAL_LISTS,
  PLACEHOLDER_PATTERNS,
  PROPOSAL_FURNITURE,
  REFUSAL_LISTS,
} from "./refusal-registry.ts";
import { manifestClaimProblems, matches, refusalCoverageProblems } from "./refusal-coverage.ts";
import { contactLabelProblems, familyHonestyProblems, familyProblems, submitLabelProblems } from "./family.ts";
import { graphicsProblems, type GraphicsPart } from "./graphics.ts";
import {
  GRAPHICS_MARKER,
  GRAPHICS_SCOPES,
  GRAPHICS_SLUG,
  GRAPHICS_VAR,
  graphicsDecision,
  graphicsWiringProblems,
  type GraphicsDecision,
} from "./graphics-wiring.ts";
import {
  SECTION_ORDER,
  extrasLines,
  familyRenderingProblems,
  serviceCardMeasure,
  serviceCardProblems,
  type PageKey,
  type ServiceCardShape,
} from "./family-render.ts";
import { SERVICE_ACTION_LABELS, SERVICE_NAME_SLOT, serviceActionLabel } from "./family.ts";
import {
  SERVICE_CARD_ACTION_BAR_CLASS,
  SERVICE_CARD_ACTION_BODY_CLASS,
  SERVICE_CARD_ACTION_CARD_CLASS,
  SERVICE_CARD_ACTION_CHEVRON_CLASS,
  SERVICE_CARD_ACTION_CTA_CLASS,
  SERVICE_CARD_ACTION_GLYPH,
  SERVICE_CARD_ACTION_NESTED_CARD_CLASS,
  SERVICE_CARD_ACTION_PAGE,
  SERVICE_CARD_ACTION_VAR,
  serviceCardActionDecision,
  serviceCardActionProblems,
  type ServiceCardActionDecision,
} from "./service-card-action.ts";
import {
  GHOST_BUTTON_CONTROLS,
  GHOST_BUTTON_SELECTOR,
  GHOST_BUTTON_SELECTORS,
  GHOST_CONTROLS_MARKER,
  GHOST_CONTROLS_SLUG,
  GHOST_CONTROLS_SURFACES,
  GHOST_HEADER_ACTION_SELECTOR,
  GHOST_HOME_ACTION_SELECTOR,
  GHOST_CONTROLS_VAR,
  GHOST_SURFACE_INK,
  GHOST_SURFACE_WHITE,
  ghostControlsDecision,
  type GhostControlsDecision,
} from "./ghost-controls.ts";
import {
  NORTHSHORE_THEME_MARKER,
  NORTHSHORE_THEME_NAME,
  NORTHSHORE_THEME_SLUG,
  NORTHSHORE_THEME_FONT_FILES,
  NORTHSHORE_THEME_REPLACED_FONT_FILES,
  northshoreThemeDecision,
  northshoreThemeProblems,
  type NorthshoreThemeDecision,
} from "./theme-northshore.ts";
import { currentRetentionPractice, PRACTICE_FILE, readRetentionPractice, type RetentionPractice } from "./retention.ts";
import type { FormDelivery } from "./delivery.ts";
import { formDeliveryProblems, resolveDelivery, type FormDeliveryMode } from "./delivery.ts";
import { phoneProblems, undeliverableAddressProblems, type ResolvedPhone } from "./addresses.ts";
import { provenanceProblems } from "./provenance.ts";
import { KEY_PLACEHOLDER, notificationSubject, resolveForm, type ResolvedForm } from "./forms.ts";
import { sourceImages } from "./images.ts";
import { filesForSupplied, inspectSuppliedImage, manifestForSupplied } from "./supplied.ts";
import { BUDGET, imageBudgetProblems, kb, PHONE_DPR, pageWeights, weightProblems } from "./weight.ts";
import { externalOriginProblems } from "./remote-resources.ts";
import { licenceText, licenceTextProblems } from "./font-licences.ts";
import {
  esc,
  headerActionBelongs,
  PAGE_IDS,
  PAGE_SPECS,
  primaryActionHref,
  primaryActionLabel,
  renderCss,
  readmeScriptClaim,
  renderEditingReadme,
  scriptedPages,
  renderFavicon,
  renderJs,
  renderPages,
  servicePageFile,
  type PageId,
  type RenderContext,
  type RenderedPage,
} from "./render.ts";

/**
 * The README's page list and its `site.js` claim, read against the pages this bundle
 * really ships.
 *
 * The defect this clause exists for reached a **delivered** README: it listed five pages
 * and called `contact.html` "the only page that uses site.js", while the folder held nine
 * HTML files and five of them loaded the script (`contact.html` plus one
 * `contact-<service>.html` per recorded service). Nothing was wrong with either sentence
 * when it was typed — the bundle grew and the sentence did not, which is why the list and
 * the claim are now **derived** (`renderEditingReadme`) and checked here rather than read
 * by a client and noticed.
 *
 * Both halves are read off the README as text, not trusted from the composer, because the
 * point is the file a reader opens:
 *
 *   - every page the folder holds is named in the list, and the list names no page the
 *     folder does not hold (a README that sends its reader looking for a file that is not
 *     there is worse than one that lists five of nine);
 *   - the sentence about `site.js` is the one the pages themselves produce — the file list
 *     of the pages that load it — so "the only page that uses site.js" cannot come back on
 *     a bundle where five pages do.
 */
export function readmePageListProblems(vars: { pages: RenderedPage[]; readme: string }): string[] {
  const { pages, readme } = vars;
  const problems: string[] = [];
  const files = pages.map((page) => page.file);

  const unlisted = files.filter((file) => !readme.includes(file));
  if (unlisted.length > 0) {
    problems.push(
      `the README does not name ${unlisted.map((f) => `"${f}"`).join(", ")}, which this bundle ships. ` +
        `The list of pages a client reads has to be the folder they received (${files.length} page(s) here): ` +
        `build it from the pages the build writes, as render.ts's renderEditingReadme does, rather than typing it.`,
    );
  }

  // The other direction: a name the README presents as a page that the bundle does not
  // contain. Read as `.html` names, which is how the list and the "Changing the words"
  // section both write them.
  const named = new Set(readme.match(/\b[a-z0-9][a-z0-9-]*\.html\b/g) ?? []);
  const absent = [...named].filter((file) => !files.includes(file));
  if (absent.length > 0) {
    problems.push(
      `the README names ${absent.map((f) => `"${f}"`).join(", ")} but this bundle ships no such page (its pages are ${files.join(", ")}). ` +
        `A README that sends the person who received the folder looking for a file that is not in it is the same defect as one that leaves a page out.`,
    );
  }

  const claim = readmeScriptClaim(pages);
  if (!readme.includes(claim)) {
    const scripted = scriptedPages(pages).map((page) => page.file);
    problems.push(
      `the README does not state which pages load site.js as this bundle's pages do — expected it to carry: "${claim}" ` +
        `(${scripted.length} of its ${files.length} pages load the script: ${scripted.join(", ") || "none"}). ` +
        `The sentence is derived from the pages (render.ts's readmeScriptClaim), so a typed one cannot outlive the bundle it was written for.`,
    );
  }

  return problems;
}
export const GENERATOR = "sitesourced-demo-generator/0.1";

/**
 * The two typefaces every bundle ships, and the licence text that has to travel with
 * them under the SIL Open Font License. They are files inside the bundle — loaded by a
 * relative `url()` from styles.css — because the page must load nothing from the
 * network. See docs/design-system.md §2.
 */
const FONT_ASSETS = ["fraunces-latin-600.woff2", "source-sans-3-latin.woff2"] as const;
/** The licence text the shared faces travel under. Written by the build, not copied. */
const SHARED_LICENCE_FILE = "OFL.txt";
const FONT_SOURCE_DIR = join(import.meta.dir, "assets", "fonts");

/**
 * **Which licence text travels with which font file** — the SIL Open Font License, which every
 * face in `assets/fonts/` is under and which has to travel inside the folder the client is
 * handed.
 *
 * The shared faces are both under `OFL.txt`; the Northshore theme's Source Serif 4 ships its own
 * copy (`OFL-source-serif-4.txt`), because a face the theme brought in brings its own licence
 * rather than borrowing the shared one. `fontAssetProblems` holds a bundle to this table in both
 * directions: a font with no licence named here fails the build, and so does a licence text in
 * `fonts/` that no shipped font belongs to.
 */
export const FONT_LICENCE_FILES: Readonly<Record<string, string>> = {
  "fraunces-latin-600.woff2": "OFL.txt",
  "source-sans-3-latin.woff2": "OFL.txt",
  "source-serif-4-latin-600.woff2": "OFL-source-serif-4.txt",
};

/** A font binary, and a licence text, as each is named inside a bundle's `fonts/`. */
const FONT_FILE = /\.(?:woff2?|ttf|otf)$/i;
const FONT_LICENCE_FILE = /\.txt$/i;

export interface BuildOptions {
  outRoot: string;
  /** HTTP/image cache directory (gitignored). */
  cacheDir: string;
  /** Directory the record was loaded from, used to resolve relative image paths. */
  recordDir: string;
  noImages: boolean;
  refresh: boolean;
  onNote: (msg: string) => void;
}


export function placeholderProblems(pages: RenderedPage[]): string[] {
  const problems: string[] = [];
  for (const page of pages) {
    const text = page.html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ");
    for (const [what, pattern] of PLACEHOLDER_PATTERNS) {
      const hit = pattern.exec(text);
      if (hit) {
        problems.push(
          `${page.file} carries ${what} in visitor-facing text ("${hit[0].trim()}"). Nothing published carries placeholder data: ` +
            `fill the value in copy.ts (PRIVACY_IDENTITY for our own identity) or leave the sentence out, and rebuild.`,
        );
      }
    }
  }
  return problems;
}

/**
 * The privacy notice is reachable from every page, and from the form itself.
 *
 * It always was reachable — through the footer's copy of the page navigation, which
 * item 54 of the owner's punch list removed. Removing the navigation without replacing
 * that route would have left the requirement satisfied by nothing, so the rule is
 * asserted here rather than assumed: every page's footer carries a link to the notice,
 * and the page that carries the form carries one next to it as well (the two are
 * different obligations — a footer link is not a link beside a control).
 */
export function privacyLinkProblems(pages: RenderedPage[]): string[] {
  const problems: string[] = [];
  const href = `href="${PAGE_SPECS.privacy.file}"`;
  for (const page of pages) {
    const footerAt = page.html.indexOf("<footer");
    const inFooter = footerAt >= 0 && page.html.slice(footerAt).includes(href);
    if (!inFooter) {
      problems.push(
        `${page.file}: the footer carries no link to ${PAGE_SPECS.privacy.file}. The privacy notice must be reachable from every page — the footer's small print is its only route now that the footer carries no page list.`,
      );
    }
    if (PAGE_SPECS[page.id].carriesForm) {
      const beside = footerAt >= 0 ? page.html.slice(0, footerAt).includes(href) : page.html.includes(href);
      if (!beside) {
        problems.push(
          `${page.file}: carries the form but the privacy notice is not linked next to it. A visitor asked for their details must be able to read what happens to them without leaving the form.`,
        );
      }
    }
  }
  return problems;
}

/**
 * A page never opens by saying its own name twice.
 *
 * §P6.0 of the punch list: `contact.html` carried `<h1>Contact</h1>` from its page head
 * and `<h2>Contact</h2>` from the form section — the same words, one under the other,
 * with the form-delivery notice already saying what the form is. The `services.html`
 * page had already solved it the same way (`the h1 is the offering, so no h2`), and the
 * About page's own body repeated `About {name}` the same way, so the rule is stated once
 * for every page rather than patched per page.
 *
 * The check reads only `<main>`: the footer's `<h2 class="footer-biz">` deliberately
 * repeats the business's name, which on the home page is also the `<h1>`.
 */
export function headingStackProblems(pages: RenderedPage[]): string[] {
  const problems: string[] = [];
  const text = (html: string) => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
  for (const page of pages) {
    const start = page.html.indexOf("<main");
    const end = page.html.indexOf("</main>");
    const main = start >= 0 && end > start ? page.html.slice(start, end) : "";
    const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(main);
    if (!h1) continue;
    const title = text(h1[1]!);
    const repeated = [...main.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].some((m) => text(m[1]!) === title);
    if (repeated) {
      problems.push(
        `${page.file}: a section heading repeats the page's own heading ("${title}"). A page that says its name twice in a row has no heading stack — name the section by what it adds, or drop the heading where the page head already says it (.service: services.html's block carries none for the same reason).`,
      );
    }
  }
  return problems;
}

/**
 * The header's wordmark is the way home — one link, on every page (owner revision #5,
 * 6 Oct 2026).
 *
 * Until this revision the wordmark was a `<p>`: a visitor who had opened a deep page
 * (a demo link arrives at whatever page we sent) had no way back to the home page
 * except the nav's own Home link, which on a phone sits behind the menu. The owner
 * asked for the site's name in the header to be the link home. It is the plainest
 * thing a visitor tries, so it is checked rather than assumed:
 *
 *   - the header carries **exactly one** `<a class="wordmark">`, pointing at the
 *     demo's home file, and it holds the business's name and nothing else — no nested
 *     link, no second target, no `<p class="wordmark">` left behind beside it;
 *   - the page's own nav item still carries `aria-current="page"`, because the
 *     wordmark is not a substitute for the navigation marking where a visitor is.
 *
 * The check reads the rendered header only: a wordmark-shaped link in a footer is not
 * this rule, and the footer deliberately carries no page list.
 */
export function wordmarkLinkProblems(pages: RenderedPage[]): string[] {
  const problems: string[] = [];
  for (const page of pages) {
    const start = page.html.indexOf("<header");
    const end = page.html.indexOf("</header>");
    const header = start >= 0 && end > start ? page.html.slice(start, end) : "";
    const links = [...header.matchAll(/<a\b[^>]*class="wordmark"[^>]*>([\s\S]*?)<\/a>/g)];
    if (/<p\b[^>]*class="wordmark"/.test(header)) {
      problems.push(
        `${page.file}: the header still carries the old <p class="wordmark"> as well as the link (or instead of it). The site's name in the header is one link home — one element, not two.`,
      );
    }
    if (links.length !== 1) {
      problems.push(
        `${page.file}: the header carries ${links.length} wordmark links, not one. The business's name in the header is a single link to ${PAGE_SPECS.index.file} — duplicate or nested targets make the header's own name ambiguous to a screen reader and to a tap.`,
      );
      continue;
    }
    const link = links[0]!;
    if (!link[0].includes(`href="${PAGE_SPECS.index.file}"`)) {
      problems.push(
        `${page.file}: the header wordmark does not point at ${PAGE_SPECS.index.file}, the demo's home page. The name in the header is the way home on every page.`,
      );
    }
    if (/<a\b/i.test(link[1]!)) {
      problems.push(`${page.file}: the header wordmark has a link nested inside it. One target per link.`);
    }
    if (/<[a-z]/i.test(link[1]!) || link[1]!.trim() === "") {
      problems.push(
        `${page.file}: the header wordmark carries markup or nothing at all rather than the business's name in plain text. The header's link text is the business's own name, exactly as the footer prints it.`,
      );
    }
    if (!/<li[^>]*>\s*<a[^>]*aria-current="page"/.test(page.html)) {
      problems.push(
        `${page.file}: no nav item is marked aria-current="page". The wordmark is a link home, not a replacement for the navigation saying which page a visitor is on.`,
      );
    }
  }
  return problems;
}

/**
 * The page of the five-page contract a bundle file belongs to.
 *
 * A per-service contact page (`contact-hot-shave.html`, owner revision #4, 6 Oct 2026)
 * is a **variant of the Contact page**, not a sixth page: same shell, same furniture,
 * same form, one option already chosen. It is the Contact section, so its nav mark, its
 * obligations and its section order are the Contact page's.
 */
function sectionOf(file: string): PageId | null {
  const named = PAGE_IDS.find((id) => PAGE_SPECS[id].file === file);
  if (named) return named;
  return /^contact-.+\.html$/.test(file) ? "contact" : null;
}

/**
 * The page contract and what the navigation says about it (template-system.md checklist
 * #15; WORKFLOW.md rule 6). Three things were true by construction and by nothing else.
 *
 *   - **The five named pages are in the bundle — and nothing else is.** Removing a page
 *     used to fail only for a side reason: something still linked to the file. The bundle
 *     is the five-page contract (`render.ts` `PAGE_SPECS`) plus one `contact-<service>.html`
 *     per recorded service, which is the shape owner revision #4 gave it; a page outside
 *     that shape is a bundle that has quietly outgrown the contract it is checked against.
 *   - **`aria-current="page"` says where the visitor is.** `render.ts` writes it on the nav
 *     entry for the page it is rendering, and deleting it failed nothing at all. Each page
 *     carries exactly one, it sits **inside** the navigation, and it points at the nav
 *     entry for that page's own section — a visitor on `contact-haircut.html` is on the
 *     Contact page, so the mark belongs on `contact.html`.
 *   - **Every nav target is a file this bundle contains.** The host serves flat files, so a
 *     nav link to a page the bundle does not hold is a 404 from the page's most-trusted
 *     control. (`referencedFilesExist` asks the disk the same question after writing; this
 *     one asks the rendered bundle, and refuses links that point at nothing at all.)
 */
export function navProblems(pages: RenderedPage[]): string[] {
  const problems: string[] = [];
  const named = PAGE_IDS.map((id) => PAGE_SPECS[id].file);
  const files = new Set(pages.map((page) => page.file));

  for (const file of named) {
    if (!files.has(file)) {
      problems.push(
        `the bundle contains no ${file}. The page contract is the five named pages (${named.join(", ")}) plus one contact-<service>.html per recorded service — a page that quietly stops being built is a page whose links 404 on a host that serves flat files.`,
      );
    }
  }
  for (const file of files) {
    if (!named.includes(file) && sectionOf(file) === null) {
      problems.push(
        `${file}: a page that is neither one of the five named pages nor a per-service contact page (contact-<service>.html, owner revision #4, 6 Oct 2026). The contract is those pages and nothing else — a new kind of page has to be named in PAGE_SPECS and given its obligations, not slipped into the bundle.`,
      );
    }
  }

  for (const page of pages) {
    const section = sectionOf(page.file);
    if (!section) continue; // already refused above: an unknown page has no section to check
    const navAt = page.html.indexOf('<nav class="site-nav"');
    const navEnd = navAt >= 0 ? page.html.indexOf("</nav>", navAt) : -1;
    const nav = navAt >= 0 && navEnd > navAt ? page.html.slice(navAt, navEnd) : "";
    if (!nav) {
      problems.push(`${page.file}: the header carries no <nav class="site-nav">, so the page has no navigation to check.`);
      continue;
    }

    const marked = [...nav.matchAll(/<a\b[^>]*>/g)].filter((m) => /aria-current="page"/.test(m[0]!));
    const everywhere = [...page.html.matchAll(/aria-current="page"/g)].length;
    if (everywhere === 0) {
      problems.push(
        `${page.file}: no element carries aria-current="page". The navigation has to say which page a visitor is on — on a phone the other pages are behind a menu, and a screen reader otherwise hears five equal links.`,
      );
    } else {
      if (everywhere > 1) {
        problems.push(
          `${page.file}: ${everywhere} elements carry aria-current="page", not one. A page with two "current" entries cannot tell a visitor (or a screen reader) where they are.`,
        );
      }
      if (marked.length === 0) {
        problems.push(
          `${page.file}: the aria-current="page" marker is outside the navigation (<nav class="site-nav">). "Current" describes a page link, not a list item, a heading or a footer line.`,
        );
      }
      for (const m of marked) {
        const href = /\bhref="([^"]*)"/.exec(m[0]!)?.[1] ?? "";
        if (href.split(/[?#]/)[0] !== PAGE_SPECS[section].file) {
          problems.push(
            `${page.file}: the nav entry marked aria-current="page" points at ${href || "nothing"}, not ${PAGE_SPECS[section].file} — this page's own section. A per-service contact page is the Contact page, so its mark belongs on ${PAGE_SPECS.contact.file}.`,
          );
        }
      }
    }

    for (const m of nav.matchAll(/<a\b[^>]*href="([^"]*)"/g)) {
      const target = m[1]!.split(/[?#]/)[0]!;
      if (!files.has(target)) {
        problems.push(
          `${page.file}: the navigation links to ${target}, which this bundle does not contain. Every nav link is a page the bundle holds — on a host that serves flat files, anything else is a 404 from the page's most-trusted control.`,
        );
      }
    }
  }

  return problems;
}

/**
 * The phone menu is the four page links the owner named, opened by a named control
 * (WORKFLOW.md rule 11; owner revision, 6 Oct 2026 — owed by the session that wired it).
 *
 * The menu is a pure-CSS `<details>` whose summary is a 44×44px hamburger, and the
 * designer wired it in the previous session without a build check, which is the state
 * rule 11 forbids: a rule that lives only in prose rots. What this refuses:
 *
 *   - **anything but the four links** the owner named (Home, Services, About, Contact,
 *     in that order). A fifth row is a menu that has quietly become the footer's page
 *     list again;
 *   - **a control with no accessible name**. Three lines are not a label: the summary
 *     carries `aria-label` and a visually-hidden word, and losing both leaves an
 *     icon-only control a screen reader cannot read;
 *   - **a privacy link that is not marked phone-hidden.** The notice stays out of the
 *     phone menu and reachable from the footer's small print on every page — which
 *     `privacyLinkProblems` checks separately — and it keeps its place in the desktop
 *     row, so the wide layout is unchanged. Un-hiding it in the phone panel would put a
 *     fifth row in a menu the owner asked to hold four.
 *
 * The stylesheet is checked too when it is passed in: the class only means anything if
 * the phone rule hides it and the desktop block restores it.
 */
export function phoneMenuProblems(pages: RenderedPage[], css = ""): string[] {
  const problems: string[] = [];
  const menuFiles = PAGE_IDS.filter((id) => id !== "privacy").map((id) => PAGE_SPECS[id].file);
  let sawMenu = false;

  for (const page of pages) {
    const at = page.html.indexOf('<details class="site-menu">');
    if (at < 0) {
      problems.push(
        `${page.file}: the header carries no phone menu (<details class="site-menu">). Phones need the four page links behind a control — the desktop row is hidden from 48rem only.`,
      );
      continue;
    }
    sawMenu = true;
    const details = page.html.slice(at, page.html.indexOf("</details>", at));
    const summary = /<summary([^>]*)>([\s\S]*?)<\/summary>/.exec(details);
    if (!summary) {
      problems.push(`${page.file}: the phone menu's control is not a <summary>, so it cannot be opened without JavaScript.`);
    } else {
      const aria = /\baria-label="([^"]*)"/.exec(summary[1]!)?.[1]?.trim() ?? "";
      const spoken = /<span[^>]*class="visually-hidden"[^>]*>([^<]*)<\/span>/.exec(summary[2]!)?.[1]?.trim() ?? "";
      const text = summary[2]!.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
      if (!aria && !spoken && !text) {
        problems.push(
          `${page.file}: the phone menu's control has no accessible name — neither aria-label nor a visually-hidden word inside it. A hamburger is three lines, which a screen reader reads as nothing.`,
        );
      }
    }

    const navAt = page.html.indexOf('<nav class="site-nav"');
    const nav = navAt >= 0 ? page.html.slice(navAt, page.html.indexOf("</nav>", navAt)) : "";
    if (!nav) {
      problems.push(`${page.file}: the header carries no navigation beside the phone menu's control, so the menu opens onto nothing.`);
      continue;
    }
    const rows = [...nav.matchAll(/<li([^>]*)>\s*<a\s[^>]*href="([^"]*)"/g)].map((m) => ({ attrs: m[1] ?? "", file: m[2]! }));
    const phoneRows = rows.filter((r) => !/nav-item--desktop/.test(r.attrs));
    const got = phoneRows.map((r) => r.file);
    if (got.join(",") !== menuFiles.join(",")) {
      problems.push(
        `${page.file}: the phone menu carries [${got.join(", ") || "nothing"}], not the four links the owner named [${menuFiles.join(", ")}] (WORKFLOW.md rule 11). A fifth row, a missing page or a reordered menu is a menu nobody approved — and Privacy belongs to the footer's small print on a phone, not here.`,
      );
    }
    const privacy = rows.filter((r) => r.file === PAGE_SPECS.privacy.file);
    if (privacy.length !== 1) {
      problems.push(`${page.file}: the navigation carries ${privacy.length} links to ${PAGE_SPECS.privacy.file}, not one. The notice is reachable from the footer on every page and once in the desktop row.`);
    } else if (!/nav-item--desktop/.test(privacy[0]!.attrs)) {
      problems.push(
        `${page.file}: the privacy link in the nav is no longer marked phone-hidden (class="nav-item--desktop"), so it appears in the phone menu as a fifth row. The notice stays reachable from the footer's small print on a phone, and in the desktop row.`,
      );
    }
  }

  if (sawMenu && css) {
    if (!/\.site-nav\s+li\.nav-item--desktop\s*\{\s*display:\s*none;?\s*\}/.test(css)) {
      problems.push(
        'the stylesheet no longer hides the nav\'s phone-hidden items (".site-nav li.nav-item--desktop { display: none; }"), so the privacy link is back in the phone menu whatever the markup says.',
      );
    }
    if (!/@media\s*\(min-width:\s*48rem\)[\s\S]*\.site-nav li\.nav-item--desktop \{ display: block; \}/.test(css)) {
      problems.push('the stylesheet hides the privacy link at every width: the desktop row must restore it (".site-nav li.nav-item--desktop { display: block; }" inside the 48rem block).');
    }
  }

  return problems;
}

/* ------------------------------------- the home header, sitting on the hero photograph */

/** The class the home page's `html` element carries to put the header on the picture. */
export const HEADER_OVERLAY_CLASS = "page--index";
/**
 * White text on the header's wash must reach this, over **the lightest pixel a
 * photograph can hold** — the picture behind the header is unknown at build time, so the
 * floor is measured against a wash composited over pure white and cannot depend on it.
 */
export const WASH_TEXT_CONTRAST = 5.6;
/** A control's own boundary — and the focus ring — against the wash. */
export const WASH_CONTROL_CONTRAST = 3;
/** A label inside a filled control, against that fill. */
const LABEL_CONTRAST = 4.5;

type Rgb = [number, number, number];

/**
 * Whether a colour is the **ink** these treatments are mixed from: a near-black, the way
 * the header's own scrim test reads "the hero's ink is ink". Used by the header's scrim
 * clauses and by the ghost treatment's state fills, so one threshold serves both.
 */
const isInk = (rgb: Rgb): boolean => relativeLuminance(rgb) <= 0.05;

/** WCAG relative luminance of an 8-bit sRGB colour. */
function relativeLuminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The WCAG contrast ratio between two opaque colours. */
function contrastRatio(one: Rgb, two: Rgb): number {
  const a = relativeLuminance(one);
  const b = relativeLuminance(two);
  const [hi, lo] = a > b ? [a, b] : [b, a];
  return (hi + 0.05) / (lo + 0.05);
}

/** The rgba() stops a declaration holds, each with the alpha it composites at. */
function rgbaStops(declaration: string): { rgb: Rgb; alpha: number }[] {
  return [...declaration.matchAll(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(\.?\d+)\s*)?\)/g)].map(
    (m) => ({
      rgb: [Number(m[1]), Number(m[2]), Number(m[3])] as Rgb,
      alpha: m[4] === undefined ? 1 : Number(m[4]),
    }),
  );
}

/** A translucent colour over an opaque one: what a wash looks like over a pixel. */
function overOpaque(fg: { rgb: Rgb; alpha: number }, bg: Rgb): Rgb {
  return fg.rgb.map((value, i) => Math.round(value * fg.alpha + bg[i]! * (1 - fg.alpha))) as Rgb;
}

/**
 * Every `selector { declarations }` in a stylesheet, at any depth, with the at-rule it
 * sits in — so a width block can be told from the base rules, and nothing is read as a
 * base rule that is not. Comments are removed first: they are prose, not CSS.
 */
function overlayStyleRules(css: string, at = ""): { selector: string; body: string; at: string }[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: { selector: string; body: string; at: string }[] = [];
  let i = 0;
  while (i < clean.length) {
    const open = clean.indexOf("{", i);
    if (open < 0) break;
    const selector = clean.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    for (; j < clean.length && depth > 0; j += 1) {
      if (clean[j] === "{") depth += 1;
      else if (clean[j] === "}") depth -= 1;
    }
    const inner = clean.slice(open + 1, j - 1);
    if (selector.startsWith("@")) rules.push(...overlayStyleRules(inner, selector));
    else if (selector !== "") rules.push({ selector, body: inner, at });
    i = j;
  }
  return rules;
}

/** property → value for one rule's declarations, the later one winning, as CSS does. */
function overlayDeclarations(body: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const chunk of body.split(";")) {
    const at = chunk.indexOf(":");
    if (at < 0) continue;
    const property = chunk.slice(0, at).trim().toLowerCase();
    const value = chunk.slice(at + 1).trim();
    if (property !== "") out.set(property, value);
  }
  return out;
}

/** The declarations that reach one selector, merged across the rules that match it. */
function overlayRuleDeclarations(
  rules: { selector: string; body: string }[],
  matches: (selector: string) => boolean,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const rule of rules) {
    if (!matches(rule.selector)) continue;
    for (const [property, value] of overlayDeclarations(rule.body)) out.set(property, value);
  }
  return out;
}

/**
 * The declarations that reach a control **in one interaction state**, resolved the way the
 * browser resolves them: a rule whose selector names `:hover` or `:active` applies only in
 * that state, and every other matching rule applies in all of them, later rules winning the
 * property. Reading the rules one at a time instead is how a treatment gets refused for a
 * declaration the cascade has already overridden — a review treatment is painted by rules
 * appended at the end of the stylesheet, on purpose, so it wins by order and not by weight.
 */
function stateDeclarations(
  rules: { selector: string; body: string }[],
  state: "rest" | "hover" | "active" | "focus-visible",
): Map<string, string> {
  const STATES = ["hover", "active", "focus-visible"] as const;
  return overlayRuleDeclarations(
    rules.filter((rule) => {
      const named = STATES.filter((one) => rule.selector.includes(`:${one}`));
      return named.length === 0 || (state !== "rest" && named.includes(state));
    }),
    () => true,
  );
}

/**
 * The paint a browser gives a control carrying exactly `classes` **at rest**, resolved the way
 * the browser resolves it: the most specific declaration wins, and at equal specificity the one
 * later in the document. `stateDeclarations` deliberately does not do this — it merges the
 * treatment's own appended rules in document order, which is how the treatment is meant to win —
 * so this is a second, narrower reader for the one question that needs the browser's answer:
 * **is a control of the button family still painted as the filled pill?**
 *
 * A rule counts when its last compound is built only from classes the element carries and
 * nothing else (no element, id or attribute), and when no earlier compound names a class in
 * `skip` — a rule scoped to `.hero-actions` cannot paint the CTA band's action. A rule naming an
 * interaction pseudo-class is skipped: this reads the resting state. A `border` shorthand counts
 * as a `border-color` declaration, because the cascade does not care which of the two a rule
 * writes.
 */
export function restPaintOf(
  rules: { selector: string; body: string }[],
  classes: string[],
  skip: string[] = [],
): Map<string, string> {
  const own = new Set(classes);
  const best = new Map<string, { value: string; weight: number; order: number }>();
  const put = (property: string, value: string, weight: number, order: number) => {
    const current = best.get(property);
    if (!current || weight > current.weight || (weight === current.weight && order >= current.order)) {
      best.set(property, { value, weight, order });
    }
  };
  rules.forEach((rule, index) => {
    for (const part of selectorList(rule.selector)) {
      if (/:(?:hover|active|focus-visible)\b/.test(part)) continue;
      if (skip.some((one) => part.includes(one))) continue;
      const compounds = part.split(/\s+/).filter(Boolean);
      const last = compounds[compounds.length - 1] ?? "";
      const named = [...last.matchAll(/\.([\w-]+)/g)].map((m) => m[1]!);
      if (named.length === 0 || !named.every((one) => own.has(one))) continue;
      // The compound carries nothing but those classes.
      if (last.replace(/\.[\w-]+/g, "").trim() !== "") continue;
      const weight = [...part.matchAll(/[.:#]/g)].length;
      const body = overlayDeclarations(rule.body);
      for (const [property, value] of body) put(property === "background-color" ? "background" : property, value, weight, index);
      if (!body.has("border-color") && body.has("border")) put("border-color", borderColour(body.get("border")!), weight, index);
    }
  });
  const out = new Map<string, string>();
  for (const [property, one] of best) out.set(property, one.value);
  return out;
}

/**
 * The colour inside a `border` shorthand: the width and the style come off, and what is left
 * is the colour (`1px solid var(--ink)` → `var(--ink)`). A shorthand is how the stylesheet
 * declares a control's outline, so the checks read it rather than requiring a longhand no
 * rule here writes.
 */
const borderColour = (shorthand: string): string =>
  shorthand
    .replace(/^\s*[\d.]+(?:px|rem)\s+/, "")
    .replace(/^(?:solid|dashed|dotted|double|none)\s+/i, "")
    .trim();

/** The selectors in one rule's list, trimmed. */
const selectorList = (selector: string): string[] => selector.split(",").map((part) => part.trim());

/** A colour value as an opaque rgb triple: hex, or one of the stylesheet's own tokens. */
function overlayColour(value: string, tokens: Map<string, string>): Rgb | null {
  const text = value.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex) {
    const digits = hex[1]!;
    const parts =
      digits.length === 3
        ? [...digits].map((c) => parseInt(c + c, 16))
        : [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16));
    return parts as Rgb;
  }
  if (/^white$/i.test(text)) return [255, 255, 255];
  if (/^black$/i.test(text)) return [0, 0, 0];
  const token = /^var\(\s*(--[\w-]+)\s*\)$/.exec(text);
  if (token) {
    const inner = tokens.get(token[1]!) ?? "";
    return inner !== "" && inner !== text ? overlayColour(inner, tokens) : null;
  }
  return null;
}


/**
 * The home page's header, sitting on the hero photograph (owner retouch, 6 Oct 2026) — as
 * a rule the build enforces (WORKFLOW.md rule 6: a page rule that lives only in prose or a
 * comment rots, and this one is CSS-wide while the safety of one page depends on the scope
 * of another).
 *
 * The owner has now rejected **two** header shapes in one day: the flat dark wash, and then
 * the bare box ruled off by a light hairline at each edge. What this check requires is the
 * third: **a scrim of the hero's own ink that eases out of the picture** — a background
 * treatment that flows into the hero, with no separator at either edge.
 *
 * What it refuses:
 *
 *   1. **the overlay class anywhere but the home page** — `page--index` puts the header
 *      on a photograph, and an inner page has none: white text on white paper;
 *   2. **an overlay declaration that is not scoped to that class** — a shared grid cell,
 *      a wash, white text, a white action, a white focus ring or a stacking order that
 *      reaches the header of a page with no photograph behind it;
 *   3. **a header and a page body that are not in the same definite cell**. They must
 *      share one row *and* one explicit column: a row without a column lets
 *      auto-placement start a second, implicit column — sized by its content, leaving the
 *      real one nothing — and the photograph then runs beside the header, not under it;
 *   4. **a header box with no scrim on it** — with the hairlines gone the scrim is the
 *      only thing between white type and an unknown photograph — **or a scrim that is not
 *      the hero's ink** (a light veil, a grey, the accent), **or one too light where the
 *      type lands**, measured rather than asserted: every stop in the box's top 70% is
 *      composited over pure white (the lightest pixel a photograph can hold) and white
 *      text must reach 5.6:1 on the result;
 *   5. **a scrim that does not flow**: one that is still painting at the header's bottom
 *      edge (the band the owner rejected, drawn by the alpha instead of a rule), one that
 *      deepens again as it descends, one that starts below its own top edge, or one whose
 *      paper surface shows through the transparent tail because the background colour was
 *      never switched off;
 *   6. **a hairline at either edge, or on any other side** — top, right, bottom, left.
 *      The two separators the owner rejected are refused outright, *including the base
 *      rule's own* `border-bottom: var(--rule)`: on the home page the scoped `border: 0`
 *      is the only thing switching that 1px light line off, so its removal is a failure
 *      of this check rather than a cosmetic edit;
 *   7. **a shadow, a blur or a filter standing in for an edge** — a box-shadow is an edge
 *      and a backdrop blur is a panel by another name, both of which the owner refused;
 *   8. **an action or a focus ring that disappears into the scrim**, and a label that
 *      disappears into its own fill: 3:1 for a control's edge and the ring, 4.5:1 for
 *      text inside the fill. The header's action is deliberately off the ink pill — it is
 *      the white one on the scrim — and it is the only element in the header wearing the
 *      button treatment (`headerActionProblems` refuses a second one);
 *   9. **header text with no colour to inherit**: the wordmark's rule is color: inherit,
 *      and that is the only reason the header's colour reaches the business name;
 *  10. **a header that stretches down the photograph or sinks under it**: it must be
 *      pushed to the top of its cell and stack above the picture, and the base header
 *      must stay positioned or the stacking does nothing;
 *  11. **white navigation over a panel whose surface has gone**: the wide row's links go
 *      white on the scrim, the phone panel's stay dark on its own opaque surface;
 *  12. **the phone header's two rows flattened**: the wordmark's half-row basis, the 44px
 *      hamburger and the 44px action are what make it two rows, and a third row is a
 *      layout the owner signed off.
 *
 * What it deliberately does **not** claim: the row *count* and the header's height are
 * rendered boxes, and no stylesheet assertion measures a box. Those numbers are taken in
 * a browser at 320/360/390/420px and reported with the change; this pins the mechanism
 * that produces them, and the CSS-derived contrast of the scrim.
 */
export function headerOverlayProblems(
  pages: RenderedPage[],
  css = "",
  /**
   * What this build decided about the **ghost controls** (`ghost-controls.ts`, owner
   * direction 10 Oct 2026). Absent — the default, and every published build — means the
   * header's action is the filled pill and clause 6 below is the clause it always was.
   */
  ghost: GhostControlsDecision | null = null,
): string[] {
  const problems: string[] = [];
  const overlay = `.${HEADER_OVERLAY_CLASS}`;
  const white: Rgb = [255, 255, 255];

  /* 1. The overlay class is on the home page and nowhere else. */
  for (const page of pages) {
    const classes = (/<html[^>]*\bclass="([^"]*)"/.exec(page.html)?.[1] ?? "").split(/\s+/).filter(Boolean);
    const isHome = page.file === PAGE_SPECS.index.file;
    const carries = classes.includes(HEADER_OVERLAY_CLASS);
    if (isHome && !carries) {
      problems.push(
        `${page.file}: the home page does not carry class="${HEADER_OVERLAY_CLASS}", so the header and the hero photograph are back in two rows and the white band between the banner and the picture is back (owner retouch, 6 Oct).`,
      );
    }
    if (!isHome && carries) {
      problems.push(
        `${page.file}: class="${HEADER_OVERLAY_CLASS}" is on a page with no hero. It puts the header on a wash over paper — white text on white — and the overlaid header belongs to the home page alone (owner retouch, 6 Oct).`,
      );
    }
  }

  // The marking half is checked on the pages alone; everything below it is a claim about
  // the stylesheet and needs the one the bundle ships. A caller with no stylesheet gets no
  // stylesheet half — the convention `phoneMenuProblems` already sets — and the build
  // itself always passes one (`headerOverlayProblems(pages, vars.css ?? "")`). Honest
  // limit, stated rather than hidden: a caller that forgets it is unchecked here.
  if (css === "") return problems;

  const all = overlayStyleRules(css);
  const base = all.filter((rule) => rule.at === "");
  const wide = all.filter((rule) => /min-width:\s*48rem/.test(rule.at));
  const scoped = (selector: string) => selector.includes(overlay);
  const mentionsHeader = (selector: string) => /\.site-header\b|(^|[\s,>+~])(body|main)\b/.test(selector);
  const tokens = overlayRuleDeclarations(base, (selector) => selector === ":root");

  /* 2. No overlay declaration may reach a header with no photograph behind it. */
  for (const rule of all) {
    if (scoped(rule.selector) || !mentionsHeader(rule.selector)) continue;
    const hit = OVERLAY_MARKS.find((mark) => mark.re.test(rule.body));
    if (hit) {
      problems.push(
        `the stylesheet puts ${hit.what} on "${rule.selector}", which is not scoped to ${overlay}. An inner page has no photograph behind its header, so the overlaid header is the home page's alone.`,
      );
    }
  }

  /* 3. The header and the page body share one definite grid cell. */
  const cell = (selector: string) => {
    const declared = overlayRuleDeclarations(base, (one) => one === selector);
    const area = declared.get("grid-area");
    if (area) {
      const [row = "", column = ""] = area.split("/").map((part) => part.trim());
      return { row, column };
    }
    return { row: (declared.get("grid-row") ?? "").trim(), column: (declared.get("grid-column") ?? "").trim() };
  };
  const definite = (value: string) => value !== "" && value !== "auto";
  const place = { header: cell(`${overlay} .site-header`), main: cell(`${overlay} main`) };
  const bodyGrid = overlayRuleDeclarations(base, (selector) => selector === `${overlay} body`).get("display") ?? "";
  if (bodyGrid !== "grid") {
    problems.push(
      `the home page's body is not a grid (${overlay} body { display: grid }): the header and the page body cannot share a cell, so the photograph starts below the header again and the white band is back.`,
    );
  }
  if (![place.header.row, place.header.column, place.main.row, place.main.column].every(definite)) {
    problems.push(
      `the home header and the page body are not both placed in one definite row and column (${overlay} .site-header and ${overlay} main: got header ${place.header.row || "auto"}/${place.header.column || "auto"}, main ${place.main.row || "auto"}/${place.main.column || "auto"}). A row without a column lets auto-placement start a second, implicit column — sized by its content, leaving the real one nothing — and the photograph then runs beside the header instead of up to the banner.`,
    );
  } else if (place.header.row !== place.main.row || place.header.column !== place.main.column) {
    problems.push(
      `the home header (${place.header.row}/${place.header.column}) and the page body (${place.main.row}/${place.main.column}) are placed in different cells, so the header is not on the photograph: the hero must start at the banner's bottom edge, behind the header.`,
    );
  }

  /* 4. The header takes the top of the cell and stacks above the picture. */
  const headerDecls = overlayRuleDeclarations(base, (selector) => selector === `${overlay} .site-header`);
  if ((headerDecls.get("align-self") ?? "").trim() !== "start") {
    problems.push(
      `the home header is not pushed to the top of its cell (align-self: start): as a grid item it stretches to the whole row, so its wash would run down the photograph instead of sitting on it.`,
    );
  }
  if (!(Number(headerDecls.get("z-index") ?? "") >= 1)) {
    problems.push(
      `the home header does not stack above the photograph (a z-index of 1 or more in ${overlay} .site-header): the hero is painted after it, so the wash, the white text and the action all disappear under the picture.`,
    );
  }
  if (!/(relative|absolute|fixed|sticky)/.test(overlayRuleDeclarations(base, (one) => one === ".site-header").get("position") ?? "")) {
    problems.push(
      "the header is no longer positioned (position: relative in the base .site-header rule), so the home page's z-index does nothing and the photograph covers the header.",
    );
  }

  /* 5. The surface: a scrim of the hero's own ink that eases out of the picture.
     This replaces the clause that used to refuse every background on this box. The owner
     rejected both earlier shapes on 6 Oct 2026 — first the flat dark wash, then the bare
     box ruled off by a hairline at each edge — and asked for a clean background treatment
     that flows into the hero with no separator at either edge. So the surface is required
     now, and required to be a particular *shape*: a top-to-bottom scrim of the hero's ink,
     strong enough where the type lands, reaching alpha 0 at the header's bottom edge —
     which is what "flows into the hero" means mechanically. The header's last pixel is the
     hero's pixel, so there is no edge for an eye to find. */
  const merged = overlayRuleDeclarations(base, (one) => one === ".site-header" || one === `${overlay} .site-header`);
  const shorthand = (merged.get("background") ?? "").trim();
  const declaredImage = (merged.get("background-image") ?? "").trim();
  const image = /gradient\(/.test(declaredImage) ? declaredImage : shorthand;
  // A `background` shorthand carrying the gradient declares its own background-image and
  // leaves the colour at its initial transparent, so it needs no separate switch-off.
  const bgColour = (
    merged.get("background-color") ?? (/gradient\(/.test(shorthand) ? "transparent" : shorthand)
  ).trim();
  /** The ink the hero's own scrim is mixed from is near-black; anything lighter is a veil. */
  const inkIsInkish = isInk;
  const whiteOn = (stop: { rgb: Rgb; alpha: number }) => contrastRatio(white, overOpaque(stop, white));
  /** The last 30% of the box is the fade into the picture. */
  const TYPE_BAND = 0.7;
  let scrimStops: { rgb: Rgb; alpha: number }[] = [];
  let scrimPositions: number[] = [];
  const gradient = /^linear-gradient\(\s*180deg\s*,([\s\S]*)\)$/.exec(image);
  if (!gradient) {
    problems.push(
      `the home header has no surface of its own (${overlay} .site-header { background-image: linear-gradient(180deg, …) }): the white wordmark, the wide row's links and the action sit straight on an unknown photograph, which is as low as 1.7:1 anywhere and 4.2:1 over the lightest photograph this build has built (northshore, 360px, 6 Oct 2026 — below AA). The scrim is what carries the type now (owner, 6 Oct 2026).`,
    );
  } else {
    const body = gradient[1]!;
    scrimStops = rgbaStops(body);
    scrimPositions = [...body.matchAll(/([\d.]+)%/g)].map((m) => Number(m[1]));
    const where = (index: number) =>
      scrimPositions[index] === undefined ? `stop ${index + 1} of ${scrimStops.length}` : `${scrimPositions[index]}%`;
    if (scrimStops.length < 2 || scrimPositions.length !== scrimStops.length) {
      problems.push(
        `the home header's scrim is not a set of stops this build can read (${overlay} .site-header { background-image: ${image} }): every stop needs the ink and the position it sits at — rgba(10, 12, 14, .64) 70% — or the contrast it leaves under the type is unknown.`,
      );
    } else {
      const stray = scrimStops.findIndex((stop) => !inkIsInkish(stop.rgb));
      if (stray >= 0) {
        const stop = scrimStops[stray]!;
        problems.push(
          `the home header's scrim is not mixed from the hero's own ink (rgb(${stop.rgb.join(", ")}) at ${where(stray)}): a scrim in another colour — a light veil, a grey, the accent — reads as a panel laid over the picture rather than the picture darkening, and white type on a light one is unreadable. The hero's own scrim is rgba(10, 12, 14, …); this one continues it.`,
        );
      }
      for (const [index, stop] of scrimStops.entries()) {
        const position = scrimPositions[index]!;
        // The band the type can land in is the top 70% of the box: from the wordmark's row
        // (and the wide row's links and the action on a desktop) down to the fade.
        if (position > TYPE_BAND * 100) continue;
        if (whiteOn(stop) < WASH_TEXT_CONTRAST) {
          problems.push(
            `the home header's scrim is too light where the type lands (${where(index)}: rgba(${stop.rgb.join(", ")}, ${stop.alpha}) leaves white text ${whiteOn(stop).toFixed(2)}:1 over the lightest pixel a photograph can hold): the band the wordmark, the wide row's links and the action sit in — the box's top ${TYPE_BAND * 100}% — needs ${WASH_TEXT_CONTRAST}:1, which this build measures rather than asserts.`,
          );
        }
      }
      const last = scrimStops[scrimStops.length - 1]!;
      const lastPosition = scrimPositions[scrimPositions.length - 1]!;
      if (lastPosition < 100 || last.alpha > 0.02) {
        problems.push(
          `the home header's scrim does not reach the picture (its last stop is ${where(scrimStops.length - 1)}: rgba(${last.rgb.join(", ")}, ${last.alpha})). A scrim still painting at the header's bottom edge draws that edge — the band the owner rejected on 6 Oct 2026 — so it has to end at alpha 0 on the box's last pixel for the picture to flow into it.`,
        );
      }
      const rising = scrimStops.findIndex((stop, index) => index > 0 && stop.alpha > scrimStops[index - 1]!.alpha + 0.01);
      if (rising > 0) {
        problems.push(
          `the home header's scrim deepens as it goes down (${where(rising)} is heavier than ${where(rising - 1)}): a scrim that comes back after easing out reads as two surfaces with a seam between them, which is the band this build refuses. It may only get lighter as it descends.`,
        );
      }
      if (scrimPositions[0] !== 0) {
        problems.push(
          `the home header's scrim does not start at its top edge (its first stop is at ${where(0)}): above that stop a gradient holds its first colour, so the header's top ${scrimPositions[0]}% is painted by a stop the contrast clauses never read.`,
        );
      }
    }
  }
  if (!/^(none|transparent|initial|unset|0)$/i.test(bgColour) && !/gradient\(/.test(bgColour)) {
    problems.push(
      `the home header paints an opaque background colour under its scrim (background-color: ${bgColour || "nothing"} reaching ${overlay} .site-header). The base .site-header rule paints --paper and the scrim's tail is transparent, so the paper shows through as a white band along the header's bottom edge. The switch-off is background-color: transparent.`,
    );
  }

  /* 6. No hairline at either edge — the shape the owner rejected on 6 Oct 2026. */
  const homeRule = overlayRuleDeclarations(base, (one) => one === `${overlay} .site-header`);
  const baseRule = overlayRuleDeclarations(base, (one) => one === ".site-header");
  const off = (value: string) => value.trim() === "" || /^(0|0px|none|initial|unset)$/i.test(value.trim());
  const homeShorthand = (homeRule.get("border") ?? "").trim();
  for (const side of ["top", "right", "bottom", "left"] as const) {
    // Which declaration decides this side, by the cascade: the home rule's own longhand
    // beats its own shorthand, which beats the base rule's longhand. The check walks that
    // order because the base `.site-header` rule ends in `border-bottom: var(--rule)` — a
    // 1px #E6E2DA hairline — and the scoped border: 0 is the only thing switching it off.
    // Reading the merged declarations alone would report that hairline on a correct build.
    const home = (homeRule.get(`border-${side}`) ?? homeRule.get(`border-${side}-width`) ?? "").trim();
    if (home !== "") {
      if (!off(home)) {
        problems.push(
          `the home header carries a hairline on its ${side} edge (${overlay} .site-header { border-${side}: ${home} }). The owner rejected the ruled-off band on 6 Oct 2026: no separator at the header/hero or header/disclaimer edge — the scrim alone delimits the box, and it ends at alpha 0 so the picture runs into it.`,
        );
      }
      continue;
    }
    if (!off(homeShorthand)) {
      problems.push(
        `the home header carries a hairline through its border shorthand (${overlay} .site-header { border: ${homeShorthand} }), which draws on all four sides. The owner rejected the ruled-off band on 6 Oct 2026: the scrim alone delimits the box.`,
      );
      continue;
    }
    if (homeShorthand !== "") continue;
    const inherited = (baseRule.get(`border-${side}`) ?? baseRule.get(`border-${side}-width`) ?? "").trim();
    if (!off(inherited)) {
      problems.push(
        `the home header is not switched out of the base header's own rule (border-${side}: ${inherited} from .site-header reaching ${overlay} .site-header). That is the 1px light rule the owner rejected on 6 Oct 2026 drawn straight back in at the header/${side === "top" ? "disclaimer" : side === "bottom" ? "hero" : "side"} edge; the scoped border: 0 is what switches it off.`,
      );
    }
  }
  const SCUM: { property: string; what: string }[] = [
    { property: "box-shadow", what: "a shadow around its box" },
    { property: "backdrop-filter", what: "a blur over the picture behind it" },
    { property: "filter", what: "a filter over the picture behind it" },
  ];
  for (const entry of SCUM) {
    const declared = (merged.get(entry.property) ?? "").trim();
    if (declared === "" || /^(none|initial|unset|0)$/i.test(declared)) continue;
    problems.push(
      `the home header carries ${entry.what} again (${entry.property}: ${declared} reaching ${overlay} .site-header). The box is delimited by the scrim alone (owner, 6 Oct 2026): a shadow is an edge, and a blur is a panel by another name.`,
    );
  }
  // The header has a surface again, so the clauses below that measure a control, a ring or
  // a link against it are live rather than inert: every one of them is judged against the
  // lightest pixel that surface can hold — the band's weakest stop over pure white.
  const bandAlphas = scrimStops
    .filter((_, index) => (scrimPositions[index] ?? 0) <= TYPE_BAND * 100)
    .map((stop) => stop.alpha);
  const washOverWhite: Rgb | null = bandAlphas.length
    ? overOpaque({ rgb: [10, 12, 14], alpha: Math.min(...bandAlphas) }, white)
    : null;

  /* 7. The glyph-level device that replaces the wash. Text colour, then the halo. */
  const headerInk = overlayColour(headerDecls.get("color") ?? "", tokens);
  if (!headerInk) {
    problems.push(
      `${overlay} .site-header declares no readable text colour (its own, not an inherited one): with the wash gone the body colour sits straight on the photograph at 1.7:1.`,
    );
  } else if (relativeLuminance(headerInk) < 0.75) {
    problems.push(
      `the home header's text colour is rgb(${headerInk.join(", ")}) — ${(relativeLuminance(headerInk) * 100).toFixed(0)}% of the luminance of white — while the header's own type is white on an unknown photograph: a mid or dark ink here is unreadable over half the pictures a demo can carry.`,
    );
  }
  const shadowDecl = (
    overlayRuleDeclarations(base, (selector) => selector === `${overlay} .site-header .wordmark`).get("text-shadow") ?? ""
  ).trim();
  const shadow = /(-?[\d.]+)(?:px)?\s+(-?[\d.]+)(?:px)?\s+([\d.]+)(?:px)?\s+rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\.?\d+))?\s*\)/.exec(shadowDecl);
  if (!shadow) {
    problems.push(
      `the wordmark declares no text shadow (${overlay} .site-header .wordmark { text-shadow: … }). With the wash gone nothing sits between white type and the photograph, and a soft ink halo behind the glyphs is the whole of the legibility device now.`,
    );
  } else {
    const inkish = relativeLuminance([Number(shadow[4]), Number(shadow[5]), Number(shadow[6])]);
    const alpha = shadow[7] === undefined ? 1 : Number(shadow[7]);
    const blur = Number(shadow[3]);
    if (inkish > 0.2) {
      problems.push(
        `the wordmark's text shadow is not ink (rgb(${shadow[4]}, ${shadow[5]}, ${shadow[6]}) is a light halo): a light shadow behind white glyphs over a photograph does nothing at all.`,
      );
    } else if (alpha < 0.4 || blur < 1 || blur > 4) {
      problems.push(
        `the wordmark's text shadow is too weak to be the legibility device (alpha ${alpha}, blur ${blur}px): under 0.4 alpha the glyph edges stay on the photograph's own pixels, and over 4px of blur the halo smears into a shadow the header's design refuses.`,
      );
    }
  }
  if ((overlayRuleDeclarations(base, (selector) => selector === ".wordmark").get("color") ?? "").trim() !== "inherit") {
    problems.push(
      "the wordmark no longer inherits its colour (.wordmark { color: inherit }): that inheritance is the only reason the home header's legible colour reaches the business name, so the wordmark would keep the body colour on the wash.",
    );
  }

  /* 6. The action: the white pill on the wash, painted by a rule that names it. */
  const actionRules = base.filter(
    (rule) => scoped(rule.selector) && /\.site-header\b/.test(rule.selector) && selectorList(rule.selector).some((one) => one.includes(".call-button")),
  );
  const paint = (rule: { body: string }) => {
    const declared = overlayDeclarations(rule.body);
    return declared.has("background") || declared.has("background-color");
  };
  const resting = actionRules.filter((rule) => !/:hover/.test(rule.selector));
  /** Whether this build paints the ghost controls (owner direction, 10 Oct 2026). */
  const ghostOn = ghost?.enabled === true;
  // The chip exemption that used to live here (`:not(.call-button--muted)`) has moved to
  // where the thing it protected lives: there is no second .call-button in the header to
  // exempt any more, and `headerActionProblems` now refuses one in the markup — the place
  // a dead chip would reappear.
  const painted = resting.filter(paint);
  const ink = overlayColour(tokens.get("--ink") ?? "", tokens) ?? ([22, 24, 27] as Rgb);
  const inkOnWash = washOverWhite ? contrastRatio(ink, washOverWhite) : null;
  if (ghostOn) {
    /* The **ghost** action (owner direction, 10 Oct 2026): transparent, so its boundary is
       its own outline rather than a fill, and its label sits straight on the wash. The
       standards do not move — 3:1 for the boundary, 4.5:1 for the text — only the
       declaration each is read from: `border-color` instead of the fill for the boundary,
       and the text colour instead of the label-inside-the-fill pair. */
    const atRest = actionRules.filter((rule) => !/:(hover|active|focus-visible)/.test(rule.selector));
    const declared = overlayRuleDeclarations(atRest, () => true);
    const restFill = (declared.get("background") ?? declared.get("background-color") ?? "").trim();
    if (!/^(transparent|none|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\))$/i.test(restFill)) {
      problems.push(
        `the home header's action is not transparent at rest (background: ${restFill || "nothing declared"}): the ghost the owner asked for on 10 Oct 2026 is a control with no fill, and its boundary is its outline.`,
      );
    }
    const boundary = overlayColour(declared.get("border-color") ?? "", tokens);
    const ghostLabel = overlayColour(declared.get("color") ?? "", tokens);
    if (!boundary) {
      problems.push(
        `the home header's ghost declares an outline colour this build cannot read (border-color: ${declared.get("border-color") ?? "nothing"}), so its own boundary against the wash is unknown. A transparent control has no fill to measure: the outline is the boundary.`,
      );
    } else if (washOverWhite && contrastRatio(boundary, washOverWhite) < WASH_CONTROL_CONTRAST) {
      problems.push(
        `the home header's ghost reaches only ${contrastRatio(boundary, washOverWhite).toFixed(2)}:1 against the wash (its outline rgb(${boundary.join(", ")}) on rgb(${washOverWhite.join(", ")})), under the ${WASH_CONTROL_CONTRAST}:1 a control's own boundary needs.`,
      );
    }
    if (!ghostLabel) {
      problems.push(
        `the home header's ghost declares no readable label colour, so its words are unchecked against the wash they sit on: a transparent control has no fill for the label to be measured inside.`,
      );
    } else if (washOverWhite && contrastRatio(ghostLabel, washOverWhite) < LABEL_CONTRAST) {
      problems.push(
        `the home header's ghost's label reaches only ${contrastRatio(ghostLabel, washOverWhite).toFixed(2)}:1 on the wash (rgb(${ghostLabel.join(", ")}) on rgb(${washOverWhite.join(", ")})), under the ${LABEL_CONTRAST}:1 text needs.`,
      );
    }
    if (boundary && ghostLabel && boundary.join(",") !== ghostLabel.join(",")) {
      problems.push(
        `the home header's ghost draws its outline in rgb(${boundary.join(", ")}) and its words in rgb(${ghostLabel.join(", ")}) — two colours on one control. The treatment is one system: the outline is the words' own colour, which is what makes it follow the surface the control sits on.`,
      );
    }
    /* Every fill a state lands on must be ink, and must keep the label legible on it: the
       one thing a ghost cannot do is lighten the surface under its own words. Read per state
       through the cascade, so the pill this treatment overrides is not read as the ghost's
       own hover. */
    for (const state of ["rest", "hover", "active"] as const) {
      const stateDecls = stateDeclarations(actionRules, state);
      const stateFill = (stateDecls.get("background") ?? stateDecls.get("background-color") ?? "").trim();
      if (stateFill === "" || /^(transparent|none)$/i.test(stateFill)) continue;
      const stops = rgbaStops(stateFill);
      const translucent = stops.length > 0 ? stops[stops.length - 1]! : null;
      const solid = translucent ? translucent.rgb : overlayColour(stateFill, tokens);
      const words = overlayColour(stateDecls.get("color") ?? "", tokens) ?? ghostLabel;
      if (!solid || !inkIsInkish(solid)) {
        problems.push(
          `the ghost action in its ${state} state fills itself with ${stateFill}, which is not ink: a light veil darkens nothing and drops the label's contrast — a 16% white veil over the wash leaves white text about 4.2:1 over the lightest pixel a photograph can hold, under the ${LABEL_CONTRAST}:1 text needs. The ghost's states deepen the ink.`,
        );
        continue;
      }
      const over = translucent ? overOpaque(translucent, washOverWhite ?? [255, 255, 255]) : solid;
      if (words && contrastRatio(words, over) < LABEL_CONTRAST) {
        problems.push(
          `the ghost action in its ${state} state leaves its label ${contrastRatio(words, over).toFixed(2)}:1 against its own fill (${stateFill} over the wash), under the ${LABEL_CONTRAST}:1 text needs.`,
        );
      }
    }
  } else if (painted.length === 0) {
    problems.push(
      `the home header's action is not switched off the ink pill: on the wash the ink pill's own edge is ${inkOnWash ? inkOnWash.toFixed(2) : "3.09"}:1, a control boundary that only just clears the 3:1 it needs, and it is judged on every photograph. Give it a white fill with an ink label (${overlay} .site-header .call-button).`,
    );
  } else {
    const actionDecls = overlayRuleDeclarations(resting, () => true);
    const fill = overlayColour(actionDecls.get("background") ?? actionDecls.get("background-color") ?? "", tokens);
    const label = overlayColour(actionDecls.get("color") ?? "", tokens);
    if (!fill) {
      problems.push(
        `the home header's action is painted with a fill this build cannot read as a colour (${actionDecls.get("background") ?? "nothing"}), so its own edge against the wash is unknown.`,
      );
    } else if (washOverWhite && contrastRatio(fill, washOverWhite) < WASH_CONTROL_CONTRAST) {
      problems.push(
        `the home header's action reaches only ${contrastRatio(fill, washOverWhite).toFixed(2)}:1 against the wash (rgb(${fill.join(", ")}) on rgb(${washOverWhite.join(", ")})), under the 3:1 a control's own boundary needs.`,
      );
    }
    if (!label) {
      problems.push(`the home header's action declares no readable label colour, so the label inside its fill is unchecked.`);
    } else if (fill && contrastRatio(label, fill) < LABEL_CONTRAST) {
      problems.push(
        `the label inside the home header's action reaches only ${contrastRatio(label, fill).toFixed(2)}:1 against its own fill (rgb(${label.join(", ")}) on rgb(${fill.join(", ")})), under the ${LABEL_CONTRAST}:1 text needs.`,
      );
    }
  }

  /* 7. The focus ring, which the accent colour cannot be on the wash. */
  const ringRules = base.filter(
    (rule) => scoped(rule.selector) && /:focus-visible/.test(rule.selector) && /\.site-header\b/.test(rule.selector),
  );
  const accent = overlayColour(tokens.get("--accent") ?? "", tokens);
  const accentOnWash = accent && washOverWhite ? contrastRatio(accent, washOverWhite) : null;
  const ringColour = overlayColour(overlayRuleDeclarations(ringRules, () => true).get("outline-color") ?? "", tokens);
  if (!ringColour) {
    problems.push(
      `the home header's focus ring is not set for the wash (${overlay} .site-header :focus-visible { outline-color: … }): the accent ring on it is ${accentOnWash ? accentOnWash.toFixed(2) : "1.29"}:1 — invisible — and a focus indicator needs 3:1.`,
    );
  } else if (washOverWhite && contrastRatio(ringColour, washOverWhite) < WASH_CONTROL_CONTRAST) {
    problems.push(
      `the home header's focus ring reaches only ${contrastRatio(ringColour, washOverWhite).toFixed(2)}:1 on the wash (rgb(${ringColour.join(", ")}) on rgb(${washOverWhite.join(", ")})), under the 3:1 a focus indicator needs.`,
    );
  }

  /* 8. The wide row's links on the wash, and the phone panel's own surface. */
  const navWide = wide.filter(
    (rule) => scoped(rule.selector) && /\.site-nav\b/.test(rule.selector) && !/:hover/.test(rule.selector),
  );
  const navInk = overlayColour(overlayRuleDeclarations(navWide, () => true).get("color") ?? "", tokens);
  const bodyOnWash = washOverWhite ? contrastRatio([61, 68, 76], washOverWhite) : null;
  if (!navInk) {
    problems.push(
      `the wide row's navigation keeps its own colour on the wash (needs ${overlay} .site-header .site-nav a inside the 48rem block): from 48rem the nav sits in the header, on the photograph, where the body colour is ${bodyOnWash ? bodyOnWash.toFixed(2) : "1.71"}:1.`,
    );
  } else if (washOverWhite && contrastRatio(navInk, washOverWhite) < LABEL_CONTRAST) {
    problems.push(
      `the wide row's navigation reaches only ${contrastRatio(navInk, washOverWhite).toFixed(2)}:1 on the wash (rgb(${navInk.join(", ")}) on rgb(${washOverWhite.join(", ")})), under the ${LABEL_CONTRAST}:1 a link needs.`,
    );
  }
  const panel = overlayRuleDeclarations(base, (selector) => selector === ".site-nav");
  if (!overlayColour(panel.get("background") ?? "", tokens)) {
    problems.push(
      `the phone menu's panel no longer has an opaque surface of its own (.site-nav { background: var(--paper) }): the white links the wide row uses do not apply in the panel, so its own colour has to stand on a surface — a translucent or missing one leaves dark links over the photograph.`,
    );
  }

  /* 9. The two rows a phone header has, and the 44px controls that make them. */
  const wordmarkBase = (overlayRuleDeclarations(base, (selector) => selector === ".wordmark").get("flex") ?? "").trim();
  if (!/^1\s+1\s+50%$/.test(wordmarkBase)) {
    problems.push(
      `the wordmark's phone basis has changed (${wordmarkBase === "" ? "no flex declared" : `flex: ${wordmarkBase}`}, not flex: 1 1 50%): that half-row basis is what keeps a phone header to two rows — the hamburger and the wordmark on one, the action on the next — and the wide row restores flex: 1 1 auto.`,
    );
  }
  const wordmarkWide = (overlayRuleDeclarations(wide, (selector) => selector === ".wordmark").get("flex") ?? "").trim();
  if (!/^1\s+1\s+auto$/.test(wordmarkWide)) {
    problems.push(
      `the 48rem block no longer restores the wordmark's own basis (flex: 1 1 auto), so the wide header is not the row it has always been.`,
    );
  }
  const menuChip = overlayRuleDeclarations(base, (selector) => selector === ".site-menu-summary");
  if (!/2\.75rem/.test(menuChip.get("width") ?? "") || !/2\.75rem/.test(menuChip.get("height") ?? "")) {
    problems.push(
      `the phone menu's control is no longer 44×44px (2.75rem, the printable minimum): its height is half of a phone header row, so the row the owner signed off moves with it.`,
    );
  }
  const actionBox = overlayRuleDeclarations(base, (selector) => selectorList(selector).includes(".call-button")).get("min-height") ?? "";
  if (!/2\.75rem/.test(actionBox)) {
    problems.push(
      `the header's action is no longer at least 44px tall (min-height: 2.75rem on .call-button): it is the second of a phone header's two rows, and its height is what makes that row.`,
    );
  }

  return problems;
}

/**
 * **The ghost controls are painted here, on the record the treatment is scoped to, and
 * nothing else in the bundle moved** (owner direction, 10 Oct 2026; the lead's ruling the
 * same day: handle the contrast reality, do not paper over it). Run from
 * `complianceChecks` on every bundle, against the stylesheet and the pages the bundle
 * actually ships — never against the renderer's intent.
 *
 * The treatment is one system — *the ghost is drawn in the colour of the surface it sits
 * on* — and eight clauses keep it that way:
 *
 *   0a. **the switch names a treatment this build paints** — `DEMO_GHOST_CONTROLS` is
 *      value-addressed: its value names which resolution of the contrast problem to write, so
 *      a value this build cannot read is refused here rather than rendered as the filled
 *      buttons a reviewer did not ask for (the decision records the value in `unrecognised`).
 *      It is the same mistake `serviceCardActionProblems` clause 0a refuses on
 *      `DEMO_SERVICE_CARD_ACTION_BAR`, refused the same way — as a problem that fails the
 *      build. It is read first, before the stylesheet, because a build whose switch this build
 *      cannot read must not exit 0 however its stylesheet came out: until 10 Oct 2026 this one
 *      printed `! ghost controls refused: …`, wrote the filled buttons and exited 0, which is
 *      the one outcome `ghost-controls.ts` says must never happen;
 *   0b. **the treatment is CSS only** — no page carries the marker, because with the opt-in
 *      set `styles.css` changes and not one page does. A page carrying it has stopped being
 *      the copy signed off on 7 Oct 2026, and this is the clause that says so;
 *   1. **the marker appears only when the opt-in is in force** — a stylesheet that paints the
 *      ghost while the switch is unset, refused by name (`headerOverlayProblems` cannot see
 *      this: it reads the treatment as a broken pill);
 *   2. **the opt-in painted something** — the other direction: a build that asked for the
 *      ghost and wrote the filled buttons is refused rather than quietly shipped;
 *   3. **both surfaces are covered and each ghost claims the one it is scoped to** — exactly
 *      two marked rules, one claiming `ink` and one claiming `white`; the `white` one must be
 *      scoped to the home page's overlay class and the `ink` one must not, because the other
 *      way round is white type and a white outline on the paper headers: **1.00:1**;
 *   4. **the numbers** — text and outline are one colour, an ink ghost is ink and clears
 *      4.5:1 (text) and 3:1 (outline) against `--paper`, a white ghost is white, and every
 *      state the ghost fills must fill with ink and keep its label above 4.5:1 on that fill;
 *   5. **the nested card CTA is the same treatment** — its own rules, whenever the stylesheet
 *      carries them: transparent at rest, an ink text/outline pair, and ink-family state
 *      fills. This half is *not* behind the ghost switch, on purpose: the CTA's ghost rides
 *      the nested card shape (`DEMO_SERVICE_CARD_ACTION_BAR`), which is its own review-only
 *      opt-in, so the clause runs whenever the CTA's rules exist.
 *
 *      **It is gated on the nested shape being the shape this build rendered** (`cardShape`),
 *      because "the stylesheet carries the CTA's rules" is not the same question. A theme may
 *      write the CTA's *layout* — the northshore field guide does, to set the control's size
 *      and its place at the card's foot — without writing a byte of its paint, and a whole-card
 *      build of that record then ships a selector no page matches. Read as a treatment, that
 *      layout rule has no fill, no colour and no states, and the clause refused a bundle whose
 *      cards carry no nested CTA at all (northshore-garden-works, 2 Dec 2026). The paint
 *      clauses belong to the shape that renders the control; where the shape is not built there
 *      is no control to measure, and clause 5 makes no claim about a selector nothing wears.
 *
 *   6. **every state rule declares its own colour** — the clause added the same day, after the
 *      first draft shipped unreadable hover and active states on the photograph: a state rule
 *      that leaves `color` to the cascade is painted by the page's own rule for that state
 *      (`.page--index .site-header .call-button:hover { color: var(--ink) }`, same weight,
 *      earlier), which is what rendered white words as ink at 1.00:1. Read on the last rule
 *      carrying the state's own selector; it covers the header's two surfaces and the card CTA.
 *
 * The wash-side numbers for the home page's ghost — its outline and label against the
 * hero's scrim, and every state fill on it — live in `headerOverlayProblems` clause 6,
 * where the wash is already computed. Neither clause repeats the other: one measures the
 * paper, the other the photograph.
 */
export function ghostControlsProblems(vars: {
  pages: RenderedPage[];
  css?: string;
  /** What this build decided (`ghostControlsDecision`). */
  decision: GhostControlsDecision;
  /**
   * Which card shape this build rendered (`serviceCardActionDecision`). Clause 5 reads the
   * nested CTA's own rules, so it runs only when the nested shape is the shape this bundle
   * was built with — see the note on that clause.
   */
  cardShape?: ServiceCardShape;
}): string[] {
  const problems: string[] = [];
  const css = vars.css ?? "";
  const { decision } = vars;

  /* 0a. the value names no treatment this build paints: refused, never guessed at, and read
        before the stylesheet — so a build whose switch this build cannot read fails whichever
        stylesheet it wrote. The sibling of `serviceCardActionProblems` clause 0a. */
  if (decision.unrecognised !== null) {
    problems.push(
      `${GHOST_CONTROLS_VAR} is set to "${decision.unrecognised}", which names no treatment this build paints, so nothing was rendered for it and the stylesheet this bundle ships is the published one. The switch is value-addressed: its value names which treatment to write, and a value this build cannot read is refused rather than guessed at — rendering the filled buttons while a reviewer asked for the ghost is a review copy that lies about what it shows. The accepted values are ${Object.keys(
        GHOST_CONTROLS_SURFACES,
      )
        .map((key) => `"${key}"`)
        .join(", ")}. ${decision.basis}`,
    );
  }
  /* 0b. the treatment never reaches a page. */
  for (const page of vars.pages) {
    if (page.html.includes(GHOST_CONTROLS_MARKER)) {
      problems.push(
        `${page.file}: carries the ghost treatment's own marker (${GHOST_CONTROLS_MARKER}) in its markup. The treatment is a stylesheet treatment: with ${GHOST_CONTROLS_VAR} set, styles.css changes and not one page does, so a page carrying it is a page that stopped being the copy the owner signed off on 7 Oct 2026.`,
      );
    }
  }
  if (css === "") return problems;

  const all = overlayStyleRules(css);
  const base = all.filter((rule) => rule.at === "");
  const tokens = overlayRuleDeclarations(base, (one) => one === ":root");
  const paper = overlayColour(tokens.get("--paper") ?? "", tokens) ?? ([255, 255, 255] as Rgb);
  const declared = (rule: { body: string }) => overlayDeclarations(rule.body);
  const marked = all.filter((rule) => declared(rule).has(GHOST_CONTROLS_MARKER));
  const selectorOf = (rule: { selector: string }) => rule.selector.replace(/\s+/g, " ").trim();

  /* 1 and 2. the opt-in, in both directions. */
  if (marked.length === 0 && decision.enabled) {
    problems.push(
      `the stylesheet this bundle ships paints no ghost controls while ${GHOST_CONTROLS_VAR} is set and this record is the ${GHOST_CONTROLS_SLUG} demonstration: the build asked for the treatment and wrote the filled buttons instead. ${decision.basis}`,
    );
  } else if (marked.length > 0 && !decision.enabled) {
    problems.push(
      `the stylesheet this bundle ships paints the ghost controls (${marked.map(selectorOf).join(", ")}) while ${GHOST_CONTROLS_VAR} is not in force for this build. The treatment is an opt-in: with the variable unset no file changes, and every bundle is the copy signed off on 7 Oct 2026, byte for byte. ${decision.basis}`,
    );
  }

  /* 3. both surfaces, each ghost scoped to the surface it claims. */
  const homeClass = `.${HEADER_OVERLAY_CLASS}`;
  const forHeader = (rule: { selector: string }) => rule.selector.includes(".site-header") && rule.selector.includes(".call-button");
  /**
   * A rule of the **button family** (owner direction by text, 16 Oct 2026): its selector's last
   * compound is the family's own class once the state pseudo-classes come off, so `.button` and
   * `.page--index .hero-actions .button` are family members and `.button--small`, `.button--paper`
   * and `.service-cta` are not. Read on the bare compound, so `.button:active` is the same member
   * as `.button`.
   */
  const forButton = (rule: { selector: string }) =>
    selectorList(rule.selector).some((part) => {
      const bare = part.replace(/::?[\w-]+(?:\([^)]*\))?/g, "").trim();
      return bare === GHOST_BUTTON_SELECTOR || bare.endsWith(` ${GHOST_BUTTON_SELECTOR}`);
    });
  const claims = marked.map((rule) => (declared(rule).get(GHOST_CONTROLS_MARKER) ?? "").trim());
  if (decision.enabled || marked.length > 0) {
    for (const [index, rule] of marked.entries()) {
      const claim = claims[index]!;
      if (!forHeader(rule) && !forButton(rule)) {
        problems.push(
          `"${selectorOf(rule)}" declares ${GHOST_CONTROLS_MARKER} but is neither the header's action nor a button of the family the owner named on 16 Oct 2026. The treatment is the header's action on both surfaces, the buttons of the family (${GHOST_BUTTON_SELECTOR}, and ${GHOST_BUTTON_SELECTORS[1]} over the hero photograph) and the nested card CTA — a marker on anything else is a ghost drawn somewhere the owner did not ask for.`,
        );
        continue;
      }
      if (claim !== GHOST_SURFACE_INK && claim !== GHOST_SURFACE_WHITE) {
        problems.push(
          `"${selectorOf(rule)}" declares ${GHOST_CONTROLS_MARKER}: "${claim}", which names no surface this build knows (${GHOST_SURFACE_INK}, ${GHOST_SURFACE_WHITE}).`,
        );
        continue;
      }
      const scopedToHome = rule.selector.includes(homeClass);
      if (claim === GHOST_SURFACE_WHITE && !scopedToHome) {
        problems.push(
          `"${selectorOf(rule)}" claims the photograph surface (${GHOST_CONTROLS_MARKER}: ${GHOST_SURFACE_WHITE}) but is not scoped to the home page (${homeClass}), so it also paints the paper-surfaced headers — where a white ghost is 1.00:1 and invisible. The white ghost belongs to the one header with a photograph behind it.`,
        );
        continue;
      }
      if (claim === GHOST_SURFACE_INK && scopedToHome) {
        problems.push(
          `"${selectorOf(rule)}" claims the paper surface (${GHOST_CONTROLS_MARKER}: ${GHOST_SURFACE_INK}) but is scoped to the home page (${homeClass}), where the header sits on the hero photograph: the ink ghost belongs to the paper-surfaced headers and to the service card.`,
        );
        continue;
      }
    }
    const surfaces = new Set(claims);
    if (marked.length > 0 && decision.enabled && (surfaces.size !== 2 || !surfaces.has(GHOST_SURFACE_INK) || !surfaces.has(GHOST_SURFACE_WHITE))) {
      problems.push(
        `the ghost treatment covers ${surfaces.size === 2 ? "both surfaces" : `${surfaces.size} surface${surfaces.size === 1 ? "" : "s"}`} while the header's action exists on two: the home page's header sits on the hero photograph and every other page's header sits on --paper. A treatment applied to one and not the other leaves half the site with the filled pill and half with the ghost, which is the half-applied state this clause refuses.`,
      );
    }

    /* 4. the numbers, off the stylesheet the way the gate reads the rest of it. */
    /* The band the family's paper buttons sit on: the CTA band and the form are both
       `section--alt`, whose background is `--paper-2` (#FAF7F2), not `--paper`. The floors are
       measured against whichever of the two gives the ink words the *less* contrast, so the
       band's own surface is the one the numbers are stated for. */
    const paper2 = overlayColour(tokens.get("--paper-2") ?? "", tokens) ?? paper;
    for (const rule of marked) {
      const body = declared(rule);
      const claim = (body.get(GHOST_CONTROLS_MARKER) ?? "").trim();
      const family = forButton(rule);
      if ((!forHeader(rule) && !family) || (claim !== GHOST_SURFACE_INK && claim !== GHOST_SURFACE_WHITE)) continue;
      const text = overlayColour(body.get("color") ?? "", tokens);
      const outline = overlayColour(body.get("border-color") ?? "", tokens);
      const fill = (body.get("background") ?? body.get("background-color") ?? "").trim();
      if (!/^(transparent|none)$/i.test(fill)) {
        problems.push(
          `"${selectorOf(rule)}" declares a fill (background: ${fill || "nothing"}) on the ghost. The owner's direction is a control with **no fill**, and the fill is also the thing that stops an outline from being the boundary: a filled ghost is the pill this treatment replaces.`,
        );
      }
      if (!text || !outline) {
        problems.push(
          `"${selectorOf(rule)}" declares ${!text ? "no readable text colour" : "a readable text colour but no readable outline colour"}, so the ghost's two halves cannot be measured against the surface it claims.`,
        );
        continue;
      }
      if (text.join(",") !== outline.join(",")) {
        problems.push(
          `"${selectorOf(rule)}" draws its outline in rgb(${outline.join(", ")}) and its words in rgb(${text.join(", ")}) — two colours on one control. The treatment is one system: the outline is the words' own colour.`,
        );
      }
      if (claim === GHOST_SURFACE_WHITE) {
        if (!/^255,255,255$/.test(text.join(","))) {
          problems.push(
            `"${selectorOf(rule)}" claims the photograph surface but draws its ghost in rgb(${text.join(", ")}). Over the home header's scrim the type is white: the white ghost is what clears 6.0:1 there, and any other colour is a different treatment wearing the marker.`,
          );
        }
        continue;
      }
      if (!isInk(text)) {
        problems.push(
          `"${selectorOf(rule)}" claims the paper surface but draws its ghost in rgb(${text.join(", ")}) — not the bundle's ink. On --paper the ghost is the ink ghost: the black outline and black words the owner asked for.`,
        );
      }
      /* The button family's paper buttons do not all sit on `--paper`: the CTA band's action
         and the form's submit sit on the band's own `--paper-2` (#FAF7F2), so the floors are
         measured against whichever of the two surfaces gives this colour the less contrast. A
         number stated against white alone would be a number for a surface the control is not
         on — the mistake the 10 Oct measurement was written to stop. */
      const onSurface = family && contrastRatio(text, paper2) < contrastRatio(text, paper) ? paper2 : paper;
      const against = family
        ? `the band's own surface (rgb(${onSurface.join(", ")}) — the worse of --paper #FFFFFF and --paper-2)`
        : `--paper`;
      const textOn = contrastRatio(text, onSurface);
      if (textOn < LABEL_CONTRAST) {
        problems.push(
          `the paper-surface ghost (${selectorOf(rule)}) reaches only ${textOn.toFixed(2)}:1 for its words against ${against} (rgb(${text.join(", ")}) on rgb(${onSurface.join(", ")})), under the ${LABEL_CONTRAST}:1 text needs.`,
        );
      }
      const outlineOn = contrastRatio(outline, onSurface);
      if (outlineOn < WASH_CONTROL_CONTRAST) {
        problems.push(
          `the paper-surface ghost's outline (${selectorOf(rule)}) reaches only ${outlineOn.toFixed(2)}:1 against ${against} (rgb(${outline.join(", ")}) on rgb(${onSurface.join(", ")})), under the ${WASH_CONTROL_CONTRAST}:1 a control's own boundary needs.`,
        );
      }
    }
  }
  /* 4b. every state fill the treatment declares must be ink, and must keep the words legible.
        Read only when the treatment is in force: with it off, the home header's own white
        pill (`.page--index .site-header .call-button { background: #fff }`) is a fill on this
        control, and it is the design every published build carries. */
  /* The paper-surfaced headers only: the rules scoped to the home page's overlay class paint
     the one header with a photograph behind it, and are measured against the wash in
     `headerOverlayProblems`. Reading them here would measure a dark active state against
     `--paper` and call it a failure the page never renders. */
  const headerGhostRules = (decision.enabled || marked.length > 0 ? all.filter((one) => forHeader(one)) : []).filter(
    (rule) => !rule.selector.includes(homeClass),
  );
  for (const state of ["rest", "hover", "active"] as const) {
    const stateDecls = stateDeclarations(headerGhostRules, state);
    const stateFill = (stateDecls.get("background") ?? stateDecls.get("background-color") ?? "").trim();
    if (stateFill === "" || /^(transparent|none)$/i.test(stateFill)) continue;
    const stops = rgbaStops(stateFill);
    const translucent = stops.length > 0 ? stops[stops.length - 1]! : null;
    const solid = translucent ? translucent.rgb : overlayColour(stateFill, tokens);
    const words = overlayColour(stateDecls.get("color") ?? "", tokens);
    if (!solid || !isInk(solid)) {
      problems.push(
        `the ghost's ${state} state fills the header's action with ${stateFill}, which is not ink: a light veil darkens nothing, and on the paper-surfaced headers it would lift the ink words' backdrop instead of deepening it. The ghost's states deepen the ink.`,
      );
      continue;
    }
    if (words && translucent) {
      const over = overOpaque(translucent, paper);
      const ratio = contrastRatio(words, over);
      if (ratio < LABEL_CONTRAST) {
        problems.push(
          `the ghost's ${state} state leaves its words ${ratio.toFixed(2)}:1 against its own fill (${stateFill} over --paper), under the ${LABEL_CONTRAST}:1 text needs.`,
        );
      }
    }
  }

  /* 5. the nested card CTA, the same treatment in the card's own block. Not behind the ghost
        switch: the CTA's ghost rides the nested card shape, whose own opt-in keeps it off
        every published build (service-card-action.ts). */
  /* Gated on the shape (see the clause-5 note above): with the whole-card shape built, no page
     carries a nested CTA, so any `.service-cta` rule in the stylesheet is layout a theme wrote
     for a control this bundle does not render — and measuring its paint would refuse the bundle
     for a control no visitor can reach. */
  const ctaRules =
    vars.cardShape === "nested-cta" ? all.filter((rule) => rule.selector.includes(`.${SERVICE_CARD_ACTION_CTA_CLASS}`)) : [];
  const ctaRest = ctaRules.find((rule) => !/:(hover|active|focus-visible)/.test(rule.selector));
  if (ctaRest) {
    const body = stateDeclarations(ctaRules, "rest");
    const fill = (body.get("background") ?? body.get("background-color") ?? "").trim();
    const text = overlayColour(body.get("color") ?? "", tokens);
    const outline = overlayColour(borderColour(body.get("border") ?? ""), tokens) ?? overlayColour(body.get("border-color") ?? "", tokens);
    if (!/^(transparent|none)$/i.test(fill)) {
      problems.push(
        `the card CTA (${selectorOf(ctaRest)}) declares a fill (background: ${fill || "nothing"}). The owner's second direction of 10 Oct 2026 is the same transparent treatment on the card: no fill, black words, black outline.`,
      );
    }
    if (!text) {
      problems.push(`the card CTA (${selectorOf(ctaRest)}) declares no readable text colour, so its contrast on the card's own surface is unknown.`);
    } else {
      if (!isInk(text)) {
        problems.push(
          `the card CTA draws its words in rgb(${text.join(", ")}) — not the bundle's ink. On the card's paper surface the CTA is the ink ghost: the black words and black outline the owner asked for.`,
        );
      }
      const on = contrastRatio(text, paper);
      if (on < LABEL_CONTRAST) {
        problems.push(
          `the card CTA's words reach only ${on.toFixed(2)}:1 against the card's surface (rgb(${text.join(", ")}) on rgb(${paper.join(", ")})), under the ${LABEL_CONTRAST}:1 text needs.`,
        );
      }
      if (outline) {
        if (outline.join(",") !== text.join(",")) {
          problems.push(
            `the card CTA draws its outline in rgb(${outline.join(", ")}) and its words in rgb(${text.join(", ")}) — two colours on one control. The outline is the words' own colour, which is what makes the two controls one treatment.`,
          );
        }
        const edge = contrastRatio(outline, paper);
        if (edge < WASH_CONTROL_CONTRAST) {
          problems.push(
            `the card CTA's outline reaches only ${edge.toFixed(2)}:1 against the card's surface, under the ${WASH_CONTROL_CONTRAST}:1 a control's own boundary needs. A transparent control has no fill to give it an edge.`,
          );
        }
      } else {
        problems.push(`the card CTA (${selectorOf(ctaRest)}) declares no readable outline colour, so its own boundary against the card is unknown. A transparent control has no fill to give it an edge.`);
      }
    }
  }
  for (const state of ["rest", "hover", "active"] as const) {
    const stateDecls = stateDeclarations(ctaRules, state);
    const stateFill = (stateDecls.get("background") ?? stateDecls.get("background-color") ?? "").trim();
    if (stateFill === "" || /^(transparent|none)$/i.test(stateFill)) continue;
    const stops = rgbaStops(stateFill);
    const translucent = stops.length > 0 ? stops[stops.length - 1]! : null;
    const solid = translucent ? translucent.rgb : overlayColour(stateFill, tokens);
    const words = overlayColour(stateDecls.get("color") ?? "", tokens);
    if (!solid || !isInk(solid)) {
      problems.push(
        `the card CTA's ${state} state fills itself with ${stateFill}, which is not ink: the ghost's states deepen the ink, and a light veil on the card's own surface is the fill this treatment replaced.`,
      );
      continue;
    }
    if (words && translucent) {
      const ratio = contrastRatio(words, overOpaque(translucent, paper));
      if (ratio < LABEL_CONTRAST) {
        problems.push(
          `the card CTA's ${state} state leaves its words ${ratio.toFixed(2)}:1 against its own fill (${stateFill} over the card's surface), under the ${LABEL_CONTRAST}:1 text needs.`,
        );
      }
    }
  }

  /* 6. **every state rule declares its own colour.** Added on 10 Oct 2026, the day the
        treatment's own first draft shipped a state that could not be read: the photograph
        ghost's hover and active rules declared a fill and a ring but no `color`, so the words
        were painted by `.page--index .site-header .call-button:hover { color: var(--ink) }` —
        the page's own rule for that exact state, at the same weight and earlier in the file —
        and rendered white words as ink at 1.00-1.53:1 on the hero picture. Nothing in this gate
        saw it, because `stateDeclarations` merges declarations in document order and the
        ghost's *resting* rule (which does declare `color: #fff`) is later than that rule: the
        check agreed with the broken cascade. The page rule is not at fault and is not moved —
        a ghost rule overrides a page rule by declaring the same property itself, so a state
        rule that leaves `color` to the cascade is refused. Read on the **last** rule carrying
        the state's own selector, because that is the declaration the browser uses. The nested
        card CTA already writes its states this way; this clause is what keeps the two halves of
        the treatment, and every later state, the same. */
  const stateRuled: { resting: string; what: string }[] = [];
  if (decision.enabled || marked.length > 0) {
    for (const rule of marked) {
      // Every marked rule the treatment owns, the button family included (16 Oct 2026): a state
      // the treatment does not declare is a state some earlier page rule paints. A marked rule
      // that is neither control is clause 3's refusal, not this clause's, so it is skipped here.
      if (!forHeader(rule) && !forButton(rule)) continue;
      stateRuled.push({
        resting: selectorOf(rule),
        what: `${forButton(rule) ? "the button family" : "the header's ghost"} (${selectorOf(rule)})`,
      });
    }
  }
  if (ctaRest) stateRuled.push({ resting: selectorOf(ctaRest), what: `the card CTA (${selectorOf(ctaRest)})` });
  for (const control of stateRuled) {
    for (const state of ["hover", "active"] as const) {
      const wanted = `${control.resting}:${state}`;
      const owners = all.filter((rule) => selectorOf(rule) === wanted);
      if (owners.length === 0) {
        problems.push(
          `${control.what} declares no :${state} rule at all, so the control has no ${state} state: every state the treatment paints deepens the surface's own colour and thickens the control's own outline — the cue the owner's brief of 10 Oct 2026 asked for ("clear hover, active, keyboard-focus") — and a treatment without it is the state this clause was added for.`,
        );
        continue;
      }
      const last = owners[owners.length - 1]!;
      if (!declared(last).has("color")) {
        problems.push(
          `${control.what} leaves its ${state} colour to the cascade: the last rule for "${wanted}" declares no color, so whichever earlier rule matches paints the words — on the home header that is .page--index .site-header .call-button:hover { color: var(--ink) }, which rendered white words as ink at 1.00-1.53:1 on the hero picture (measured 10 Oct 2026). A state rule of the treatment declares the surface's own colour itself; the nested card CTA's two states already do.`,
        );
      }
    }
  }

  /* 7. **the rest of the button family** (owner direction by text, 16 Oct 2026: the outlined
        transparent treatment consistent across every button of the Maple Avenue review copy).
        Clauses 3-6 are the header's action and the nested card CTA; this is every other button
        the renderer draws — the CTA band's action, the contact form's submit, Get directions,
        and the home page's two hero actions. Two things are refused, by name:

          7a. **a control left behind wearing the filled pill.** The opt-in is in force, the
              stylesheet carries the marker, and one control still resolves to a fill. It is read
              through the cascade (`restPaintOf`) rather than off the marked rule, because the
              question is what the browser paints and not what the treatment's own rule says —
              the same reason clause 4b exists;
          7b. **a treatment that covers part of the family**: with the opt-in in force, every
              selector the module names is marked in the stylesheet the bundle ships.

        What is *not* here: the photograph's numbers. Clause 4 measures the marked family rules
        against the paper surfaces, and `headerOverlayProblems` clause 6 measures the header's own
        band against the wash. What the hero's white is worth against the hero's own scrim is a
        rendered measurement (`design/ghost-controls-measurements.md`) — this gate refuses a
        colour the surface cannot carry; the pixels say how much it carries. */
  if (decision.enabled || marked.length > 0) {
    const unmarked = GHOST_BUTTON_SELECTORS.filter((one) => !marked.some((rule) => selectorOf(rule) === one));
    if (unmarked.length > 0) {
      problems.push(
        `the stylesheet this bundle ships paints the ghost on the header's action and not across the button family: ${unmarked.join(" and ")} carry no marked rule, so ${unmarked.length === 1 ? "that control still wears" : "those controls still wear"} the filled button while the opt-in is in force. The owner's direction of 16 Oct 2026 is one treatment across every button of this copy — the CTA band's action, the form's submit, Get directions and the home hero's two actions as well as the header's. ${decision.basis}`,
      );
    }
    if (marked.some((rule) => forButton(rule))) {
      for (const control of GHOST_BUTTON_CONTROLS) {
        // The paint the browser gives this control at rest, ancestors and all.
        const paint = restPaintOf(all, control.classes, control.skip ?? []);
        const fill = (paint.get("background") ?? "").trim();
        const words = overlayColour(paint.get("color") ?? "", tokens);
        const outline = overlayColour(paint.get("border-color") ?? "", tokens);
        if (!/^(transparent|none)$/i.test(fill)) {
          problems.push(
            `${control.what} is still a filled control in the stylesheet this bundle ships: the cascade resolves its background to ${fill || "nothing"}, not to transparent. ${GHOST_CONTROLS_VAR} is in force and every button of this copy wears the outline treatment (owner's direction, 16 Oct 2026), so a control that still resolves to a fill is the one control the treatment missed.`,
          );
        }
        if (!words) {
          problems.push(
            `${control.what} resolves to no readable text colour, so neither its contrast nor the surface it is drawn for can be checked.`,
          );
          continue;
        }
        if (control.surface === GHOST_SURFACE_WHITE) {
          if (!/^255,255,255$/.test(words.join(","))) {
            problems.push(
              `${control.what} resolves to rgb(${words.join(", ")}) words, but it sits on the home page's hero photograph behind the scrim: there the ghost is white, the same rule the header's action follows, and any other colour is a different treatment wearing the marker.`,
            );
          }
          if (!outline || !/^255,255,255$/.test(outline.join(","))) {
            problems.push(
              `${control.what} resolves to ${outline ? `rgb(${outline.join(", ")})` : "no"} outline colour over the hero photograph, where the control's boundary has to be the same white its words are: on a picture the outline is the only edge a transparent control has.`,
            );
          }
        } else {
          if (!isInk(words)) {
            problems.push(
              `${control.what} resolves to rgb(${words.join(", ")}) words — not the bundle's ink. On the paper surfaces the family is the ink ghost: the same words and the same outline the card CTA and the paper header wear.`,
            );
          }
          if (!outline) {
            problems.push(
              `${control.what} resolves to no outline colour, so its own boundary against the paper is unknown. A transparent control has no fill to give it an edge.`,
            );
          } else if (outline.join(",") !== words.join(",")) {
            problems.push(
              `${control.what} resolves to an outline in rgb(${outline.join(", ")}) and words in rgb(${words.join(", ")}) — two colours on one control. The outline is the words' own colour, which is what makes every button of this family one treatment.`,
            );
          }
        }
      }
    }
  }

  return problems;
}

/**
 * What the manifest records about the home header's treatment, read from the stylesheet
 * the bundle ships — so a reviewer reads the wash, the alpha it runs at and the contrast
 * white reaches on it, rather than inferring any of them from the page.
 */
/**
 * What the manifest records about the home header's treatment, read from the stylesheet
 * the bundle ships — so a reviewer reads the two separators and the halo that replaced the
 * wash, rather than inferring either from the page.
 */
export function headerOverlayMeasure(css: string): {
  cell: string;
  surface: string;
  text_shadow: string;
  measured: string;
  legibility: string;
  inner_pages: string;
} | null {
  const base = overlayStyleRules(css).filter((rule) => rule.at === "");
  const overlay = `.${HEADER_OVERLAY_CLASS}`;
  const merged = overlayRuleDeclarations(base, (one) => one === ".site-header" || one === `${overlay} .site-header`);
  const home = overlayRuleDeclarations(base, (one) => one === `${overlay} .site-header`);
  const shorthand = (merged.get("background") ?? "").trim();
  const declaredImage = (merged.get("background-image") ?? "").trim();
  const image = /gradient\(/.test(declaredImage) ? declaredImage : shorthand;
  const scrim = /^linear-gradient\(\s*180deg\s*,([\s\S]*)\)$/.exec(image);
  if (!scrim) return null;
  const stops = rgbaStops(scrim[1]!);
  const positions = [...scrim[1]!.matchAll(/([\d.]+)%/g)].map((m) => Number(m[1]));
  const last = stops[stops.length - 1];
  const band = stops.filter((_, index) => (positions[index] ?? 0) <= 70);
  if (!last || band.length === 0 || positions.length !== stops.length) return null;
  const weakest = Math.min(...band.map((stop) => stop.alpha));
  const lightest = overOpaque({ rgb: [10, 12, 14], alpha: weakest }, [255, 255, 255]);
  const whiteOnLightest = contrastRatio([255, 255, 255], lightest);
  const shadow = (
    overlayRuleDeclarations(base, (selector) => selector === `${overlay} .site-header .wordmark`).get("text-shadow") ?? ""
  ).trim();
  const placed = (selector: string) =>
    (overlayRuleDeclarations(base, (one) => one === selector).get("grid-area") ?? "auto").trim();
  const borders = (["top", "right", "bottom", "left"] as const).filter((side) => {
    const value = (home.get(`border-${side}`) ?? home.get(`border-${side}-width`) ?? "").trim();
    return value !== "" && !/^(0|0px|none)$/i.test(value);
  });
  return {
    cell: `The header and the page body share one grid cell (${overlay} .site-header at ${placed(`${overlay} .site-header`)}, ${overlay} main at ${placed(`${overlay} main`)}, the header taking the top of it): the hero photograph starts at the proposal banner's bottom edge, behind the header. The photograph's own height is unchanged — it is the header's former row that the picture fills — and the page below the hero is the page it was.`,
    surface: `A scrim of the hero's own ink over the top of the photograph, ${stops.length} stops, easing from rgba(10, 12, 14, ${stops[0]!.alpha}) at ${positions[0]}% to alpha ${last.alpha} at ${positions[positions.length - 1]}%, so it has released the picture entirely by the header's bottom edge and there is no band edge to see: ${image}. Its lightest value in the band the type lands in — the box's top 70%, where the wordmark, the wide row's links and the action all sit — is rgba(10, 12, 14, ${weakest}), which is rgb(${lightest.join(", ")}) composited over the lightest pixel a photograph can hold (pure white): white text on that measures ${whiteOnLightest.toFixed(2)}:1 against the ${WASH_TEXT_CONTRAST}:1 this build requires. The control, the focus ring and the wide row's links are judged against the same value. ${borders.length === 0 ? "No rule at either edge: no border is declared on any side of the home header" : `A border IS declared on ${borders.join(", ")} of the home header`}, so nothing separates the header from the proposal banner above it or the hero photograph below it.`,
    text_shadow: shadow === "" ? "none" : shadow,
    measured:
      "The header's own box and row count are rendered numbers, and no stylesheet assertion measures a box: they are taken in a browser at 320/360/390/420px on both fixtures and reported with the change (see design/, 6 Oct 2026).",
    legibility:
      "The scrim, not a glyph shadow, is what carries the type now, and the number above is what it reaches over the worst pixel a photograph can hold — a photograph-independent guarantee, where the ink halo the owner had before could not reach AA over pure white at all. The wordmark keeps its halo as a glyph-edge softener; it is no longer the device that decides legibility.",
    inner_pages:
      "No overlay on an inner page: every overlay rule is scoped to .page--index, which only the home page carries, and inner pages have no photograph — their header keeps the paper surface and the hairline under it (headerOverlayProblems).",
  };
}

/* ------------------------------------- the header's action slot (owner, 6 Oct 2026) */

/**
 * The class the action wears on top of the button treatment, and the two classes the
 * 44px audit found under the design system's promise (backlog `273f40d1`).
 * `headerActionProblems` and `tapTargetProblems` read the stylesheet the bundle ships for
 * exactly these names, so the sizes stay assertable from the CSS rather than only from a
 * browser.
 */
const HEADER_ACTION_CLASS = "header-action";
const TAP_TARGET_CLASSES = ["button--small", "link-quiet"];

/**
 * The declared height of a class in the stylesheet the bundle ships, in px: the larger of
 * `min-height` and `height` on the rules naming it (a used height is
 * `max(height, min-height)`, and `box-sizing: border-box` is on every element, so a
 * min-height of 44px is a border box of at least 44px). `null` when no rule names it.
 */
function declaredHeightPx(css: string, className: string): number | null {
  const rules = overlayStyleRules(css).filter(
    (rule) => rule.at === "" && selectorList(rule.selector).includes(`.${className}`),
  );
  const declared = overlayRuleDeclarations(rules, () => true);
  const lengths = ["min-height", "height"]
    .map((property) => /^([\d.]+)(rem|px)$/.exec((declared.get(property) ?? "").trim()))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => Number(match[1]) * (match[2] === "rem" ? 16 : 1));
  return lengths.length === 0 ? null : Math.max(...lengths);
}

/**
 * The height a set of classes gives one element: the tallest any of them declares, or
 * `null` when no rule names any of them — so "no class here has a height" and "the
 * classes add up to 0px" are not the same answer.
 */
function tallestDeclaredPx(css: string, classes: string[]): number | null {
  const heights = classes.map((name) => declaredHeightPx(css, name));
  return heights.every((px) => px === null) ? null : Math.max(...heights.map((px) => px ?? 0));
}

/** The `<header>` of one page's HTML, or "" when there is none. */
function headerSlice(html: string): string {
  const start = html.indexOf("<header");
  const end = html.indexOf("</header>");
  return start >= 0 && end > start ? html.slice(start, end) : "";
}

/** The class list of a tag's attributes, as an array. */
function classListOf(attrs: string): string[] {
  return (/class="([^"]*)"/.exec(attrs)?.[1] ?? "").split(/\s+/).filter(Boolean);
}

/** One `<a>` inside the header: its own attributes, and its visible markup. */
function headerLinks(header: string): { attrs: string; inner: string }[] {
  return [...header.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({
    attrs: match[1] ?? "",
    inner: match[2] ?? "",
  }));
}

/**
 * The header's action, as a rule the build enforces (owner-approved 6 Oct 2026).
 *
 * The header's second row is a **slot**, not a hardcoded Call link: its label is the
 * page's primary label and its destination is the page's primary action, so a record with
 * a booking page is one edit in the record and not a template change. Nothing pinned the
 * old Call link — `grep -rn call-button test/` matched nothing — so it could have been
 * mislabelled, pointed anywhere or deleted with no failure. What this refuses:
 *
 *   1. **a missing action, or a second one**, on every page that should carry it —
 *      exactly one, so a duplicate target or a dead chip beside it fails;
 *   2. **an action on a page that must not carry one**: the privacy notice (which prints
 *      none of the business's details) and the contact section, where the action would
 *      lead to the page the visitor is already on and, on a `contact-<service>.html`,
 *      would throw away the service that page exists to preselect;
 *   3. **the wrong visible text** — it must be the resolved `copy.contactLabel.label`,
 *      and no `aria-label` or `title` may say something else beside it;
 *   4. **the wrong destination** — it must be `primaryActionHref(record)`, and a
 *      destination inside the bundle must name a page the bundle holds;
 *   5. **a target the stylesheet cannot show is 44px tall** — the element must wear a
 *      class whose own rule declares at least 2.75rem;
 *   6. **an inline handler** (`onclick=` and friends) — the demos work without JavaScript,
 *      and an inline handler is script the self-containment check cannot see, because
 *      `externalReferenceProblems` reads `<script>` tags;
 *   7. **an action that leaves the site without `target="_blank"` and
 *      `rel="noopener noreferrer"`** — the header action is the same destination the body
 *      booking anchor opens in a new tab, and a page we do not control must not be able to
 *      reach back into this one through `window.opener`. `external` is
 *      `primaryActionLabel(record, copy).external`, the same value the renderer reads, so
 *      the check and the page cannot disagree about whether the action leaves the site.
 *
 * The stylesheet is passed in and read explicitly, never assumed: a caller with no CSS
 * gets the markup clauses and makes no height claim — the convention `phoneMenuProblems`
 * sets, and the mistake that broke 31 tests when a check assumed a stylesheet.
 */
export function headerActionProblems(vars: {
  pages: RenderedPage[];
  /** `copy.contactLabel.label` for this record's family. */
  label: string;
  /** `primaryActionHref(record)` — the record's booking page, or the contact page. */
  href: string;
  /** `primaryActionLabel(record, copy).external` — true when the action leaves the site. */
  external: boolean;
  css?: string;
}): string[] {
  const problems: string[] = [];
  const css = vars.css ?? "";
  for (const page of vars.pages) {
    const wanted = headerActionBelongs(page.id);
    const found = headerLinks(headerSlice(page.html)).filter((link) =>
      classListOf(link.attrs).includes(HEADER_ACTION_CLASS),
    );
    if (!wanted) {
      if (found.length > 0) {
        problems.push(
          `${page.file}: the header carries an action, but this page must not have one. The privacy notice prints none of the business's details, and the contact section is where the action leads — here it would point at the page the visitor is already on and, on a per-service page, throw away the service that page exists to preselect (headerActionBelongs).`,
        );
      }
      continue;
    }
    if (found.length === 0) {
      problems.push(
        `${page.file}: the header carries no action. Every page except the privacy notice and the contact section carries exactly one — this page's own primary action (${vars.label} → ${vars.href}) — so a missing slot is a page that asks a visitor for nothing.`,
      );
      continue;
    }
    if (found.length > 1) {
      problems.push(
        `${page.file}: the header carries ${found.length} actions, not one. The second is read as a second way to act, and the first is the page's primary action: one page, one (headerActionBlock).`,
      );
      continue;
    }
    const link = found[0]!;
    if (link.inner.trim() !== esc(vars.label)) {
      problems.push(
        `${page.file}: the header action reads "${link.inner.trim()}", not "${vars.label}" — the label this build resolved for this record (family.ts resolvePrimaryLabel, rule 8). A label typed into the template is how the header and the page's own action come to disagree.`,
      );
    }
    const named = /(aria-label|title)="([^"]*)"/.exec(link.attrs);
    if (named && named[2] !== esc(vars.label)) {
      problems.push(
        `${page.file}: the header action's ${named[1]} reads "${named[2]}" while its visible text is "${link.inner.trim()}". A name that diverges from the visible label makes the control a different thing to a screen reader than to the eye.`,
      );
    }
    const href = /href="([^"]*)"/.exec(link.attrs)?.[1] ?? "";
    if (href !== esc(vars.href)) {
      problems.push(
        `${page.file}: the header action points at "${href || "nothing"}", not at ${vars.href} — this record's primary action (primaryActionHref: the record's own booking page when it carries one, the contact page otherwise).`,
      );
    } else if (!/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) {
      const target = href.split(/[?#]/)[0] ?? "";
      if (!vars.pages.some((one) => one.file === target)) {
        problems.push(
          `${page.file}: the header action points at "${href}", which is not a page in this bundle (${vars.pages.map((one) => one.file).join(", ")}). A link to a file we never built is a 404 on the demo's most prominent control.`,
        );
      }
    }
    if (vars.external) {
      const target = attrOf(link.attrs, "target");
      const rel = attrOf(link.attrs, "rel");
      if (target !== "_blank" || !/\bnoopener\b/.test(rel) || !/\bnoreferrer\b/.test(rel)) {
        problems.push(
          `${page.file}: the header action leaves the site (${vars.href}) without target="_blank" rel="noopener noreferrer" (target=${JSON.stringify(target)}, rel=${JSON.stringify(rel)}). It is the same destination the body booking anchor opens in a new tab — a page we do not control must not be able to reach back into this one through window.opener.`,
        );
      }
    }
    const handler = /\son[a-z]+\s*=/i.exec(link.attrs);
    if (handler) {
      problems.push(
        `${page.file}: the header action carries an inline handler (${handler[0].trim()}). The demos work without JavaScript, and an inline handler is script the self-containment check cannot see — it reads <script> tags.`,
      );
    }
    if (css !== "") {
      const tallest = tallestDeclaredPx(css, classListOf(link.attrs));
      if (tallest === null || tallest < 44) {
        problems.push(
          `${page.file}: the header action is ${tallest === null ? "given no min-height by any rule naming its own classes" : `at most ${tallest}px tall`} in the stylesheet this bundle ships. It is the second of a phone header's two rows, and 44px (2.75rem) is the smallest target this build accepts — the class it wears has to declare it.`,
        );
      }
    }
  }
  return problems;
}

/**
 * The phone controls the 44px audit found short of the design system's promise (backlog
 * `273f40d1`): `.button--small` ("Get directions", 36px) and `.link-quiet` (a 22px line
 * box). Each is checked only where a page actually renders it, so a class that leaves the
 * markup does not leave a rule insisting on a control nobody ships.
 *
 * The stylesheet is read, never assumed — a caller with no CSS gets no size claim.
 */
export function tapTargetProblems(pages: RenderedPage[], css = ""): string[] {
  const problems: string[] = [];
  if (css === "") return problems;
  for (const className of TAP_TARGET_CLASSES) {
    const rendered = new RegExp(`class="[^"]*\\b${className}\\b`);
    const on = pages.filter((page) => rendered.test(page.html));
    if (on.length === 0) continue;
    const px = declaredHeightPx(css, className);
    if (px === null || px < 44) {
      problems.push(
        `${on.map((page) => page.file).join(", ")}: the control wearing "${className}" is ${px === null ? "given no min-height by any rule naming its own class" : `at most ${px}px tall`} in the stylesheet this bundle ships; the design system promises 44×44 (docs/design-system.md) and 44px is the smallest touch target this build accepts. A control a thumb cannot hit is the one defect a visitor blames on the business.`,
      );
    }
  }
  return problems;
}

/**
 * What the manifest records about the header's action and the touch controls beside it,
 * read from the pages and the stylesheet the bundle ships — so a reviewer reads where the
 * action points, why the pages that omit it do, and how big the targets are, rather than
 * inferring any of it from a picture.
 */
export function headerActionMeasure(vars: {
  pages: RenderedPage[];
  label: string;
  href: string;
  css: string;
  /**
   * The booking mode this build resolved (`copy.booking.mode`). The slot takes a booking
   * page in `business` mode only: in `demo` mode it keeps pointing at the contact page,
   * because the notice has to be readable before the tap.
   */
  bookingMode: BookingMode;
}): ManifestHeaderAction {
  const carries: string[] = [];
  const omitted: { file: string; why: string }[] = [];
  for (const page of vars.pages) {
    if (headerActionBelongs(page.id)) carries.push(page.file);
    else
      omitted.push({
        file: page.file,
        why:
          page.id === "privacy"
            ? "the privacy notice prints none of the business's details"
            : "the contact section is where the action leads — here a header action would point at the page the visitor is already on, and on a per-service page would discard the service that page preselects in the HTML",
      });
  }
  const action = headerLinks(headerSlice(vars.pages.find((page) => page.file === "index.html")?.html ?? "")).find(
    (link) => classListOf(link.attrs).includes(HEADER_ACTION_CLASS),
  );
  const classes = action ? classListOf(action.attrs) : ["call-button"];
  return {
    label: vars.label,
    href: vars.href,
    href_source:
      vars.bookingMode === "business"
        ? "the record's own booking_url — a booking link is primary where one exists (owner ruling, 4 Oct 2026)"
        : vars.bookingMode === "demo"
          ? `the demo's contact page (${PAGE_SPECS.contact.file}) — the record's booking_url IS the demonstration page, and on a demonstration the header slot stays the contact action (lead ruling, 8 Oct 2026)`
          : `the demo's contact page (${PAGE_SPECS.contact.file}) — the record carries no booking_url`,
    class: classes.join(" "),
    min_height_px: action ? tallestDeclaredPx(vars.css, classes) : null,
    carries,
    omitted,
    touch_targets: TAP_TARGET_CLASSES.map((name) => ({
      class: name,
      min_height_px: declaredHeightPx(vars.css, name),
      pages: vars.pages.filter((page) => new RegExp(`class="[^"]*\\b${name}\\b`).test(page.html)).map((page) => page.file),
    })),
    basis:
      "The header's second row is the page's primary-action slot (owner-approved 6 Oct 2026): the label is primaryActionLabel(record, copy) and the destination is primaryActionHref(record, copy.booking), so a real record shows its family's own words, a client's booking page takes the slot and says so, and a demonstration leaves the slot exactly as signed off on 7 Oct (contact.html, the neutral contact label) because the notice has to be readable before the tap (lead ruling, 8 Oct 2026). headerActionProblems enforces exactly one action, that label, that destination, a 44px class and no inline handler; tapTargetProblems enforces the two controls the 44px audit (backlog 273f40d1) found short. The header's height and every control's box at 320/360/390/420px are measured in a browser and reported with the change — no stylesheet assertion measures a box.",
  };
}

/** One `<a>` in a page: its attributes, its inner markup, and where it ends. */
function anchorsIn(html: string): { attrs: string; inner: string; end: number }[] {
  return [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({
    attrs: match[1] ?? "",
    inner: match[2] ?? "",
    end: (match.index ?? 0) + match[0].length,
  }));
}

/** One attribute's value, or "" when the tag does not carry it. */
function attrOf(attrs: string, name: string): string {
  return new RegExp(`\\b${name}="([^"]*)"`).exec(attrs)?.[1] ?? "";
}

/** What separates a booking anchor from every other anchor on a page. */
function isBookingAnchor(anchor: { attrs: string }): boolean {
  const classes = classListOf(anchor.attrs);
  return BOOKING_ANCHOR_CLASS.split(" ").every((one) => classes.includes(one)) && /\starget="_blank"/.test(anchor.attrs);
}

/**
 * The booking control's **44px box**, as a rule rather than a comment (lead correction C1,
 * 8 Oct 2026).
 *
 * `button button--ghost` — the class the first draft shipped — is the hero's
 * white-on-photograph treatment, and it is **not** one of the classes the 44px audit
 * measures (`TAP_TARGET_CLASSES`). On the contact pages' `section--alt` paper surface that
 * is white text on near-white paper, and not one check in this file would have said so.
 * The class is data (`BOOKING_ANCHOR_CLASS`, `booking.ts`); this refuses a class list in
 * which **no** class is one the audit sizes, so the defect cannot come back with a green
 * build, and `tapTargetProblems` then reads the winning class's declared `min-height` out
 * of the shipped stylesheet and refuses a bundle that gives it less than 44px.
 */
export function bookingAnchorSizeProblems(className: string): string[] {
  const classes = className.split(/\s+/).filter(Boolean);
  if (classes.some((one) => TAP_TARGET_CLASSES.includes(one))) return [];
  return [
    `the booking control wears ${JSON.stringify(className)}, and none of those classes is measured by the 44px audit (${TAP_TARGET_CLASSES.join(", ")}). A booking link is the one control on these pages that leaves the site and takes a time from a visitor: a class the audit does not read is a control nothing sizes, and a near-invisible one — the hero's white-on-photograph treatment over the contact pages' paper — passes every other check in this file (lead correction C1).`,
  ];
}

/**
 * The booking link, as a rule the build enforces (spec `design/booking-link-spec.md`,
 * lead rulings 8 Oct 2026).
 *
 * A booking link is the one control on a page that **leaves our site and takes a time
 * from a visitor**, so every claim it makes is checked here rather than trusted — the
 * same way the form's delivery notice is (`formDeliveryProblems`). What this refuses:
 *
 *   1. **a mode the phase cannot carry** — a demonstration build must never point at a
 *      business's own booking page (a prospect's calendar is used only after they sign),
 *      and a demonstration page must never ship inside a client's site;
 *   2. **anything but `https`** — no `http`, no relative path, no empty href;
 *   3. **nothing at all in `none` mode** — no anchor, and not even the arrow glyph, so a
 *      record with no booking page renders the approved pages byte for byte;
 *   4. **a link on the wrong page** — exactly the contact section carries it
 *      (`bookingBelongs`): on a demonstration the header slot stays the contact action,
 *      because the notice has to be readable before the tap;
 *   5. **the wrong words** — the anchor's text must be the derived label plus the arrow,
 *      and never a service's name;
 *  5b. **a class the 44px audit does not measure** (`bookingAnchorSizeProblems`) — the
 *      first draft shipped `button button--ghost`, the hero's white-on-photograph
 *      treatment, on the contact pages' near-white paper: about 1.05:1, and invisible to
 *      an audit that does not read that class name (lead correction C1, 8 Oct 2026);
 *   6. **a new tab that does not carry `noopener noreferrer`**, or an inline handler;
 *   7. **the demonstration notice missing, doubled, moved away from the link, naming
 *      someone other than the record's business, or sitting on a page that carries no
 *      booking link** — the notice is the whole reason a demonstration link is honest;
 *   8. **a notice on a business link**, where there is nothing to disclaim;
 *   9. **the header slot changing on a demonstration** — its label and destination are
 *      checked against `copy.contactLabel.label` and `contact.html`, the two things the
 *      owner signed off on 7 Oct, so a link that leaves our site can never appear under
 *      the neutral `Contact Us`;
 *  10. **an `iframe`, `embed` or `object`** — the link is a plain anchor, and nothing
 *      about it may load a third party into the page.
 *
 * The stylesheet and the script are not consulted: this check is about markup, and
 * `externalReferenceProblems` already owns what a page loads.
 */
export function bookingProblems(vars: {
  pages: RenderedPage[];
  record: BusinessRecord;
  /** The booking block this bundle composed (`copy.booking`). */
  booking: BookingCopy;
  /** The phase this bundle is built in — `delivery.mode`. */
  phase: FormDeliveryMode;
  /** `copy.contactLabel.label`: the label the header slot must keep in `demo` mode. */
  contactLabel: string;
  /** The configured demonstration booking page, when the build has one. */
  demoUrl?: string;
}): string[] {
  const problems: string[] = [];
  const { pages, record, booking, phase } = vars;
  const mode = booking.mode;
  const url = booking.href;
  const contactFile = PAGE_SPECS.contact.file;
  const demoUrl = vars.demoUrl ?? "";
  const expectedInner = `${esc(booking.label)}&nbsp;${BOOKING_ARROW}`;

  /* 1. the mode a phase cannot carry (gbp §5.3 rules 1 and 2). */
  if (phase === "demo" && mode === "business") {
    problems.push(
      `this bundle is in the demonstration phase but its booking link points at a business's own booking page (${url || "no URL"}). A prospect's booking page is never used before they sign, and a demonstration must never book into a real calendar — only the demonstration page may be linked while the page is a proposal (gbp §5.3 rule 1).`,
    );
  }
  if (phase === "business" && mode === "demo") {
    problems.push(
      `this bundle is a client's own site but its booking link points at our demonstration page (${url || "no URL"}). The demonstration link may never ship to a client (gbp §5.3 rule 2): the record must carry the client's own booking_url, or none.`,
    );
  }

  /* 2. https only. */
  if (mode !== "none" && !/^https:\/\/[^\s"'<>]+$/.test(url)) {
    problems.push(
      `the booking link points at ${url === "" ? "nothing" : `"${url}"`}, which is not an https URL. The link leaves the site and takes a booking on someone else's page, so it must be a plain https address — no http, no relative path, no empty href (gbp §5.3 rule 4).`,
    );
  }
  if (mode === "demo" && demoUrl !== "" && url !== demoUrl) {
    problems.push(
      `this bundle is in demonstration booking mode but its link points at ${url || "nothing"}, not at the configured demonstration page (${demoUrl}). Demonstration mode is derived by comparing the record's booking_url with ${DEMO_BOOKING_URL_VAR} — if they differ, the mode is not demo.`,
    );
  }

  /* 2b. the control's own box: a class the 44px audit actually measures. */
  if (mode !== "none") problems.push(...bookingAnchorSizeProblems(BOOKING_ANCHOR_CLASS));

  /* 3. `none` mode renders nothing at all. */
  if (mode === "none") {
    if (booking.label !== "" || booking.notice !== "") {
      problems.push(
        `booking mode is none but the build composed a label or a notice for it (${JSON.stringify({ label: booking.label, notice: booking.notice })}). In none mode the booking block is empty data, which is what keeps the approved pages byte-identical.`,
      );
    }
    for (const page of pages) {
      for (const anchor of anchorsIn(page.html)) {
        if (isBookingAnchor(anchor)) {
          problems.push(`${page.file}: carries a booking link although booking mode is none (${booking.basis}). Nothing about a bundle in none mode may change.`);
          break;
        }
      }
      if (page.html.includes(BOOKING_ARROW)) {
        problems.push(`${page.file}: carries the booking arrow ${BOOKING_ARROW} although booking mode is none. The glyph is part of the booking block and nothing else.`);
      }
    }
  }

  /* 4–8. what each page carries, and what it says. */
  if (mode !== "none") {
    for (const page of pages) {
      const on = anchorsIn(page.html).filter(isBookingAnchor);
      const belongs = bookingBelongs(page.file, contactFile);

      if (belongs && on.length !== 1) {
        problems.push(
          `${page.file}: carries ${on.length} booking links, not one. Every page where a visitor is already asking for a time — ${contactFile} and each contact-<service>.html — carries exactly one, directly above the form (render.ts bookingBlock).`,
        );
      }
      if (!belongs && on.length > 0) {
        problems.push(
          `${page.file}: carries a booking link, but the link belongs on the contact pages only. On a demonstration the header slot stays the contact action and no other page carries an anchor, because the notice that keeps the link honest has to be readable before the tap (bookingBelongs).`,
        );
      }

      for (const anchor of on) {
        const href = attrOf(anchor.attrs, "href");
        if (href !== esc(url)) {
          problems.push(`${page.file}: the booking link points at "${href}", not at ${url || "nothing"} — the URL this build resolved from the record's booking_url (${booking.basis}).`);
        }
        if (anchor.inner.trim() !== expectedInner) {
          problems.push(
            `${page.file}: the booking link reads "${anchor.inner.trim()}", not "${expectedInner}" — the label ${JSON.stringify(booking.label)} for booking mode ${mode} plus the ${BOOKING_ARROW} glyph (copy.ts, one source). A label typed into the template is how a page comes to promise something the link does not do.`,
          );
        }
        if (booking.external) {
          /* There is deliberately no "carries no target=_blank" clause here: `isBookingAnchor`
             identifies a booking anchor as one wearing this bundle's class AND opening in a
             new tab (the class list alone is not enough — the home page's "More about" link
             wears the same two classes), so such a clause can never fire. The case it named
             is still refused: an anchor that loses target is no longer the one this page
             must carry, and clause 4 above fails it as "carries 0 booking links, not one". */
          if (!/rel="[^"]*\bnoopener\b/.test(anchor.attrs) || !/rel="[^"]*\bnoreferrer\b/.test(anchor.attrs)) {
            problems.push(`${page.file}: the booking link opens a new tab without rel="noopener noreferrer" (rel=${JSON.stringify(attrOf(anchor.attrs, "rel"))}). A page we do not control must not be able to reach back into this one through window.opener.`);
          }
        }
        const handler = /\son[a-z]+\s*=/i.exec(anchor.attrs);
        if (handler) {
          problems.push(`${page.file}: the booking link carries an inline handler (${handler[0].trim()}). The demos work without JavaScript, and an inline handler is script the self-containment check cannot see — it reads <script> tags.`);
        }

        /* 7. the demonstration notice: once, adjacent, naming the business. */
        if (mode === "demo" && belongs) {
          if (booking.notice === "") {
            problems.push(`${page.file}: carries a demonstration booking link with no notice. A demonstration link must say whose page it opens, in words a visitor reads before the tap (gbp §5.3 rule 3).`);
          } else {
            const printed = esc(booking.notice);
            const count = page.html.split(printed).length - 1;
            if (count !== 1) {
              problems.push(`${page.file}: the demonstration notice appears ${count} time(s), not once. It belongs under the link it describes, once per page — a notice repeated around the page, or shown on a page with no booking link, stops reading as a notice about that link.`);
            }
            if (!booking.notice.includes(record.name)) {
              problems.push(`the demonstration notice does not name the business this page is about (${record.name}). "Nothing booked there is an appointment with …" is only honest when it says whose appointment it is not.`);
            }
            // Immediately below the anchor's own paragraph — the visitor reads it
            // before the tap, not after it.
            const tail = page.html
              .slice(anchor.end)
              .replace(/^\s*<\/p>\s*/, "")
              .replace(/^\s*(?:<!--[\s\S]*?-->\s*)*/, "");
            if (!tail.startsWith(`<p class="form-note">${printed}</p>`)) {
              problems.push(`${page.file}: the demonstration notice is not directly below the booking link. It must be the next thing a visitor reads after the anchor that opens the page it describes — never revealed by the tap, never elsewhere on the page.`);
            }
          }
        }
      }

      /* 7b. the notice belongs on a page that carries the link it describes. The clause
         above only reaches pages that carry the anchor, so a notice copied onto a page
         with no booking link passed unrefused while the refusal's own sentence promised
         it would not ("or shown on a page with no booking link"). */
      if (mode === "demo" && booking.notice !== "" && !belongs && on.length === 0) {
        const printed = esc(booking.notice);
        const count = page.html.split(printed).length - 1;
        if (count > 0) {
          problems.push(
            `${page.file}: carries the demonstration notice ${count} time(s) but no booking link. A notice about a link has to sit beside that link: elsewhere it reads as a claim about the page it is on (bookingProblems clause 7).`,
          );
        }
      }

      /* 8. a business link carries no notice. */
      if (mode === "business" && booking.notice !== "") {
        problems.push(`booking mode is business but the build composed a demonstration notice. A client's own booking page has nothing to disclaim, and the demonstration notice on a client's site tells a visitor the booking is ours.`);
      }
    }

    /* 9. the header slot on a demonstration: unchanged, label and destination. */
    if (mode === "demo") {
      for (const page of pages) {
        if (!headerActionBelongs(page.id)) continue;
        const slice = headerSlice(page.html);
        for (const action of headerLinks(slice).filter((link) => classListOf(link.attrs).includes(HEADER_ACTION_CLASS))) {
          const href = attrOf(action.attrs, "href");
          if (action.inner.trim() !== esc(vars.contactLabel)) {
            problems.push(
              `${page.file}: in demonstration booking mode the header action reads "${action.inner.trim()}", not "${vars.contactLabel}". On a demonstration the slot is deliberately unchanged (owner sign-off, 7 Oct): a link that leaves our site must never stand under the neutral contact label, and the notice it would need cannot fit in a header.`,
            );
          }
          if (href !== esc(contactFile)) {
            problems.push(`${page.file}: in demonstration booking mode the header action points at ${href || "nothing"}, not ${contactFile}. The demonstration link lives in the page body only — the header cannot carry a notice, and a visitor must be able to read one before the tap.`);
          }
        }
        if (url !== "" && slice.includes(esc(url))) {
          problems.push(`${page.file}: the demonstration booking URL appears in the header. A demonstration link may never take the header slot (lead ruling, 8 Oct 2026).`);
        }
      }
    }
  }

  /* 10. nothing loads a third party into the page. */
  for (const page of pages) {
    const embedded = /<(iframe|embed|object)\b/i.exec(page.html);
    if (embedded) {
      problems.push(`${page.file}: carries a <${embedded[1]!.toLowerCase()}>. A booking link is always a plain anchor — never an embed, a frame or a script — or the page stops being a page we can say loads nothing (gbp §5.3 rule 4).`);
    }
  }

  return problems;
}



/** The furniture the demonstration phase requires, as the manifest lists it. */
const MANIFEST_PHASE_REQUIRED = [
  "the proposal banner, first content element in <body> and above the header",
  "the same disclaimer in the footer, beside the business's name",
  "the takedown line in the footer",
  'the <meta name="robots" content="noindex, nofollow"> marker',
  "the demonstration paragraph in the delivered README",
];

/** The furniture the business phase refuses, as the manifest lists it. */
const MANIFEST_PHASE_REFUSED = PROPOSAL_FURNITURE.map(([what]) => what).concat(
  DEMO_ONLY_PROSE.map(([what]) => what),
);

/**
 * The unsolicited-proposal furniture: **required in the demonstration phase and refused
 * in the business phase**, per page, and in the README that ships beside the pages.
 *
 * This is the phase half of the plan's honesty rule, and it is one function with two
 * directions rather than two checks, because the two must never drift apart:
 *
 *   `demo`      every page carries the banner (first content element, above the header),
 *               the same disclaimer in the footer beside the business's name, the
 *               takedown line and `noindex, nofollow`; the README carries the
 *               demonstration paragraph. A page that lost one of them is refused.
 *   `business`  none of them appears anywhere. A client's own site is not a proposal: it
 *               may not carry our banner, our disclaimer, our takedown line or our
 *               `noindex` marker, and the README that ships with it may not tell its owner
 *               their website was built as somebody else's pitch (WORKFLOW.md rule 9).
 *
 * The refusals are written as **furniture detection** rather than "is this string
 * missing": in the business phase the banner and the disclaimer are empty strings, so a
 * search for those would prove nothing. Each pattern names the thing itself, so this gate
 * still refuses the furniture if a later change writes it in different words.
 */
export function phaseFurnitureProblems(vars: {
  pages: RenderedPage[];
  record: BusinessRecord;
  copy: DemoCopy;
  delivery: FormDelivery;
  /** The delivered README, when the caller has it — it ships inside the bundle. */
  readme?: string;
}): string[] {
  const { pages, copy, delivery, readme } = vars;
  const problems: string[] = [];
  const demo = delivery.mode === "demo";

  for (const page of pages) {
    const html = page.html;
    const on = `on ${page.file}`;

    if (demo) {
      if (!/<meta\s+name="robots"\s+content="noindex,\s*nofollow">/.test(html)) {
        problems.push(`${on}: missing or malformed <meta name="robots" content="noindex, nofollow">`);
      }
      // Escape-aware: the renderer writes the banner through `esc()`, so a record whose
      // name carries an HTML-special character ("Bellamy & Sons Garden Supply") reaches
      // the page as `Bellamy &amp; Sons`. Comparing the raw composed string against the
      // escaped page refused a page that printed the banner correctly.
      const banner = esc(copy.banner);
      const disclaimer = esc(copy.footerDisclaimer);
      if (!html.includes(banner)) problems.push(`${on}: the proposal banner text is not present`);
      if (html.indexOf(banner) > html.indexOf("<header")) problems.push(`${on}: the banner is not above the header`);
      // The banner has to be the first content element in the body. The skip link is
      // allowed in front of it: it is a keyboard affordance, not content, and it is
      // invisible until focused.
      const inBody = html.slice(html.indexOf("<body>") + 6).replace(/<!--[\s\S]*?-->/g, " ").trim();
      const afterSkip = inBody.startsWith('<a class="skip-link"')
        ? inBody.slice(inBody.indexOf("</a>") + 4).trim()
        : inBody;
      if (!afterSkip.startsWith('<div class="proposal-banner"')) {
        problems.push(`${on}: the proposal banner is not the first content element in <body>, so a visitor can meet the business's name before they learn the page is our proposal`);
      }
      if (!html.includes(disclaimer)) {
        problems.push(`${on}: the footer disclaimer is not present next to the business's name`);
      } else {
        // Presence was never the whole rule: checklist #3 says the disclaimer sits **with
        // the business's name and contact details**, in the footer. It was written there by
        // the renderer and asserted by nothing, so a disclaimer once counted in the page
        // body — or inside the footer but above the name — passed. Both are refused here.
        const footerAt = html.indexOf("<footer");
        const footerEnd = footerAt >= 0 ? html.indexOf("</footer>", footerAt) : -1;
        const footer = footerAt >= 0 && footerEnd > footerAt ? html.slice(footerAt, footerEnd) : "";
        if (!footer.includes(disclaimer)) {
          problems.push(
            `${on}: the footer disclaimer is outside <footer>. It is only somewhere on the page — the disclaimer belongs beside the business's name and its contact details, in the footer, where the visitor reading them also reads who the page is from.`,
          );
        } else if (footer.indexOf(disclaimer) < footer.indexOf('class="footer-biz"')) {
          problems.push(
            `${on}: the footer disclaimer sits inside <footer> but above the business's name rather than beside it. Checklist #3 puts the disclaimer with the name and contact details it qualifies.`,
          );
        }
      }
      if (!html.includes(esc(copy.footer.takedown))) {
        problems.push(
          `${on}: the takedown line is not present. Every demonstration page tells a visitor that it is an unsolicited proposal and that it comes down on request (WORKFLOW.md rule 9); a page without it reads as the business's own site.`,
        );
      }
      continue;
    }

    // Business phase: the whole set is refused, and the refusal names what it found.
    // Both lists: the unsolicited-proposal furniture *and* the demonstration's own
    // sentences. A client's page may carry neither.
    for (const [what, pattern] of [...PROPOSAL_FURNITURE, ...DEMO_ONLY_PROSE]) {
      if (pattern.test(html)) {
        problems.push(
          `${on}: carries ${what}, but this bundle is a delivered site (${delivery.basis}). ` +
            `The unsolicited-proposal furniture belongs to the demonstration phase and nowhere else: a client's own page must not introduce itself as somebody's proposal, hide the client from search engines, or promise a takedown that is not ours to offer — and must not be told what a demonstration page would say.`,
        );
      }
    }
  }

  if (readme !== undefined) {
    if (demo) {
      if (!readme.includes(DEMO_README_MARKER)) {
        problems.push(
          `the delivered README does not say the bundle is a demonstration ("${DEMO_README_MARKER}" is missing). ` +
            `The README ships inside the folder and is the first thing anyone opening it reads, so it carries the demonstration paragraph for the same reason the pages carry the banner.`,
        );
      }
    } else {
      for (const [what, pattern] of [...PROPOSAL_FURNITURE, ...DEMO_ONLY_PROSE]) {
        if (pattern.test(readme)) {
          problems.push(
            `the delivered README carries ${what}, but this bundle is a delivered site. ` +
              `A paying client's own README may not tell them their website was built as an unsolicited proposal, that it is marked noindex, that it comes down on request, or what a demonstration page would say — it is the client's own instruction sheet, and it describes the client's own site.`,
          );
        }
      }
    }
  }

  return problems;
}

/**
 * **The build's own record, and the rule that a client never receives one.**
 *
 * The record (`manifest.json`) is the build's own account of itself, and it is written for
 * us: it lists the demonstration's refused furniture by name, quotes the owner's directions
 * and the lead's rulings with their dates, names our own switches, calls other bundles "the
 * review copy", and carries reason prose — "…describe an unconfirmed proposal whose details
 * we had to find, and a client's own site is neither". The plan's rule is flat: **"A client's
 * files never describe the demonstration phase."** A folder is handed to a client whole, and
 * its delivered README tells them to upload the folder as it is, so the record does not
 * merely sit beside the site — it would land in the client's own public web root.
 *
 * So the record is a **phase item**, like the banner: required while a bundle is a
 * demonstration, refused once it is a delivered site. This is one function with two
 * directions, so the two can never drift apart:
 *
 *   `demo`      the folder carries our record, or the build fails. A demonstration without
 *               its record is a bundle nobody can review from the artifact.
 *   `business`  the folder carries no record, and no file of the site carries a line of the
 *               prose written for us. What it found is named, file and line, so the refusal
 *               says which file in the client's folder printed our working notes.
 *
 * It reads **the folder the build has just written** rather than the intention that wrote
 * it, which is why it is not a clause inside `complianceChecks`: the artifact does not exist
 * until the bundle is written, and every other rule in this file judges intent. That is also
 * what makes it provable — doctoring the line that decides whether a delivered bundle ships
 * the record, and rebuilding the delivered fixture, leaves the record on disk and this
 * refuses the folder by name (`test/delivered-record.test.ts`, and the build evidence in
 * `docs/handover-pack.md`).
 */
export function internalRecordProblems(vars: {
  mode: FormDeliveryMode;
  /** Every text file of the bundle folder, read back after the build wrote it. */
  carried: readonly { file: string; contents: string }[];
}): string[] {
  const { mode, carried } = vars;
  const found: { file: string; what: string }[] = [];
  for (const file of carried) {
    for (const [what, pattern] of INTERNAL_RECORD_MARKERS) {
      if (matches(pattern, file.contents)) found.push({ file: file.file, what });
    }
  }

  // Entry 0 of the marker list is the record's own mark — the line every record this build
  // writes opens with, whatever the file is called. Both directions read it, so a marker
  // table that lost it would leave the required half checking nothing.
  const mark = INTERNAL_RECORD_MARKERS[0]!;

  if (mode === "demo") {
    return found.some((hit) => hit.what === mark[0])
      ? []
      : [
          `this folder is a demonstration and carries no record of itself: the build's own record (manifest.json, marked with the line ${JSON.stringify(mark[1].source)}) is not in it. ` +
            `The record is how a reviewer reads what a bundle did rather than inferring it (WORKFLOW.md, "Modular development" rule 4c), so the demonstration phase requires it exactly as it requires the proposal banner — and a demonstration is the one phase allowed to carry it.`,
        ];
  }

  return found.map(
    (hit) =>
      `${hit.file}: carries ${hit.what}, but this bundle is a delivered site. ` +
      `A client's files never describe the demonstration phase: the build's own record is written for us, not for them — it lists the furniture a proposal carries, quotes the owner's directions and the lead's rulings, and explains decisions in a register the client did not ask for. ` +
      `A delivered bundle is the site and the client's own README; the demonstration keeps every line of the record.`,
  );
}

/**
 * **A bundle ships exactly the fonts its stylesheet declares — and each one's licence.**
 *
 * The fonts are the one part of a page a browser fetches by a name written in the *stylesheet*
 * rather than in the HTML, so nothing else in this build compares the two sets: the
 * reference-exists check sees a `url()` and a file and cannot tell whether the *set* is right.
 * The Northshore theme made that a live risk — it declares Source Serif 4 and leaves Fraunces
 * out, so its bundle must carry one face and not the other — and a copy loop that fell back to
 * the shared list, or a renderer that wrote the shared block into the theme's stylesheet, would
 * publish a page whose type is not the type the owner approved, with every other check green.
 *
 * Three rules, each read in both directions:
 *
 *   declared → shipped   every `url("fonts/…")` of an `@font-face` is a file the bundle carries,
 *                        or the browser asks for a font that is not there;
 *   shipped → declared   every font file in `fonts/` is declared by some `@font-face`, or the
 *                        bundle carries weight no page can load — and, in the theme's case, the
 *                        face it replaced quietly travelled along;
 *   licence travels     every shipped font file has its licence text named in
 *                        `FONT_LICENCE_FILES` and that text is in `fonts/` too, and no licence
 *                        text rides in a bundle carrying no font it belongs to.
 *
 * It reads the **folder the build has just written** (the names in `fonts/`), not the list the
 * copy loop meant to write, which is why it is not a clause inside `complianceChecks`: the fonts
 * do not exist until the bundle is written. That is also what makes it provable — dropping the
 * theme's face from `NORTHSHORE_THEME_FONT_FILES`, or its licence from `FONT_LICENCE_FILES`,
 * fails the build by name (the doctor and the mutation sweep are in `test/font-assets.test.ts`).
 */
export function fontAssetProblems(vars: {
  /** The stylesheet this bundle ships, as rendered. */
  css: string;
  /** The names in the bundle's `fonts/` folder, read back after the build copied them in. */
  fontsInBundle: readonly string[];
  /** font file → the licence text that must travel with it. Absent means the real table. */
  licences?: Readonly<Record<string, string>>;
}): string[] {
  const licences = vars.licences ?? FONT_LICENCE_FILES;
  const problems: string[] = [];

  // What the stylesheet declares, and from where.
  const declared: { family: string; file: string }[] = [];
  for (const block of vars.css.matchAll(/@font-face\s*\{([^}]*)\}/g)) {
    const body = block[1] ?? "";
    const family = /font-family\s*:\s*["']?([^;"'\n}]+?)["']?\s*;/.exec(body)?.[1]?.trim() ?? "";
    const sources = [...body.matchAll(/url\(\s*["']?([^"')]+?)["']?\s*\)/g)].map((m) => (m[1] ?? "").trim());
    const named = family ? `"${family}"` : "an unnamed family";
    if (sources.length === 0) {
      problems.push(
        `the stylesheet has an @font-face for ${named} with no url() source: a face declared from nowhere is a face the browser cannot load, and this bundle has no file in fonts/ behind it.`,
      );
      continue;
    }
    for (const source of sources) {
      const match = /^fonts\/([^/]+)$/.exec(source);
      if (!match) {
        problems.push(
          `the stylesheet declares ${named} from ${JSON.stringify(source)}: a bundle's fonts are files in fonts/ beside the stylesheet, loaded by a relative url(), so this face points at a file this bundle does not carry.`,
        );
        continue;
      }
      declared.push({ family, file: match[1]! });
    }
  }

  const declaredFiles = new Set(declared.map((face) => face.file));
  const shippedFonts = vars.fontsInBundle.filter((name) => FONT_FILE.test(name)).sort();
  const shippedLicences = vars.fontsInBundle.filter((name) => FONT_LICENCE_FILE.test(name)).sort();

  if (shippedFonts.length === 0) {
    problems.push(
      `the bundle's fonts/ folder holds no font file at all (${vars.fontsInBundle.length} name(s) in it): every page declares its faces in styles.css and loads them from fonts/, so a bundle without one has lost the type it was designed in.`,
    );
  }

  for (const face of declared) {
    if (!shippedFonts.includes(face.file)) {
      problems.push(
        `the stylesheet declares ${face.family ? `"${face.family}"` : "a face"} from fonts/${face.file}, but the bundle does not ship that file — the browser would ask for a font that is not there and fall back to Georgia.`,
      );
    }
  }
  for (const file of shippedFonts) {
    if (!declaredFiles.has(file)) {
      problems.push(
        `the bundle ships fonts/${file}, but no @font-face in its stylesheet declares it — a bundle ships the fonts it uses, so this one carries a face no page can load (the shared display face left behind after the theme replaced it, or a copy loop that wrote more than the stylesheet asks for).`,
      );
    }
    const licence = licences[file];
    if (!licence) {
      problems.push(
        `fonts/${file} ships with no licence text named for it in FONT_LICENCE_FILES: an OFL font travels with its licence, so a face whose licence this build cannot name is a face we may not redistribute.`,
      );
      continue;
    }
    if (!shippedLicences.includes(licence)) {
      problems.push(
        `fonts/${file} ships without its licence: FONT_LICENCE_FILES names ${licence} for it and fonts/${licence} is not in the bundle. The licence travels with the font, inside the folder the client is handed.`,
      );
    }
  }
  for (const licence of shippedLicences) {
    if (!shippedFonts.some((file) => licences[file] === licence)) {
      problems.push(
        `the bundle ships fonts/${licence}, a licence text no font in it belongs to — a stray licence is a file the client is handed with no font it licenses.`,
      );
    }
  }

  return problems;
}

/**
 * The refusals themselves, checked as a **class** rather than one at a time.
 *
 * Every refusal in this generator is a named pattern in a list, and a pattern can stop
 * matching the thing it names without anything else changing: the 9 Oct leak had
 * `MANIFEST_PHASE_REFUSED` listing "the demonstration paragraph in the delivered README"
 * while no pattern in the build matched that paragraph. `refusal-coverage.ts` walks the
 * registry and proves each entry can still refuse the prose it names; this is where a build
 * is held to it, so a bundle whose own refusal tables have rotted fails to build rather
 * than shipping a guard that quietly does nothing.
 */
export function refusalCoverageChecks(): string[] {
  return [
    ...refusalCoverageProblems(REFUSAL_LISTS),
    ...manifestClaimProblems({
      claim: "MANIFEST_PHASE_REFUSED",
      manifest: MANIFEST_PHASE_REFUSED,
      lists: PHASE_REFUSAL_LISTS,
    }),
  ];
}

/**
 * The clauses for a photograph the client supplied (`license` starting "Client-supplied").
 *
 * A client's own photograph is the one image kind a **delivered** build may carry and a
 * demonstration may not. An unsolicited proposal has no client to have supplied anything,
 * and a real business's photograph is exactly what "no business's own logo, photos or copy
 * in a demo — ever" forbids; the licence kind is refused here by name, so a demonstration
 * that declares one cannot build.
 *
 * The credit is checked on the rendered pages, never asserted: every page that shows the
 * picture must print the sentence `clientPhotoCredit` composes from the recorded author,
 * and a page that shows no such picture must not print it. A picture with no author
 * recorded fails first — a credit line built from an empty author names nobody.
 */
export function clientPhotoProblems(vars: {
  pages: RenderedPage[];
  record: BusinessRecord;
  images: ManifestImage[];
  /** The phase this bundle is built for, from `delivery.mode` — never inferred here. */
  phase: "demo" | "business";
}): string[] {
  const { pages, record, images, phase } = vars;
  const problems: string[] = [];
  const photos = images.filter(isClientSuppliedImage);
  if (photos.length === 0) return problems;

  for (const image of photos) {
    if (phase !== "business") {
      problems.push(
        `image ${image.file} declares the licence "client-supplied" (${JSON.stringify(image.license)}) on a demonstration bundle. A client-supplied photograph is the client's own picture of their own business, so only a delivered build may carry one: an unsolicited proposal has no client to have supplied anything. Declare CC0/public domain or a labelled AI-generated fallback, or build this record in the delivered phase.`,
      );
    }
    const author = (image.author ?? "").trim();
    if (author === "" || /^(unknown|n\/a|unattributed)$/i.test(author)) {
      problems.push(
        `image ${image.file} is recorded as client-supplied but names no author (author: ${JSON.stringify(image.author ?? "")}). The credit line the page prints is built from the recorded author, so a photograph nobody is credited for cannot be published honestly — record who took it.`,
      );
    }
  }

  // One credit per photograph, from the one function the page's caption uses, so the page
  // and the check cannot disagree about the sentence a client's picture carries.
  const credits = photos.map((image) => ({ image, credit: clientPhotoCredit(record.name, image.author) }));
  for (const page of pages) {
    const spec = PAGE_SPECS[page.id];
    const on = `on ${page.file}`;
    const shown = credits.filter(({ image }) => spec.slots.includes(image.role));
    for (const { image, credit } of shown) {
      if (!page.html.includes(esc(credit))) {
        problems.push(
          `${on}: shows the client-supplied ${image.role} photograph (${image.file}) with no credit line under it. A client's own photograph is not a stock picture, so the page must say whose it is; expected the page to contain: "${credit}"`,
        );
      }
    }
    if (shown.length === 0) {
      const stray = credits.find(({ credit }) => page.html.includes(esc(credit)));
      if (stray) {
        problems.push(
          `${on}: carries the client-photograph credit "${stray.credit}" although this page shows no client-supplied photograph — a credit on a page with no such picture names an author for a picture the visitor cannot see.`,
        );
      }
    }
  }
  return problems;
}

/**
 * **The service card pictures** — every clause a card image has to satisfy, in one place.
 *
 * A record may illustrate the card for a service (`images[].role: "service"`, naming the
 * service in `images[].service`). That is a new kind of picture with its own obligations,
 * and each one is a clause here, because a picture on a card is a claim about the work:
 *
 *   1. **it names its service**, and that service is one the record actually lists — a card
 *      picture belongs to one card, and a picture for a service nobody offers has no card;
 *   2. **the manifest records every card picture the record declares**, so the audit trail
 *      and the page cannot disagree about which picture is on which card;
 *   3. **its licence is a labelled AI-generated illustration.** A card picture is a generic
 *      illustration of the work, never a photograph of somebody's business, so CC0/PD and a
 *      client-supplied photograph are refused by name;
 *   4. **it travels with its variants**: every file the manifest lists for it is in the
 *      bundle, not only the widest one the page's `src` happens to use;
 *   5. **it is rendered on that service's card, with the label printed.** The picture is
 *      checked inside the card whose own action points at that service's page, and the
 *      AI-illustration sentence is checked there too — and a card may not show another
 *      service's picture.
 *
 * Every clause is a refusal, and the tests mutate one condition at a time to prove each
 * one can fail. With no card picture in the record the whole function is silent, so Maple
 * Avenue and every client build are untouched by it.
 */
export function serviceCardImageProblems(vars: {
  record: BusinessRecord;
  /** The images as the bundle's manifest records them. */
  images: ManifestImage[];
  pages: RenderedPage[];
  /** Every file the bundle really holds, bundle-relative. */
  bundleFiles: string[];
}): string[] {
  const { record, images, pages, bundleFiles } = vars;
  const problems: string[] = [];
  const declared = (record.images ?? []).filter((image) => image.role === "service");
  const cards = images.filter((image) => image.role === "service");
  const byKey = new Map(normaliseServices(record).map((service) => [service.name.trim().toLowerCase(), service.name]));
  const label = serviceCardIllustrationLabel();
  const inBundle = new Set(bundleFiles);
  const show = (image: ManifestImage) => image.file ?? "(no file)";

  // 1. Naming: which service, and one this record lists.
  for (const image of cards) {
    const named = (image.service ?? "").trim();
    if (named === "") {
      problems.push(
        `the service card image ${show(image)} names no service. A card picture belongs to one card, so the record must say which service it illustrates (images[].service); nothing here guesses it from the file name or the order of the list.`,
      );
    } else if (!byKey.has(named.toLowerCase())) {
      problems.push(
        `the service card image ${show(image)} names the service "${named}", which this record does not list. A picture for a service nobody offers has no card to sit on — record the service under "services", or drop the picture.`,
      );
    }
  }

  // 2. The manifest records every card picture the record declares.
  for (const entry of declared) {
    const named = (entry.service ?? "").trim().toLowerCase();
    if (!cards.some((image) => (image.service ?? "").trim().toLowerCase() === named)) {
      problems.push(
        `the record declares a service card image for "${entry.service ?? "(no service)"}" (${(entry.file ?? (entry.variants ?? []).map((v) => v.file).join(", ")) || "no file"}) and the manifest does not record it. A picture the audit trail has lost is a picture nobody can check the licence of, so the bundle may not ship it.`,
      );
    }
  }

  // 3. A card picture is a labelled AI-generated illustration, and nothing else.
  for (const image of cards) {
    if (!isIllustrativeImage(image)) {
      problems.push(
        `the service card image ${show(image)} declares the licence "${image.license}". A service card picture must be a labelled AI-generated illustration (a licence starting "AI-generated"): a card shows a generic illustration of the work, never a photograph of somebody's business.`,
      );
    }
  }

  // 4. Every file of the set travels with it.
  for (const image of cards) {
    const files = (image.variants ?? []).filter((v) => v.file).map((v) => v.file);
    if (files.length === 0 && image.file) files.push(image.file);
    if (files.length === 0) {
      problems.push(
        `the service card image for "${image.service ?? "(no service)"}" has no file in the bundle, so the card would refer to a picture it does not contain.`,
      );
      continue;
    }
    for (const file of files) {
      if (!inBundle.has(file)) {
        problems.push(
          `the service card image ${file} is recorded in the manifest and is not in the bundle. A card picture travels with every variant the record lists, not only the widest one the page's src uses.`,
        );
      }
    }
  }

  // 5. Rendered on that service's card, with the label printed.
  for (const page of pages) {
    if (page.id !== "index" && page.id !== "services") continue;
    const on = `on ${page.file}`;
    if (cards.length === 0) {
      if (page.id === "services" && page.html.includes(esc(label))) {
        problems.push(`${on}: carries the AI-illustration label although no service card shows a picture`);
      }
      continue;
    }
    const blocks = page.html.split("<li>").slice(1);
    for (const image of cards) {
      const service = byKey.get((image.service ?? "").trim().toLowerCase());
      if (!service) continue; // clause 1 already refused it
      const block = blocks.find((candidate) => candidate.includes(`href="${servicePageFile(service)}#form"`));
      if (!block) {
        problems.push(
          `${on}: no service card for "${service}", so the picture recorded for it has nowhere to be shown. The card for a service is the page whose action points at ${servicePageFile(service)}.`,
        );
        continue;
      }
      if (image.file && !block.includes(`src="${esc(image.file)}"`)) {
        problems.push(
          `${on}: the card for "${service}" does not show the picture recorded for it (${image.file}). A card picture is rendered on the card of the service it names, and nowhere else.`,
        );
      }
      if (isIllustrativeImage(image) && !block.includes(esc(label))) {
        problems.push(
          `${on}: the card for "${service}" shows an AI-generated picture with no label saying so. Expected the card to contain: "${label}"`,
        );
      }
      for (const other of cards) {
        if (other === image || !other.file) continue;
        if (block.includes(`src="${esc(other.file)}"`)) {
          problems.push(
            `${on}: the card for "${service}" shows the picture recorded for "${other.service ?? "(no service)"}". Each card shows its own service's picture and no other.`,
          );
        }
      }
    }
  }

  return problems;
}

/**
 * The business's current website is recorded and **never printed** (intake question 14,
 * `ops/post-agreement-intake-questionnaire.md`).
 *
 * `website_url` exists because that answer had nowhere to live: a prospect's current site
 * is one of the first things we ask for and the one fact the record could not hold. It is
 * **not** a link on the page. A demonstration is built for a business that has no site yet
 * — printing the old one would send the visitor away from the page we built — and a
 * delivered site's address is the domain it is served from, not a field. So the value is
 * stored, carried into no page and no manifest, and two things are refused here by name:
 *
 *   1. a value that is not an **absolute `https` URL**. A bare `example.com`, an `http://`
 *      address, a `mailto:` or anything with no host is not a link we could trust if we
 *      ever did print it, and a typo caught here is caught before it reaches a client's
 *      record. A blank value is treated as absent: an owner answering "no website" has
 *      nothing to record.
 *   2. any page that **presents** it — as a booking or a contact action, or anywhere else.
 *      A page's own routes are the form, the phone number and the business's booking page;
 *      the current website is none of those. A record whose `booking_url` *is* its website
 *      is refused the same way: the booking link must point at a page that really books,
 *      and "the website we already have" is not that.
 */
export function websiteUrlProblems(vars: {
  record: BusinessRecord;
  pages: RenderedPage[];
  /** The booking URL this build resolved, so a link that points at the website is refused. */
  bookingUrl?: string;
}): string[] {
  const problems: string[] = [];
  const raw = (vars.record as { website_url?: unknown }).website_url;
  if (raw === undefined || raw === null) return problems;
  if (typeof raw !== "string") {
    problems.push(
      `the record's website_url is not a string (${JSON.stringify(raw)}). It is the business's current website as the client gave it: one absolute https address, or nothing at all.`,
    );
    return problems;
  }
  const value = raw.trim();
  if (value === "") return problems;

  let parsed: URL | null = null;
  try {
    parsed = new URL(value);
  } catch {
    parsed = null;
  }
  if (!parsed || parsed.protocol !== "https:" || parsed.hostname === "" || /\s/.test(value)) {
    problems.push(
      `the record's website_url ("${value}") is not an absolute https URL. It is stored and never printed, so nothing on a page breaks — but a record we cannot read as one address is a record we cannot check, and the questionnaire asks for a link, not a sentence.`,
    );
    return problems;
  }

  // Every shape the address could take on a page: as given, HTML-escaped, without its
  // scheme, and (for a bare domain) the host on its own — the last only where the record's
  // own email address does not already contain that host, so a business at `example.com`
  // with the address `shop@example.com` is not refused for printing its own email.
  const forms = new Set<string>();
  const add = (form: string) => {
    if (form !== "") forms.add(form);
  };
  const hostPath = `${parsed.host}${parsed.pathname}${parsed.search}`;
  add(value);
  add(esc(value));
  add(hostPath);
  add(esc(hostPath));
  add(`//${hostPath}`);
  if (parsed.pathname === "/" && parsed.search === "") {
    const elsewhere = `${vars.record.email ?? ""} ${vars.record.form_recipient ?? ""}`.toLowerCase();
    if (!elsewhere.includes(parsed.host.toLowerCase())) add(parsed.host);
  }

  for (const page of vars.pages) {
    const hit = [...forms].find((form) => page.html.includes(form));
    if (hit !== undefined) {
      problems.push(
        `${page.file}: prints the record's website_url (${hit}). The business's current website is stored and never printed: it is not a booking or contact action on the page, and a page that shows it sends the visitor away from the one we built.`,
      );
    }
  }

  const sameAddress = (candidate: string): boolean => {
    const c = candidate.trim();
    if (c === "" || parsed === null) return false;
    try {
      const other = new URL(c);
      return (
        other.protocol === parsed.protocol &&
        other.host.toLowerCase() === parsed.host.toLowerCase() &&
        (other.pathname || "/") === (parsed.pathname || "/") &&
        other.search === parsed.search
      );
    } catch {
      return false;
    }
  };
  const bookingRaw = typeof vars.record.booking_url === "string" ? vars.record.booking_url : "";
  if (sameAddress(bookingRaw)) {
    problems.push(
      `the record's booking_url is its website_url ("${value}"). The current website is stored and never printed, and it is not a booking action: a booking link must point at a page that really books a time.`,
    );
  } else if (sameAddress(vars.bookingUrl ?? "")) {
    problems.push(
      `this build's booking link points at the record's website_url ("${value}"). The current website is stored and never printed, and it is not a booking action: a booking link must point at a page that really books a time.`,
    );
  }

  return problems;
}

/** The variables every "stored and never printed" link rule reads. */
interface NeverPrintedVars {
  record: BusinessRecord;
  pages: RenderedPage[];
  /** The booking URL this build resolved, so a link that points at one of these is refused. */
  bookingUrl?: string;
}

/** One absolute `https` address, or nothing. `http:`, a bare host and a `mailto:` are not. */
function isAbsoluteHttps(value: string): boolean {
  if (/\s/.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && parsed.hostname !== "";
  } catch {
    return false;
  }
}

/**
 * Every form one of these addresses can take on a rendered page: as given, HTML-escaped,
 * without its scheme, and with the `//` a protocol-relative link carries.
 *
 * The **bare host on its own is deliberately left out**, which is where this differs from
 * `websiteUrlProblems`: a reviews address on `www.google.com` and the address block's own
 * Google Maps link share that host, so refusing the host alone would refuse the page's map
 * link the first time a client's reviews address had no path. What is refused is the address
 * as a link takes it — the whole address, with or without its scheme.
 *
 * One consequence, stated because it is a refusal and not a bug: a record whose address has
 * **no path** (`https://www.google.com/`) is a prefix of every link beneath that host, so it
 * refuses any page that links there at all. A reviews address is a business's own page, not a
 * host; a record that gives only the host is refused by name rather than quietly accepted.
 */
function printedFormsOf(value: string): Set<string> {
  const forms = new Set<string>();
  const add = (form: string) => {
    if (form !== "") forms.add(form);
  };
  const parsed = new URL(value);
  const hostPath = `${parsed.host}${parsed.pathname}${parsed.search}`;
  add(value);
  add(esc(value));
  add(hostPath);
  add(esc(hostPath));
  add(`//${hostPath}`);
  return forms;
}

/** Two addresses are the same page: same host, same path, same query, ignoring a trailing slash. */
function sameAddressAs(candidate: string, value: string): boolean {
  const c = candidate.trim();
  if (c === "") return false;
  try {
    const other = new URL(c);
    const mine = new URL(value);
    const path = (u: URL) => {
      const p = u.pathname || "/";
      return p.length > 1 ? p.replace(/\/+$/, "") : p;
    };
    return (
      other.protocol === mine.protocol &&
      other.host.toLowerCase() === mine.host.toLowerCase() &&
      path(other) === path(mine) &&
      other.search === mine.search
    );
  } catch {
    return false;
  }
}

/**
 * The half both new fields share: **no page presents the address, and it is never the booking
 * action.** Read off the rendered pages, because a rule that only holds in the renderer is the
 * bug this catches.
 */
function neverPrintedProblems(opts: {
  /** How the field is named in a refusal: `reviews_url`, `socials[2].url`. */
  field: string;
  value: string;
  /** The noun the sentences use for what the field records. */
  what: string;
  /** Why the value is stored rather than printed — the rule's reason, not a paraphrase. */
  why: string;
  vars: NeverPrintedVars;
}): string[] {
  const problems: string[] = [];
  const forms = printedFormsOf(opts.value);
  for (const page of opts.vars.pages) {
    const hit = [...forms].find((form) => page.html.includes(form));
    if (hit !== undefined) {
      problems.push(
        `${page.file}: prints the record's ${opts.field} (${hit}). ${opts.what} is stored and never printed: it is not a link, a booking action or a contact action on the page — ${opts.why}.`,
      );
    }
  }
  const bookingRaw = typeof opts.vars.record.booking_url === "string" ? opts.vars.record.booking_url : "";
  if (sameAddressAs(bookingRaw, opts.value)) {
    problems.push(
      `the record's booking_url is its ${opts.field} ("${opts.value}"). ${opts.what} does not book a time, so it cannot be the booking action: a booking link must point at a page that really books one.`,
    );
  } else if (sameAddressAs(opts.vars.bookingUrl ?? "", opts.value)) {
    problems.push(
      `this build's booking link points at the record's ${opts.field} ("${opts.value}"). ${opts.what} does not book a time, so it cannot be the booking action: a booking link must point at a page that really books one.`,
    );
  }
  return problems;
}

/**
 * The business's own Google page is recorded and **never printed** (intake question 19,
 * `ops/post-agreement-intake-questionnaire.md`).
 *
 * `reviews_url` exists because that answer had nowhere to live — and it stays a record, not a
 * link. A "reviews" block cannot ship: the build refuses the word, and any rating or review
 * quote in one would be invented. The quiet `See this business on Google` link the plan
 * proposes is a treatment the owner has not ruled on, so nothing on the page may present the
 * address today. Three things are refused here by name:
 *
 *   1. a value that is not **one absolute `https` URL** — a bare host, an `http://` address, a
 *      `mailto:` or a non-string. A blank value is treated as absent: an owner with no Google
 *      page has nothing to record.
 *   2. any page that **presents** it — as a link, a booking action, a contact action or
 *      anywhere else (`neverPrintedProblems`).
 *   3. a record or a build whose **booking link is this address**: a Google page does not book
 *      a time.
 *
 * The host is not policed: which of Google's own addresses a business's page lives at is
 * something we cannot verify, so the rule is about the shape and the page, not the domain.
 */
export function reviewsUrlProblems(vars: NeverPrintedVars): string[] {
  const problems: string[] = [];
  const raw = (vars.record as { reviews_url?: unknown }).reviews_url;
  if (raw === undefined || raw === null) return problems;
  if (typeof raw !== "string") {
    problems.push(
      `the record's reviews_url is not a string (${JSON.stringify(raw)}). It is the business's own Google page as the client gave it: one absolute https address, or nothing at all.`,
    );
    return problems;
  }
  const value = raw.trim();
  if (value === "") return problems;
  if (!isAbsoluteHttps(value)) {
    problems.push(
      `the record's reviews_url ("${value}") is not an absolute https URL. It is stored and never printed, so nothing on a page breaks — but a link we cannot read as one address is a link we could never show, and the questionnaire asks for a link, not a sentence.`,
    );
    return problems;
  }
  problems.push(
    ...neverPrintedProblems({
      field: "reviews_url",
      value,
      what: "The business's own Google page",
      why: "a reviews block with a rating or a quote in it would be invented, so the address is kept for the owner's decision and printed nowhere",
      vars,
    }),
  );
  return problems;
}

/**
 * The accounts the client keeps up to date are recorded and **never printed** (intake question
 * 20, `ops/post-agreement-intake-questionnaire.md`).
 *
 * `socials` exists for the same reason as `reviews_url`: the questionnaire asks the question,
 * and the record had nowhere to put the answer. Printing it needs a social row and a rule about
 * dormant accounts, and neither exists — so the list is stored and three things are refused:
 *
 *   1. anything but **a list of `{ network, url }` entries**: not a list at all, an entry that
 *      is not an object (a bare address is not an account we can name), an entry with no
 *      network name, an entry with no address (a link to nothing), and a `url` that is not one
 *      absolute `https` URL.
 *   2. any page that **presents** one of the addresses (`neverPrintedProblems`).
 *   3. a record or a build whose **booking link is one of them**: a social account does not
 *      book a time.
 */
export function socialsProblems(vars: NeverPrintedVars): string[] {
  const problems: string[] = [];
  const raw = (vars.record as { socials?: unknown }).socials;
  if (raw === undefined || raw === null) return problems;
  if (!Array.isArray(raw)) {
    problems.push(
      `the record's socials is not a list (${JSON.stringify(raw)}). It is the accounts the client keeps up to date as they gave them: a list of entries, each a network and one absolute https address, or nothing at all.`,
    );
    return problems;
  }
  raw.forEach((entry: unknown, i: number) => {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
      problems.push(
        `the record's socials[${i}] is not an entry (${JSON.stringify(entry)}). Each entry carries a network and one absolute https url — a bare address is not an account we can name.`,
      );
      return;
    }
    const network = (entry as { network?: unknown }).network;
    const url = (entry as { url?: unknown }).url;
    if (typeof network !== "string" || network.trim() === "") {
      problems.push(
        `the record's socials[${i}] has no network name (${JSON.stringify(network)}). Each entry says which network the account is on, in the client's own words, e.g. "Facebook" or "Instagram".`,
      );
    }
    if (typeof url !== "string") {
      problems.push(
        `the record's socials[${i}].url is not a string (${JSON.stringify(url)}). Each entry carries one absolute https address.`,
      );
      return;
    }
    const value = url.trim();
    if (value === "") {
      problems.push(
        `the record's socials[${i}].url is blank. An entry with no address is a link to nothing: drop the entry, or record the address the client gave.`,
      );
      return;
    }
    if (!isAbsoluteHttps(value)) {
      problems.push(
        `the record's socials[${i}].url ("${value}") is not an absolute https URL. Social accounts are stored and never printed, so nothing on a page breaks — but an account we cannot read as one address is an account we cannot check, and the questionnaire asks for a link, not a sentence.`,
      );
      return;
    }
    problems.push(
      ...neverPrintedProblems({
        field: `socials[${i}].url`,
        value,
        what: `The account recorded in socials[${i}]`,
        why: "no social row exists on any page, and only the accounts a client keeps up to date would ever be printed",
        vars,
      }),
    );
  });
  return problems;
}

/**
 * The link-preview metadata, on every page: `og:title`, `og:description`, `og:type` and
 * `twitter:card`.
 *
 * A demonstration's link arrives in a prospect's inbox or message thread, so the preview
 * is the first thing they see of it, and without these tags it is a bare address. The two
 * text tags repeat what the page already prints — `og:title` is the page's own `<title>`,
 * `og:description` its `<meta name="description">` — so a preview can never say something
 * the page does not. `og:url` and `og:image` are deliberately absent: a bundle has no
 * canonical absolute address (it is opened from a file, a local server or the published
 * path) and no preview picture is a fact the record carries.
 *
 * Both sides are compared in their escaped form, because that is how `render.ts` writes
 * them into html.
 */
export function previewMetaProblems(pages: RenderedPage[]): string[] {
  const problems: string[] = [];
  for (const page of pages) {
    const on = `on ${page.file}`;
    const pick = (pattern: RegExp): string | null => pattern.exec(page.html)?.[1] ?? null;
    const title = pick(/<title>([\s\S]*?)<\/title>/);
    const description = pick(/<meta name="description" content="([^"]*)">/);
    const ogTitle = pick(/<meta property="og:title" content="([^"]*)">/);
    const ogDescription = pick(/<meta property="og:description" content="([^"]*)">/);
    const ogType = pick(/<meta property="og:type" content="([^"]*)">/);
    const twitterCard = pick(/<meta name="twitter:card" content="([^"]*)">/);

    if (ogTitle === null) {
      problems.push(`${on}: carries no <meta property="og:title">, so a pasted link previews with no title at all`);
    } else if (title !== null && ogTitle !== title) {
      problems.push(`${on}: og:title is "${ogTitle}", not the page's own <title> ("${title}") — the preview repeats the page, it does not make a second claim`);
    }
    if (ogDescription === null) {
      problems.push(`${on}: carries no <meta property="og:description">, so a pasted link previews with no description`);
    } else if (description !== null && ogDescription !== description) {
      problems.push(`${on}: og:description is "${ogDescription}", not the page's own meta description ("${description}") — the preview repeats the page, it does not make a second claim`);
    }
    if (ogType !== "website") {
      problems.push(`${on}: og:type is ${ogType === null ? "missing" : `"${ogType}"`}, not "website"`);
    }
    if (twitterCard !== "summary") {
      problems.push(`${on}: twitter:card is ${twitterCard === null ? "missing" : `"${twitterCard}"`}, not "summary"`);
    }
    if (page.html.includes('property="og:url"')) {
      problems.push(`${on}: carries og:url — a bundle has no canonical absolute address, so it must not claim one`);
    }
    if (page.html.includes('property="og:image"')) {
      problems.push(`${on}: carries og:image — no preview picture is set, and one would be a claim the record does not back`);
    }
  }
  return problems;
}

/**
 * The service select's default, read off the rendered contact pages.
 *
 * A `select` with no `<option … selected>` shows its **first option** as though the visitor
 * had chosen it — on a Family B form that would put a real recorded service in front of
 * someone who has not said what they need. Family A's plain contact page marks "Not sure";
 * Family B's marks "Something else" (`fields.ts`). A per-service contact page marks the
 * service the visitor tapped, which `serviceCardProblems` checks against the card heading.
 *
 * The expected default is stated here from the family, not read back from the field set the
 * page was rendered from, so a field set that stops marking one fails the build by name.
 */
export function serviceSelectDefaultProblems(vars: {
  pages: RenderedPage[];
  family: DemoCopy["conversion"]["family"];
  labels: Pick<DemoCopy["ui"], "optionNotSure" | "optionSomethingElse">;
}): string[] {
  const problems: string[] = [];
  const honest = vars.family === "appointment" ? vars.labels.optionNotSure : vars.labels.optionSomethingElse;
  for (const page of vars.pages) {
    const select = /<select[^>]*\bname="service"[\s\S]*?<\/select>/.exec(page.html)?.[0];
    if (!select) continue;
    const chosen = [...select.matchAll(/<option value="([^"]*)"\s+selected>/g)].map((m) => m[1]!);
    if (chosen.length === 0) {
      problems.push(
        `${page.file}: its service select carries 0 options marked selected. A select with nothing marked selected shows its first option as though the visitor chose it — the plain contact page's honest default for the ${vars.family} family is "${honest}".`,
      );
    } else if (chosen.length > 1) {
      problems.push(
        `${page.file}: its service select carries ${chosen.length} options marked selected, not one — a visitor cannot tell which answer the form would send.`,
      );
    } else if (page.file === "contact.html" && chosen[0] !== esc(honest)) {
      problems.push(
        `${page.file}: its service select has "${chosen[0]}" chosen while the plain contact page's honest default for the ${vars.family} family is "${honest}". A visitor who has not named a job must not find one already chosen for them.`,
      );
    }
  }
  return problems;
}

/**
 * Everything that must be true for a bundle to be publishable at all — one list, one
 * throw — checked **on every page**, because the plan's compliance rules are per page
 * and never inherited. It covers the pages' compliance strings, the contact form, and
 * the privacy notice: an unconfigured endpoint, a recipient that cannot receive mail,
 * a notice that promises delivery to the business while the form routes somewhere else,
 * or a page whose printed details carry no caveat all fail the build here, before any
 * of it can reach a public path.
 *
 * `PAGE_SPECS` says which obligations belong to which page, so the check cannot drift
 * from the template: a page that prints the business's details must carry the caveat
 * exactly twice, a page that carries the form must carry the delivery notice and load
 * `site.js`, and every other page must do neither.
 */
export function complianceChecks(vars: {
  pages: RenderedPage[];
  record: BusinessRecord;
  copy: DemoCopy;
  form: ResolvedForm;
  delivery: FormDelivery;
  /** The images this bundle will contain, as recorded in its manifest. */
  images: ManifestImage[];
  /** The privacy notice this bundle carries, composed for the same phase. */
  privacy: PrivacyNotice;
  /**
   * The declared operator practice (`ops/retention-log.md`). The build reads it once and
   * passes it in; a caller that leaves it out gets the current declaration, so a missing
   * one is still a failure rather than a silently softer notice.
   */
  practice?: RetentionPractice | null;
  /** The stylesheet, so the check can see whether it loads anything externally. */
  css?: string;
  /**
   * Which card shape this bundle renders (`ServiceCardShape`), so the service-card clauses
   * are the ones for the shape actually on the page. Absent means `whole-card` — the shape
   * every published build renders.
   */
  cardShape?: ServiceCardShape;
  /**
   * What this build decided about the **ghost controls** (`ghost-controls.ts`, owner
   * direction 10 Oct 2026). Absent means the treatment is not in force, which is the state
   * of every published build: the clause then refuses a stylesheet that carries it anyway.
   */
  ghostControls?: GhostControlsDecision | null;
  /** The bundle's only script, so the no-tracking sentence can be checked, not asserted. */
  js?: string;
  /**
   * The graphics layer's parts, as `graphics.ts` emits them. Passed only by a test that
   * hands the check a deliberately broken layer; absent means the real layer.
   */
  graphics?: GraphicsPart[];
  /**
   * What this build decided about the **graphics layer's wiring** (`graphics-wiring.ts`,
   * opt-in from `DEMO_GRAPHICS`). Absent means the layer is not in force, which is the state
   * of every published build: the clauses then refuse a page or a stylesheet that carries it
   * anyway.
   */
  graphicsWiring?: GraphicsDecision | null;
  /**
   * The delivered README, when the caller has it. It ships inside the bundle and carries
   * the same phase furniture as the pages, so `phaseFurnitureProblems` checks it too —
   * `build.ts` always passes it. Left optional only so a caller that is checking a page
   * fragment does not have to render a README it is not asking about.
   */
  readme?: string;
  /**
   * The configured demonstration booking page, as the build read it at the boundary. Passed
   * in rather than read here, so this self-check stays a pure function of what it is given
   * and a caller with no demonstration page makes no demonstration-mode claim.
   */
  demoBookingUrl?: string;
  /**
   * What this build decided about the **Northshore theme** (`theme-northshore.ts`, the
   * owner's experimental design pass of 24 Nov 2026). Absent means the theme is not in
   * force, which is the state of every other bundle: the clause then refuses a stylesheet
   * that carries it anyway.
   */
  theme?: NorthshoreThemeDecision | null;
}): string[] {
  const { pages, record, copy, form, delivery, images, privacy } = vars;
  const practice = vars.practice === undefined ? currentRetentionPractice() : vars.practice;
  // The refusals themselves, before anything about this bundle: every named refusal
  // this generator enforces must still be able to fire (refusalCoverageChecks).
  const problems: string[] = refusalCoverageChecks();
  const illustrative = images.filter(isIllustrativeImage);
  const label = illustrationLabel(record.name);
  const caveat = copy.contactCaveat;
  // The phone version this build is in, resolved once in `composeCopy` — so the number
  // the page prints, the label in front of it, the manifest line and the check below all
  // read the same object (`addresses.ts`).
  const phone: ResolvedPhone = copy.phone;

  // The link-preview tags are a page rule like any other: every page of every bundle.
  problems.push(...previewMetaProblems(pages));

  for (const page of pages) {
    const spec = PAGE_SPECS[page.id];
    const html = page.html;
    const on = `on ${page.file}`;

    if (/©\s*<strong>?/.test(html) || html.includes(`© ${record.name}`)) {
      problems.push(`${on}: a copyright line naming the business is present`);
    }

    if (spec.printsDetails) {
      // The demonstration notice sends a visitor to the printed phone number and
      // email address to reach the business, so those details must carry the plan's
      // caveat — twice, once with the details in the page body and once in the
      // footer. (On a delivered site the client has confirmed them, so it is empty.)
      const count = caveat ? html.split(esc(caveat)).length - 1 : 0;
      if (caveat && count !== 2) {
        problems.push(
          `${on}: the business's published contact details are printed with the caveat that belongs with them ${count} time(s), not twice (once beside the details in the page body, once in the footer). ` +
            `Unconfirmed details must never read as the business's own.`,
        );
      }
      if (delivery.mode === "demo" && !html.includes("demonstration site")) {
        problems.push(`${on}: this bundle is in the demonstration phase but the page does not say so in words a visitor would recognise`);
      }
    } else if (delivery.mode === "demo") {
      // On a demonstration page the privacy notice prints none of the business's
      // details: a notice about our own handling is not the place to repeat an
      // unconfirmed phone number or email address.
      //
      // On a client's own site the notice must do the opposite — the account is theirs,
      // so their own contact address is the route a visitor is given (`composePrivacy`,
      // lead ruling in WORKFLOW.md rule 8). That is why this check is demo-only.
      if (caveat && html.includes(esc(caveat))) {
        problems.push(`${on}: carries the published-listings caveat although it prints none of the business's contact details — the caveat belongs only with the details it qualifies`);
      }
      for (const [what, value] of [["phone number", record.phone], ["email address", record.email]] as [string, string | undefined][]) {
        if (value && html.includes(value)) {
          problems.push(`${on}: prints the business's ${what} (${value}). The privacy notice is about our own handling, so it reprints none of the business's details.`);
        }
      }
    }

    if (spec.carriesForm) {
      if (!html.includes("site.js")) {
        problems.push(`${on}: the page carries the form but does not load site.js, so a submission cannot report its outcome`);
      }
      // Compared in its escaped form: that is how render.ts writes text into html.
      if (!html.includes(esc(copy.formNotice))) {
        problems.push(`${on}: the form-delivery notice is not present in the page, next to the form`);
      }
    } else {
      if (html.includes("site.js")) {
        problems.push(`${on}: loads site.js, but this page carries no form. site.js is only for the pages that carry one (${PAGE_SPECS.contact.file} and the per-service contact pages); every other page must work unchanged with JavaScript off, and asks for one file less.`);
      }
      if (html.includes(esc(copy.formNotice))) {
        problems.push(`${on}: quotes the form-delivery notice without carrying the form, which tells a visitor where a message goes on a page that has no message field`);
      }
    }

    // An AI-generated placeholder must be labelled on the page that shows it, in words
    // a visitor reads — the manifest recording it is not enough. The label is built by
    // `illustrationLabel`, so the page and the manifest cannot disagree.
    for (const role of spec.slots) {
      const image = illustrative.find((i) => i.role === role);
      // A card picture carries the short card label (`serviceCardIllustrationLabel`), the hero
      // and the about photograph the full sentence — the same pair `render.ts` writes, so the
      // page and this check cannot disagree about which sentence belongs to which slot.
      const expected = role === "service" ? serviceCardIllustrationLabel() : label;
      if (image && !html.includes(esc(expected))) {
        problems.push(
          `${on}: shows the AI-generated ${role} image (${image.file}) with no label saying so. ` +
            `An AI-generated placeholder must be labelled as an illustration, not left looking like a photograph of ${record.name}; expected the page to contain: "${expected}"`,
        );
      }
    }
    if (spec.slots.length === 0 && html.includes(esc(label))) {
      problems.push(`${on}: carries an AI-illustration label although it shows no image that needs one`);
    }

    const banned = guardCopy(html, record);
    if (banned.length > 0) problems.push(`${on}: copy guard tripped: ${banned.join(", ")}`);
  }

  // The class rule both sentences above belong to: a page may name only the details the
  // record actually carries, read off the finished pages (`copy.ts`). The phone number in
  // "printed with it" has its own owner in `phoneProblems` above, and this clause leaves it
  // there — see the note on `DETAIL_CLAIM_SHAPES`.
  problems.push(...printedDetailClaimProblems({ record, pages }));
  // The demonstration's own voice, against the page it sits on: a fictional record may not
  // send the reader to its invented number or to "the contact details printed with this
  // form", no page may promise a copy is kept "until someone deletes it", a family-B
  // legend may not ask how "they" should reach you, and every notice prints one date
  // (copy.ts, `demoCopyProblems` — the 8 Dec 2026 copy audit's six contradictions).
  problems.push(
    ...demoCopyProblems({
      record,
      fictional: copy.provenance.kind === "fictional",
      family: copy.conversion.family,
      pages,
    }),
  );
  problems.push(...formDeliveryProblems({ record, form, noticeMode: copy.formNoticeDelivery, placeholder: KEY_PLACEHOLDER }));
  // Two rules that were each missing a half. Both are checked here, on the rendered
  // pages — what a visitor can actually read:
  //
  //   - every address the bundle posts to *or prints* must be able to work, through one
  //     shared function, so the form's recipient and the printed "contact us here" line
  //     cannot drift apart (addresses.ts);
  //   - every claim about where the business's details came from is derived from the
  //     record's declared source, and a page carrying a credit the record does not
  //     support fails here (provenance.ts).
  problems.push(...undeliverableAddressProblems({ record, form, pages }));
  // A photograph the client supplied: refused by name on a demonstration, required to name
  // its author, and credited on every page that shows it — and on no page that does not.
  problems.push(...clientPhotoProblems({ pages, record, images, phase: delivery.mode }));
  // Every number a page prints or dials, against the owner's three-version phone model
  // (WORKFLOW.md rule 9): the client's own number, the business's own published number on
  // a demonstration, or a reserved "example" number — and never anything else.
  problems.push(
    ...phoneProblems({
      record,
      phone,
      phase: delivery.mode,
      fictional: copy.provenance.kind === "fictional",
      pages,
      readme: vars.readme,
    }),
  );
  // The README is passed too: the same sourcing sentences are refused on it, because it
  // ships inside the bundle and is the first thing anyone opening the folder reads.
  problems.push(...provenanceProblems({ record, provenance: copy.provenance, pages, deliveryMode: delivery.mode, readme: vars.readme }));
  // The phase furniture: required in the demonstration phase, refused in the business
  // phase, per page and in the README (WORKFLOW.md rule 9).
  problems.push(...phaseFurnitureProblems({ pages, record, copy, delivery, readme: vars.readme }));
  // The README's own page list and its site.js claim, read against the pages this bundle
  // writes (render.ts derives both; this is what refuses a list typed by hand).
  if (vars.readme !== undefined) {
    problems.push(...readmePageListProblems({ pages, readme: vars.readme }));
  }
  // The privacy notice, both halves of it: the phase checks that already existed, plus
  // the owner's rule that every sentence about collection, storage or deletion is backed
  // by a recorded fact — a provider fact from `docs/formspark.md`, or the one declared
  // operator practice in `ops/retention-log.md` (WORKFLOW.md rule 7).
  problems.push(...privacyNoticeProblems({ privacy, record, delivery, form, practice }));
  problems.push(...collectionProblems({ pages, privacy, form, fields: familyFields(record).fields }));
  // Which family this page is for, and whether it keeps that family's promises:
  // an appointment page may request a time and never book one, an inquiry page may pass
  // on a question and never promise a price, a timeline, a visit or a service area
  // (WORKFLOW.md rule 3; template-system.md checklist #17). The label the page prints has
  // to be the label the build resolved, so the manifest's own record is a fact.
  problems.push(...familyProblems({ record, family: copy.conversion.family }));
  problems.push(...familyHonestyProblems({ pages, record, family: copy.conversion.family }));
  problems.push(...fictionalNarrativeProblems(record));
  // The business's current website (intake question 14): stored and never printed, so the
  // value must be one absolute https address and no page may present it as a booking or a
  // contact action.
  problems.push(...websiteUrlProblems({ record, pages, bookingUrl: copy.booking.url }));
  // Two more answers that are records and not links (intake questions 19 and 20): the
  // business's own Google page and the accounts the client keeps up to date. Stored and
  // never printed, so each must be the shape the questionnaire asks for and no page may
  // present one as a link or a booking action.
  problems.push(...reviewsUrlProblems({ record, pages, bookingUrl: copy.booking.url }));
  problems.push(...socialsProblems({ record, pages, bookingUrl: copy.booking.url }));
  problems.push(...contactLabelProblems({ pages, label: copy.contactLabel }));
  problems.push(...submitLabelProblems({ pages, label: copy.contactLabel }));
  // Every service select marks exactly one option selected; on the plain contact page it is
  // the family's honest "not sure / something else" default, never a recorded service.
  problems.push(...serviceSelectDefaultProblems({ pages, family: copy.conversion.family, labels: copy.ui }));
  // The family rendering layer: the fields the form asks for, the days the
  // preferred-days control may offer, the extras card's lines, the three inquiry steps
  // and the order the page's blocks are rendered in — each derived, each checked on the
  // rendered page rather than trusted (WORKFLOW.md rule 6).
  {
    const fields = familyFields(record);
    const extras = extrasLines({ record, profileKey: copy.conversion.category_profile, labels: copy.ui });
    problems.push(
      ...familyRenderingProblems({
        pages,
        record,
        family: copy.conversion.family,
        // The notification title's two outer facts: the key the provider reads it under, and
        // the phase this bundle is in. The title itself is re-derived inside the check from
        // the record's name, the family and this phase, so a wrong derivation in
        // `resolveBuildParts` disagrees with it instead of agreeing with itself.
        subjectField: form.provider.subjectField,
        phase: delivery.mode,
        fields: fields.fields.map((f) => ({ name: f.name, id: f.id })),
        openDays: fields.preferredDays.days,
        steps: copy.steps,
        extras,
        order: SECTION_ORDER[copy.conversion.family] as unknown as Record<string, string[]>,
        pageKeys: { index: "index", services: "services", about: "about", contact: "contact", privacy: "privacy" } satisfies Record<string, PageKey>,
      }),
    );
  }
  // A service card is one link, one action, carrying its own recorded service to a
  // page whose form already has that service chosen (owner revision #4, 6 Oct).
  // The ghost controls: the treatment only when the build opted in, both header surfaces
  // covered, ink on paper and white over the photograph, and the card CTA's own numbers —
  // read off the stylesheet and the pages the bundle ships (owner direction, 10 Oct 2026).
  problems.push(
    ...ghostControlsProblems({
      pages,
      css: vars.css,
      cardShape: vars.cardShape ?? "whole-card",
      decision: vars.ghostControls ?? {
        enabled: false,
        surface: null,
        raw: "",
        unrecognised: null,
        basis: `the caller passed no ${GHOST_CONTROLS_VAR} decision, so this check makes no claim about the treatment.`,
      },
    }),
  );
  problems.push(
    ...serviceCardProblems({
      pages,
      record,
      family: copy.conversion.family,
      pageForService: servicePageFile,
      css: vars.css,
      cardShape: vars.cardShape ?? "whole-card",
    }),
  );
  /* The Northshore theme (the owner's design pass, 24 Nov 2026): present iff it is in force,
     and every colour pair it introduces measured off the stylesheet this build ships. A
     caller that passed no decision makes no claim about the theme — and a stylesheet that
     carries it anyway is still refused, by the slug this check is handed. */
  problems.push(
    ...northshoreThemeProblems({
      slug: record.slug,
      css: vars.css ?? "",
      decision: vars.theme ?? {
        enabled: false,
        slug: record.slug,
        name: null,
        basis: `the caller passed no Northshore theme decision, so this check makes no claim about the design pass.`,
      },
    }),
  );
  problems.push(...privacyLinkProblems(pages));
  problems.push(...headingStackProblems(pages));
  problems.push(...wordmarkLinkProblems(pages));
  // The page contract itself: the five named pages are all built (plus the per-service
  // contact pages and nothing else), each carries exactly one `aria-current="page"` on
  // the nav entry for its own section, and every nav link points at a page the bundle
  // holds (template-system.md checklist #15).
  problems.push(...navProblems(pages));
  // The phone menu: four named links, a named control, and the privacy link phone-hidden
  // (WORKFLOW.md rule 11).
  problems.push(...phoneMenuProblems(pages, vars.css ?? ""));
  // The home header on the hero photograph (owner retouch, 6 Oct): the overlay class on
  // the home page alone, every overlay rule scoped to it, and the wash's contrast over
  // the lightest pixel a photograph can hold — measured, not asserted.
  // The home header on the hero photograph, and — when this build paints them — the
  // ghost controls' own numbers against the wash (owner direction, 10 Oct 2026).
  problems.push(...headerOverlayProblems(pages, vars.css ?? "", vars.ghostControls ?? null));
  // The header's action slot (owner-approved 6 Oct): exactly one page's primary action
  // where it belongs, that label, that destination, a class the stylesheet shows is 44px,
  // and none at all on the privacy notice or the contact section.
  problems.push(
    ...headerActionProblems({
      pages,
      /* The slot's label is **derived**, not the contact label unconditionally: in
         `business` booking mode the slot points at the client's own booking page and says
         so (lead ruling, 8 Oct 2026). In `demo` mode this is `copy.contactLabel.label`
         unchanged, which is the property the owner signed off on 7 Oct. */
      label: primaryActionLabel(record, copy).label,
      href: primaryActionHref(record, copy.booking),
      external: primaryActionLabel(record, copy).external,
      css: vars.css ?? "",
    }),
  );
  // The booking link, if this build has one: https only, on the right pages, saying the
  // derived words, with the demonstration notice beside it and the header slot untouched
  // while the bundle is a proposal (booking.ts, `design/booking-link-spec.md`).
  problems.push(
    ...bookingProblems({
      pages,
      record,
      booking: copy.booking,
      phase: delivery.mode,
      contactLabel: copy.contactLabel.label,
      demoUrl: vars.demoBookingUrl ?? "",
    }),
  );
  // The two controls the 44px audit found short (backlog 273f40d1), read from the
  // stylesheet that ships rather than from the box a browser happens to draw.
  problems.push(...tapTargetProblems(pages, vars.css ?? ""));
  problems.push(...externalReferenceProblems({ pages, css: vars.css ?? "", js: vars.js ?? "" }));
  // The graphics layer's own clauses (`graphics.ts`, S3). They audit the layer's output
  // rather than a single page, so they hold whether or not this build renders an icon:
  // the layer may never reach the network, leave a graphic unmarked, hard-code a colour,
  // outgrow its byte cap or write a rule outside `.gfx-`. A caller that passes its own
  // parts (a test proving a clause can fire) gets those audited; the default is the real
  // layer, so no build path can skip the check by forgetting to ask for it.
  problems.push(...graphicsProblems(vars.graphics));
  // The **wiring's** own clauses (`graphics-wiring.ts`): the switch is one this build reads,
  // the layer is on every page when it is on and on none when it is off, every mark on a page
  // is marked, the schematic map keeps its caption, and no mark sits inside a control whose
  // box the owner has already been shown. The layer's clauses above audit the layer's own
  // output; these audit the pages it was written into.
  problems.push(
    ...graphicsWiringProblems({
      pages,
      css: vars.css,
      decision: vars.graphicsWiring ?? {
        enabled: false,
        scope: null,
        raw: "",
        unrecognised: null,
        basis: `the caller passed no ${GRAPHICS_VAR} decision, so this check makes no claim about the layer's wiring.`,
      },
    }),
  );
  problems.push(...placeholderProblems(pages));
  return problems;
}

/**
 * The bundle loads nothing from anywhere else, and `site.js` is its only script.
 *
 * This is what makes the privacy notice's sentence — "There are no cookies, no analytics
 * and no tracking on this page" — an enforced fact rather than an assurance someone
 * remembers. It is checked on every page and on the stylesheet:
 *
 *   - no inline `<script>`, and no `<script src>` other than the bundle's own `site.js`;
 *   - nothing a page *loads* (script, stylesheet, image, frame, media, `srcset`) comes
 *     from another origin;
 *   - the stylesheet imports and points at no other origin either;
 *   - the script itself touches no cookie, no web storage and no tracking beacon.
 *
 * Two things are deliberately **not** covered, and both are named in the manifest so a
 * reader sees the boundary rather than assuming it:
 *
 *   - an `<a href>` to another site (the OpenStreetMap directions link) is navigation a
 *     visitor chooses, not a resource the page fetches;
 *   - the form's `action` is where a submission is *posted* when the visitor submits —
 *     the one outbound request the page can make, and the reason the notice says "on this
 *     page" rather than "never". With JavaScript off the browser navigates to that
 *     service's own page, whose behaviour is not ours (docs/formspark.md records it).
 */
/**
 * The two ways a stylesheet can pull a file from another origin. Named and at module
 * scope for the coverage meta-check; the refusal itself is `externalReferenceProblems`.
 */



export function externalReferenceProblems(vars: { pages: RenderedPage[]; css: string; js: string }): string[] {
  const { pages, css, js } = vars;
  const problems: string[] = [];
  const external = (value: string) => /^(?:https?:)?\/\//i.test(value.trim());

  for (const page of pages) {
    const on = `on ${page.file}`;

    for (const tag of page.html.matchAll(/<script\b([^>]*)>/gi)) {
      const attrs = tag[1] ?? "";
      const src = /\bsrc="([^"]*)"/i.exec(attrs)?.[1]?.trim() ?? "";
      if (!src) {
        problems.push(
          `${on}: carries an inline <script>. The privacy notice tells a visitor there is no tracking on the page, and nothing about an inline script can be read in the page source a visitor is looking at — keep the bundle's script in site.js.`,
        );
        continue;
      }
      if (external(src)) {
        problems.push(
          `${on}: loads a script from another origin (${src}). The page must load nothing from the network, or the "no cookies, no analytics and no tracking on this page" sentence it prints stops being true.`,
        );
      } else if (src !== "site.js") {
        problems.push(
          `${on}: loads the script "${src}". site.js is the bundle's only script; a second one is a file nobody has read for what it does.`,
        );
      }
    }

    // An inline event handler is behaviour with no file behind it. The bundle's only
    // script is site.js, and every page works unchanged with JavaScript off — but the
    // script-tag loop above cannot see `onclick=`, because that is an attribute on an
    // element rather than a `<script>` element. So the tags themselves are read, and an
    // attribute that runs code is refused wherever it sits.
    const handlers = [
      ...new Set(
        [...page.html.matchAll(/<[a-z][^>]*>/gi)].flatMap((tag) =>
          [...tag[0]!.matchAll(/\son([a-z]+)\s*=/gi)].map((m) => `on${m[1]!.toLowerCase()}`),
        ),
      ),
    ];
    if (handlers.length > 0) {
      problems.push(
        `${on}: carries an inline event handler (${handlers.join(", ")}). The bundle's only script is site.js and the page must work unchanged with JavaScript off — an attribute that runs code is behaviour no visitor can read in the page source, and nothing this bundle ships.`,
      );
    }
    for (const tag of page.html.matchAll(/<(?:link|img|iframe|source|embed|object|video|audio)\b[^>]*>/gi)) {
      const element = tag[0]!;
      for (const attr of ["href", "src", "data", "poster"]) {
        const value = new RegExp(`\\b${attr}="([^"]*)"`, "i").exec(element)?.[1]?.trim() ?? "";
        if (value && external(value)) {
          problems.push(
            `${on}: loads ${value} from another origin, so the page's "no tracking on this page" sentence is not something we can check. Every file a page needs must sit in its own folder.`,
          );
        }
      }
      for (const set of element.matchAll(/srcset="([^"]*)"/gi)) {
        for (const candidate of (set[1] ?? "").split(",")) {
          const value = candidate.trim().split(/\s+/)[0] ?? "";
          if (value && external(value)) {
            problems.push(`${on}: its srcset asks another origin for ${value}, which the page cannot be loading.`);
          }
        }
      }
    }
  }

  for (const [what, pattern] of EXTERNAL_STYLESHEET_PATTERNS) {
    if (pattern.test(css)) {
      problems.push(
        `the stylesheet pulls a file from another origin (${what}), so a page using it is not the self-contained file the privacy notice describes. Fonts and images are bundled for exactly this reason.`,
      );
    }
  }

  for (const [what, pattern] of FORBIDDEN_SCRIPT_PATTERNS) {
    if (pattern.test(js)) {
      problems.push(
        `site.js uses ${what}, which the privacy notice's "no cookies, no analytics and no tracking on this page" sentence says it does not. Either the script changes or the sentence does.`,
      );
    }
  }

  return problems;
}

/**
 * Every relative file the HTML/CSS/JS refers to must exist inside the bundle.
 *
 * `srcset` is read as well as `src`: a hero whose `src` exists but whose `srcset`
 * points at variants that were never copied in would 404 on a phone while looking
 * perfectly fine on the machine that built it.
 */
async function referencedFilesExist(dir: string, html: string, css: string): Promise<string[]> {
  const missing: string[] = [];
  const refs = new Set<string>();
  for (const m of html.matchAll(/(?:src|href)="([^"#][^"]*)"/g)) refs.add(m[1]!);
  for (const m of html.matchAll(/srcset="([^"]*)"/g)) {
    for (const candidate of m[1]!.split(",")) {
      const path = candidate.trim().split(/\s+/)[0];
      if (path) refs.add(path);
    }
  }
  for (const m of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) refs.add(m[1]!);
  for (const ref of refs) {
    if (/^(https?:|mailto:|tel:|data:)/.test(ref)) continue;
    if (ref.startsWith("#")) continue;
    try {
      // A fragment or a query string is not part of the file name a link points at:
      // `contact-hot-shave.html#form` is the file `contact-hot-shave.html`. Splitting on
      // both keeps a link with a fragment from being read as a missing file.
      await stat(join(dir, ref.split(/[?#]/)[0]!));
    } catch {
      missing.push(ref);
    }
  }
  return missing;
}

/**
 * A bundle contains what the build put in it and nothing else — files **and** directories.
 *
 * The file half is not new: without it a file from an earlier run survives in the folder,
 * which is how a re-encoded hero could leave its 2.6 MB predecessor sitting in the
 * published demo path, reachable at a guessable URL, long after the page stopped referring
 * to it. The directory half came out of the 6 Oct gate audit: `buildBundle` used to `mkdir`
 * `img/` before it wrote anything, so every fixture bundle shipped an **empty `img/`**; that
 * `mkdir` is gone, and the directory half now only removes a folder an earlier run left empty.
 *
 * A directory is only removed when it is empty after the file prune — so a folder holding
 * anything the bundle ships is untouched, and the bundle root is never a candidate.
 * Removed paths are returned rather than logged, so the caller decides how loud to be.
 */
export async function pruneLeftovers(dir: string, keep: Set<string>): Promise<{ files: string[]; dirs: string[] }> {
  const files: string[] = [];
  const dirs: string[] = [];
  const present = await readdir(dir, { recursive: true, withFileTypes: true });
  for (const entry of present) {
    if (!entry.isFile()) continue;
    const rel = entry.parentPath ? relative(dir, join(entry.parentPath, entry.name)) : entry.name;
    if (keep.has(rel)) continue;
    await rm(join(dir, rel), { force: true });
    files.push(rel);
  }
  // Deepest first, so `img/generated/` can empty before `img/` is tested. `rmdir` (not a
  // recursive removal) is deliberate: it refuses to take anything with it.
  const subdirs = present
    .filter((entry) => entry.isDirectory())
    .map((entry) => (entry.parentPath ? relative(dir, join(entry.parentPath, entry.name)) : entry.name))
    .sort((a, b) => b.split("/").length - a.split("/").length);
  for (const rel of subdirs) {
    try {
      if ((await readdir(join(dir, rel))).length > 0) continue;
      await rmdir(join(dir, rel));
      dirs.push(rel);
    } catch {
      // Already gone, or not empty despite the reading above: either way there is nothing
      // here to report and nothing to remove.
    }
  }
  return { files, dirs };
}

/**
 * Every text file of a bundle folder, read back from disk — the artifact a client receives,
 * not the list of paths a build meant to write.
 *
 * Binary files (the JPEGs, the two WOFF2 fonts) are skipped by extension: the refusals this
 * feeds are prose patterns, and decoding a photograph as UTF-8 to run a regex over it would
 * be both meaningless and slow.
 */
const BUNDLE_TEXT_FILE = /\.(?:html|css|js|svg|txt|json|xml|md|webmanifest)$/i;

export async function readBundleTexts(dir: string): Promise<{ file: string; contents: string }[]> {
  const out: { file: string; contents: string }[] = [];
  const present = await readdir(dir, { recursive: true, withFileTypes: true });
  for (const entry of present) {
    if (!entry.isFile()) continue;
    const rel = entry.parentPath ? relative(dir, join(entry.parentPath, entry.name)) : entry.name;
    if (!BUNDLE_TEXT_FILE.test(rel)) continue;
    out.push({ file: rel, contents: await Bun.file(join(dir, rel)).text() });
  }
  return out.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
}

/**
 * Where **our own record of a delivered build** lives: `<slug>.build-record.json` in the
 * output root, a sibling of the bundle folder and never a file inside it.
 *
 * The rule it answers to is the plan's — "A client's folder carries the site and the client's
 * own README, nothing of ours" — so a delivered folder ships no `manifest.json`
 * (`internalRecordProblems`). That leaves the delivered phase with no audit trail at all: the
 * CLI's `--summary` names the slug, the folder, the file list, the bytes and the warnings, and
 * none of the bases that decided what the pages say. `docs/handover-pack.md` §5.1 asks for the
 * record beside the bundle; this is that path.
 */
export const BUILD_RECORD_SUFFIX = ".build-record.json";

export function buildRecordPath(outRoot: string, slug: string): string {
  return join(outRoot, `${slug}${BUILD_RECORD_SUFFIX}`);
}

/**
 * The record itself, shaped from the manifest the build has just composed.
 *
 * Every base is **copied from that manifest** rather than re-derived here, so the record and
 * the build cannot disagree about the family, the booking mode, the phone version, the
 * provenance line or the retention practice — and a later audit reads the same object a
 * reviewer of the demonstration would have read. The demonstration-only treatments
 * (the ghost controls, the header overlay, the proposal furniture) are deliberately **not**
 * carried: they are what a delivered site refuses, and the `bases.phase` entry records that
 * refusal by name.
 */
export function deliveredBuildRecord(vars: { manifest: DemoManifest; dir: string; bytes: number }): DeliveredBuildRecord {
  const m = vars.manifest;
  return {
    generator: m.generator,
    generated_at: m.generated_at,
    slug: m.slug,
    phase: "business",
    dir: vars.dir,
    files: [...m.files],
    bytes: vars.bytes,
    warnings: [...m.warnings],
    bases: {
      phase: m.compliance.phase,
      delivery: m.form.delivery,
      conversion: {
        family: m.conversion.family,
        source: m.conversion.source,
        basis: m.conversion.basis,
        category_profile: m.conversion.category_profile,
        matched_category_word: m.conversion.matched_category_word,
        contact_label: m.conversion.contact_label,
        contact_label_source: m.conversion.contact_label_source,
        contact_label_basis: m.conversion.contact_label_basis,
        form: m.conversion.form,
        narrative: m.conversion.narrative,
        section_order: m.conversion.section_order,
      },
      booking: m.booking,
      phone: m.phone,
      provenance: m.business,
      privacy: m.privacy,
      form: {
        provider: m.form.provider,
        fields: m.form.fields,
        submit_label: m.form.submit_label,
        stores_submissions: m.form.stores_submissions,
        free_tier: m.form.free_tier,
        if_it_lapses: m.form.if_it_lapses,
        fallback_shown: m.form.fallback_shown,
      },
      compliance: {
        robots_meta: m.compliance.robots_meta,
        contact_details_caveat: m.compliance.contact_details_caveat,
        external_requests_on_load: m.compliance.external_requests_on_load,
        per_page: m.compliance.per_page,
      },
      images: m.images.map((image) => ({
        role: image.role,
        file: image.file,
        source: image.source,
        source_url: image.source_url,
        license: image.license,
        author: image.author,
        retrieved_at: image.retrieved_at,
      })),
      handoff: m.handoff,
    },
  };
}

/**
 * The build's own ordering, in one place: **resolve the form → derive the delivery from the
 * record and that form → compose the copy → write the notification title against the
 * provider's own subject key.**
 *
 * The title is the one value on the page that no single step above can produce: it needs the
 * family (which the copy resolves) *and* the phase (which the delivery resolves), while
 * `resolveForm` runs before either is known and takes no phase at all. So it is written here,
 * onto the same `form` object the pages are later rendered from.
 *
 * It exists as one function because a harness that re-derives those parts by hand stops at
 * `resolveForm` and renders a form the build never produces — a form with **no notification
 * title**. The rendering harnesses did exactly that, which is why the check on the title
 * (`family-render.ts`, clause 8) could not be added until they went through here: a check run
 * against pages that never carried the value either fails every harness or proves nothing.
 * Every renderer-model in this repo calls this; nothing renders a page from a bare
 * `resolveForm`.
 */
export function resolveBuildParts(
  record: BusinessRecord,
  slug: string,
  /** The configured demonstration booking page, read once at the boundary. */
  demoBookingUrl = "",
): { form: ResolvedForm; delivery: FormDelivery; copy: DemoCopy } {
  const form = resolveForm(record);
  const delivery = resolveDelivery(record, form);
  const copy = composeCopy(record, slug, form, delivery, demoBookingUrl);
  // The provider's own key, never a literal here: Formspark reads
  // `_email.template.title`, FormSubmit `_subject` (forms.ts `subjectField`).
  form.hiddenFields[form.provider.subjectField] = notificationSubject(record.name, copy.conversion.family, delivery.mode);
  return { form, delivery, copy };
}

export async function buildBundle(record: BusinessRecord, opts: BuildOptions): Promise<BundleResult> {
  const slug = (record.slug ?? "").trim() || slugify(record.name);
  const dir = join(opts.outRoot, slug);
  // Our own record of this build lives **beside** the folder, never inside it: a client's
  // folder is the site and the client's own README, nothing of ours (`internalRecordProblems`),
  // and a demonstration's record is `manifest.json` inside its own folder. One path per slug,
  // so the record beside a folder always describes the last build of that folder.
  const recordPath = buildRecordPath(opts.outRoot, slug);
  // Tracked so a failed build can leave no half-written bundle behind: a folder
  // that existed before this run (a previous, valid bundle) is left alone, but
  // one this run created is removed rather than left looking publishable.
  const existedBefore = await stat(dir).then(() => true).catch(() => false);
  // The bundle root only: `img/` is created by `write` when an image actually lands in
  // it, so a build that writes none (every build whose pictures sit under `images/`)
  // leaves no empty folder behind for the prune to remove and warn about.
  await mkdir(dir, { recursive: true });
  const fail = async (message: string): Promise<never> => {
    if (!existedBefore) {
      await rm(dir, { recursive: true, force: true });
      // …and no record dangles beside a folder that is not there: the record describes a
      // bundle on disk, so a build that leaves no folder leaves no record either.
      await rm(recordPath, { force: true });
    }
    throw new Error(message);
  };

  const profile = profileFor(record);
  // The demonstration booking page, read **once, here at the boundary**: the renderer never
  // reads the environment, and a record names the variable (`env:DEMO_BOOKING_URL`) rather
  // than carrying a URL, so no per-client booking address is ever committed. Unset — which
  // is the state of this repository until the owner creates the page — every record
  // resolves to booking mode `none` and the pages are the approved ones, byte for byte.
  const demoBookingUrl = (process.env[DEMO_BOOKING_URL_VAR] ?? "").trim();
  // The form, the delivery and the copy — and, with them, the notification title the form
  // carries. One call, so the build and every harness that models it cannot drift
  // (`resolveBuildParts`).
  const { form, delivery, copy } = resolveBuildParts(record, slug, demoBookingUrl);
  // The operator practice the privacy notice is allowed to print, read once from the
  // team file that declares it (`ops/retention-log.md`). A missing or unreadable
  // declaration is a build failure, not a softer sentence: the notice's retention half
  // may only state what a recorded fact supports.
  // The form this build renders: the family's own field set, minus everything the
  // record cannot support (`fields.ts`). Derived once here and carried into the
  // manifest, the self-check and the page — the same object, so the page, the notice
  // and the manifest cannot disagree about what is asked for.
  const fields = familyFields(record);
  const extras = extrasLines({ record, profileKey: copy.conversion.category_profile, labels: copy.ui });
  const practiceRead = readRetentionPractice();
  const practice = practiceRead.practice;
  // The privacy notice is composed for the same phase as the form notice, from the
  // same derivation — never a flag someone set. Anything the owner has not supplied
  // (today: our legal name and mailing address) is recorded as an open item rather
  // than printed as a placeholder.
  const privacy = composePrivacy(record, form, delivery, practice, copy.booking);
  const warnings: string[] = [];
  if (form.warning) warnings.push(form.warning);
  if (!record.phone) warnings.push("record has no phone number — the header call button and the contact fallback are weaker without one.");
  if (!record.email) warnings.push("record has no email address — the form fallback line has no address to print.");
  if (normaliseServices(record).length === 0) warnings.push("record lists no services — the services section says so plainly rather than inventing any, and the form asks for no service.");
  for (const item of fields.omitted) {
    warnings.push(`the form does not ask "${item.field}": ${item.why}`);
  }
  warnings.push(`preferred days: ${fields.preferredDays.basis}`);
  if (delivery.mode === "demo") {
    warnings.push(`demonstration phase: ${delivery.basis} — so the page carries the demonstration notice and no message reaches ${record.name}.`);
  }
  if (copy.booking.mode !== "none") {
    warnings.push(`booking mode ${copy.booking.mode}: ${copy.booking.basis}. The link and its notice sit above the form on the contact pages; the header slot is unchanged on a demonstration.`);
  }
  warnings.push(`provenance: ${copy.provenance.basis}.`);
  if (delivery.mode === "business" && copy.provenance.kind === "public-listings") {
    warnings.push(
      `unconfirmed details: this delivered site's details were read from public listings (source_kind "public-listings") and have not been confirmed by the client — a delivered site carries no printed-details caveat, so the hand-over read-back is mandatory: read every printed detail back to the client and correct the record before hand-over.`,
    );
  }
  warnings.push(
    practice
      ? `retention practice: "${practice.cadence}" — ${practice.routine} (${practice.declaration}, read from ${practice.source}). The privacy notice's retention sentence is composed from this and nothing else.`
      : `retention practice: none declared — the privacy notice's retention section carries only the provider's facts, and the build fails until ${PRACTICE_FILE} declares a cadence.`,
  );
  if (copy.provenance.kind === "fictional") {
    warnings.push(
      `this record is a fictional example business, so the page says so instead of crediting a real source — it must not be published as anyone's site, and its printed details are examples.`,
    );
  }
  for (const item of privacy.openItems) {
    warnings.push(`privacy notice incomplete: ${item}. The page states nothing it cannot support, but this must be filled before a real prospect sees a page.`);
  }

  const sourced = await sourceImages(record, {
    cacheDir: opts.cacheDir,
    noImages: opts.noImages,
    refresh: opts.refresh,
    onNote: opts.onNote,
  });

  // Everything that goes into the bundle, in memory, before anything is written:
  // the bytes we downloaded, and the supplied files we read and measured. A supplied
  // file is measured exactly like a fetched one — that check is how a 2.7 MB hero
  // shipped, because it only ever ran on files we had fetched ourselves.
  // Reasons to refuse the bundle that are known before a single file is written.
  // Merged with the page's compliance self-check below, and thrown as one list.
  const problemsBeforeWrite: string[] = [];
  const suppliedFiles: { path: string; bytes: Uint8Array }[] = [];
  const images: ManifestImage[] = [];
  for (const image of sourced.images) {
    const downloaded = sourced.files.find((f) => f.path === image.file);
    if (downloaded) {
      images.push(image);
      continue;
    }
    const inspected = await inspectSuppliedImage(image, opts.recordDir);
    problemsBeforeWrite.push(...inspected.problems);
    if (inspected.variants.length === 0) {
      // Missing where it was expected to be: the page falls back to its CSS treatment,
      // in the same words it always has.
      warnings.push(
        `image ${inspected.missing.join(", ") || image.file} could not be read (${inspected.missing.length > 0 ? "not found" : "unreadable"}) — the page falls back to its CSS treatment.`,
      );
      images.push({ ...image, file: null, source: "css-gradient-fallback", notes: "Supplied file was not found." });
      continue;
    }
    const measured = manifestForSupplied(image, inspected.variants);
    images.push(measured);
    suppliedFiles.push(...filesForSupplied(inspected.variants));
    opts.onNote(
      `images: ${image.role} ← ${measured.file} (${inspected.variants.length} size${inspected.variants.length === 1 ? "" : "s"}: ${inspected.variants
        .map((v) => `${v.width}px ${kb(v.bytes.byteLength)}`)
        .join(", ")})`,
    );
  }
  const bytesByPath = new Map<string, Uint8Array>();
  for (const file of [...sourced.files, ...suppliedFiles]) bytesByPath.set(file.path, file.bytes);

  /**
   * The **action-bar service card** (Treatment 1, owner direction 9 Oct 2026). Like the
   * review-only comparison page it is opt-in from the environment and scoped to one page of
   * one demonstration, so with `DEMO_SERVICE_CARD_ACTION_BAR` unset (the repository's state)
   * both bundles are the pages signed off on 7 Oct 2026, byte for byte.
   */
  const cardAction: ServiceCardActionDecision = serviceCardActionDecision({ slug, phase: delivery.mode });
  /**
   * The shape this build really renders. The decision holds both the opt-in and the shape,
   * but a build that did not opt in renders the published whole-card shape whatever spelling
   * the variable carried, so the checks and the manifest read this one value rather than
   * re-deriving it in four places.
   */
  const cardShape: ServiceCardShape = cardAction.enabled ? cardAction.shape : "whole-card";
  /**
   * The **ghost controls** (owner direction, 10 Oct 2026) — the second button treatment
   * tried on this one review copy. It is a stylesheet treatment: the decision changes what
   * `renderCss` writes and nothing else, so no page of any bundle moves whether it is on or
   * off (docs/ghost-controls.md carries the before/after table).
   */
  const ghost: GhostControlsDecision = ghostControlsDecision({ slug, phase: delivery.mode });
  /**
   * The **graphics layer** (`graphics.ts`, S3), wired on the two demonstrations the owner is
   * reviewing — Maple Avenue and Northshore Garden Works, widened on 24 Nov 2026 — the plan's own
   * next step after the button work. Unlike the ghost controls it
   * is not a stylesheet treatment: it writes marks into the pages as well, so a build without
   * the opt-in writes the pages and the stylesheet master builds, byte for byte.
   */
  const graphics: GraphicsDecision = graphicsDecision({ slug, phase: delivery.mode });
  /**
   * The **Northshore theme** — the owner's experimental design pass on one demonstration
   * (24 Nov 2026). Like the ghost controls it is a stylesheet treatment: the decision changes
   * what `renderCss` writes and nothing else, so no page of any bundle moves. Unlike them it
   * has no switch: it is keyed to the record and to the demonstration phase, because the
   * owner asked for this demo to *be* the design pass. It is refused by name on every other
   * record and in the delivered phase (`northshoreThemeProblems`).
   */
  const theme: NorthshoreThemeDecision = northshoreThemeDecision({ slug, phase: delivery.mode });
  const ctx: RenderContext = {
    record,
    copy,
    profile,
    form,
    delivery,
    privacy,
    images,
    slug,
    generatedAt: new Date().toISOString(),
    ...(cardAction.enabled ? { serviceCardAction: cardAction } : {}),
    ...(graphics.enabled ? { graphics: true } : {}),
    ...(theme.enabled ? { fieldGuide: true } : {}),
  };

  const pages = renderPages(ctx);
  // The **review-only comparison page** (owner's request of 8 Oct 2026, scoped to this one
  // demonstration). It is rendered **outside** `renderPages`, deliberately: it is not one of
  // the nine, so it is not in the nav, not in the page contract, and every check that walks
  // `pages` — self-containment, the booking scoping rules, the phase furniture rules —
  // still refuses a remote `script`, `iframe` or `embed` on any other page of the bundle.
  // The action-bar card variant is the second opt-in of the same kind, and reads its switch
  // in the same place (`service-card-action.ts`). `DEMO_SERVICE_CARD_ACTION_BAR` unset means
  // no page of any bundle changes.
  // With `DEMO_BOOKING_COMPARISON_URL` unset (the repository's state, and the requirement:
  // `DEMO_BOOKING_URL` stays unset so the derived booking mode stays `none`) no page is
  // written at all and the bundle is byte-identical to a build from master.
  const comparisonUrl = (process.env[BOOKING_COMPARISON_VAR] ?? "").trim();
  // The switch, and the address, are two different things: an address left in a local env
  // file is not an instruction to publish a page that loads a third party (25 Nov 2026).
  const comparisonSwitch = (process.env[BOOKING_COMPARISON_SWITCH] ?? "").trim() === "1";
  const comparison: ComparisonDecision = comparisonDecision({
    record,
    slug,
    url: comparisonUrl,
    phase: delivery.mode,
    switchOn: comparisonSwitch,
  });
  const comparisonPage = comparison.enabled
    ? {
        file: BOOKING_COMPARISON_FILE,
        html: renderBookingComparison(ctx, comparisonUrl),
        url: comparisonUrl,
        basis: comparison.basis,
      }
    : null;
  if (comparisonPage) {
    warnings.push(
      `comparison page: ${comparisonPage.file} is in this bundle — ${comparison.basis} It is not one of the nine pages and it is not part of the proposal's design.`,
    );
  }
  /**
   * Whether this bundle carries a picture on a service card. The stylesheet's card-picture
   * rules are written only when it does — a bundle ships the rules it uses, so Maple Avenue
   * and every client build keep the stylesheet they had, byte for byte.
   */
  const hasServiceCardImages = images.some((image) => image.role === "service" && image.file);
  const css = renderCss(profile, slug, {
    /* The stylesheet's opening line names the phase this bundle is in: a client opens their
       own styles.css and reads the site they own, never the word "demo". A demonstration
       keeps the line it has always had, byte for byte. */
    phase: delivery.mode,
    ...(cardAction.enabled ? { serviceCardAction: cardAction.shape } : {}),
    ...(ghost.enabled ? { ghostControls: true } : {}),
    ...(graphics.enabled ? { graphics: true } : {}),
    ...(hasServiceCardImages ? { serviceCardImages: true } : {}),
    ...(theme.enabled ? { theme: true } : {}),
  });
  const js = renderJs(delivery.mode);
  const favicon = renderFavicon(record, profile);
  const readme = renderEditingReadme(ctx, pages);

  if (ghost.enabled) {
    warnings.push(
      `ghost controls: the stylesheet carries the outlined header action and the outlined card CTA (owner direction 10 Oct 2026) — a review treatment, not part of the design signed off on 7 Oct. No page of this bundle changes; styles.css is the only file it touches. ${ghost.basis}`,
    );
  }
  /* A value this switch cannot read is no longer warned about here. It is refused as a
     problem by `ghostControlsProblems` clause 0a, so the build fails and the refusal is what
     the run prints — and a warning pushed above `fail()` is never printed by anything, which
     would leave two accounts of one event with only one of them ever reaching a reader. */
  if (graphics.enabled) {
    warnings.push(
      `graphics layer: the pages of ${slug} carry the layer's marks and styles.css carries its rules — a proposal, not part of the design signed off on 7 Oct. Every mark is inline SVG beside a label it belongs to: no file is added to the bundle and no request is added to a page. ${graphics.basis}`,
    );
  }
  if (theme.enabled) {
    warnings.push(
      `theme: ${slug} carries the Northshore theme — the owner's experimental design pass of 24 Nov 2026 (bone paper, evergreen ink, squared corners, ruled lists, dark title bands). It is written in styles.css alone: not one page of this bundle changes, and every other record keeps the shared design. ${theme.basis}`,
    );
  }
  if (cardAction.enabled) {
    warnings.push(
      cardAction.shape === "nested-cta"
        ? `service cards: every page of ${slug} that renders the cards carries the nested-CTA shape (each card its own button at the card's foot, owner direction 10 Oct 2026) — a review variant, not part of the design signed off on 7 Oct. ${cardAction.basis} It is this one demonstration: every other bundle, and both published bundles, are unchanged.`
        : `service cards: ${cardAction.page} of ${slug} carries Treatment 1 (the action bar at the card's foot) — a review variant the owner asked to see, not part of the design signed off on 7 Oct. ${cardAction.basis} It is one page of this bundle: every other page, and both published bundles, are unchanged.`,
    );
  }

  const problems = [
    ...problemsBeforeWrite,
    ...practiceRead.problems,
    ...complianceChecks({ pages, record, copy, form, delivery, images, privacy, practice, css, js, readme, demoBookingUrl, cardShape, ghostControls: ghost, graphicsWiring: graphics, theme }),
    // The comparison page's own checks, including the carve-out that keeps the exception to
    // one file: a remote script, frame or embed on any OTHER page is refused here by name,
    // and the page is refused outright in the delivered phase and on any other record.
    ...bookingComparisonProblems({
      pages,
      record,
      slug,
      phase: delivery.mode,
      html: comparisonPage?.html ?? "",
      url: comparisonUrl,
    }),
    // **A demo page loads nothing from another origin.** The bundle's pages, its stylesheet,
    // and the one external address a page may name — the form endpoint this build derived
    // from the record. The review-only comparison page is passed in `allow` only when this
    // build opted into it, so a build that did not ask for it refuses even that page.
    ...externalOriginProblems({
      pages: comparisonPage ? [...pages, { file: comparisonPage.file, html: comparisonPage.html }] : pages,
      css,
      formEndpoint: form.endpoint,
      allow: comparisonPage ? [comparisonPage.file] : [],
    }),
    // The action-bar card's own clauses: the variant on the page it names and nowhere else,
    // only when a build opts in, one bar card per recorded service, the derived label and the
    // text glyph, the measured 44px bar and the card's own ring — and nothing that costs a
    // request. It reads the same stylesheet the bundle ships.
    ...serviceCardActionProblems({
      pages,
      record,
      family: copy.conversion.family,
      css,
      decision: cardAction,
      slug,
    }),
  ];
  if (problems.length > 0) await fail(`compliance self-check failed for ${slug}:\n  - ${problems.join("\n  - ")}`);

  const files: string[] = [];
  const write = async (relPath: string, contents: string | Uint8Array) => {
    const abs = join(dir, relPath);
    await mkdir(dirname(abs), { recursive: true });
    await Bun.write(abs, contents);
    files.push(relPath);
  };

  for (const page of pages) await write(page.file, page.html);
  // The comparison page, when this build has one: the only file in the bundle that is not
  // one of the nine, and the only one that may load Google's code or a Google frame.
  if (comparisonPage) await write(comparisonPage.file, comparisonPage.html);
  await write("styles.css", css);
  await write("site.js", js);
  await write("favicon.svg", favicon);
  await write("README.txt", readme);

  // The page's fonts, and the licence that must travel with them. A missing asset is a
  // build failure, not a warning: the stylesheet would be pointing at nothing. The Northshore
  // theme brings its own display face and its own licence, and the face it replaces is not
  // copied: a bundle ships the fonts its stylesheet asks for, and no others.
  const fontAssets: readonly string[] = theme.enabled
    ? [
        ...FONT_ASSETS.filter((name) => !(NORTHSHORE_THEME_REPLACED_FONT_FILES as readonly string[]).includes(name)),
        ...NORTHSHORE_THEME_FONT_FILES,
      ]
    : FONT_ASSETS;
  const fontBinaries = fontAssets.filter((name) => FONT_FILE.test(name));
  for (const name of fontBinaries) {
    try {
      await mkdir(join(dir, "fonts"), { recursive: true });
      await copyFile(join(FONT_SOURCE_DIR, name), join(dir, "fonts", name));
      files.push(`fonts/${name}`);
    } catch (err) {
      await fail(`bundle ${slug} cannot include its font assets — ${name}: ${(err as Error).message}`);
    }
  }
  /* The licence text is **written from the fonts this bundle ships**, not copied from a fixed
     asset: until 25 Nov 2026 `fonts/OFL.txt` was a file that named Fraunces in every bundle,
     including the Northshore one, which ships Source Serif 4 instead and carries its own
     licence. A licence file that names a face the folder does not hold is a claim the bundle
     does not support. `licenceText` composes the list from `fontBinaries` and `FONT_LICENCE_FILES`;
     `licenceTextProblems` reads the written files back and holds them to the folder. */
  const licenceFiles = [...new Set([SHARED_LICENCE_FILE, ...fontAssets.filter((name) => FONT_LICENCE_FILE.test(name))])].sort();
  for (const licence of licenceFiles) {
    await mkdir(join(dir, "fonts"), { recursive: true });
    await Bun.write(join(dir, "fonts", licence), licenceText(licence, fontBinaries, FONT_LICENCE_FILES));
    files.push(`fonts/${licence}`);
  }

  // What the folder now holds, against what the stylesheet asks for: a bundle ships exactly
  // the fonts its stylesheet declares, and every one of them travels with its licence. Read back
  // from the written folder rather than from the list above, so a copy that landed under another
  // name — or a theme that left the face it replaced behind — is a failure and not a note.
  const fontsInBundle = await readdir(join(dir, "fonts")).catch(() => [] as string[]);
  const fontProblems = fontAssetProblems({ css, fontsInBundle });
  if (fontProblems.length > 0) await fail(`bundle ${slug}'s fonts do not match its stylesheet:\n  - ${fontProblems.join("\n  - ")}`);

  // And the licence text, read back from the files this build has just written: a licence
  // that names a font the folder does not hold (Fraunces in the Northshore bundle, before
  // 25 Nov 2026), a shipped font no licence names, and a licence with no font behind it, are
  // each a failure rather than a note.
  const licenceTexts: Record<string, string> = {};
  for (const name of fontsInBundle.filter((n) => FONT_LICENCE_FILE.test(n))) {
    licenceTexts[name] = await readFile(join(dir, "fonts", name), "utf8").catch(() => "");
  }
  const licenceProblems = licenceTextProblems({ fontsInBundle, licenceTexts, licences: FONT_LICENCE_FILES });
  if (licenceProblems.length > 0) await fail(`bundle ${slug}'s font licence does not match its fonts:\n  - ${licenceProblems.join("\n  - ")}`);

  // Images: either the bytes we downloaded, or a supplied file in the record — both
  // are in `bytesByPath` by now, already measured, so the page and the manifest
  // describe the same picture with the same real dimensions. A variant set is written
  // in full: that is the point of it — the phone downloads one file, the folder holds
  // the set.
  for (const image of images) {
    const paths = (image.variants?.length ?? 0) > 0 ? image.variants!.map((v) => v.file) : image.file ? [image.file] : [];
    for (const path of paths) {
      const bytes = bytesByPath.get(path);
      if (!bytes) {
        warnings.push(`image ${path} has no bytes to write — the page would refer to a file it does not contain.`);
        continue;
      }
      await write(path, bytes);
    }
  }

  // The service card pictures, checked against the folder this build has just written:
  // which card each one belongs to, that its licence is a labelled AI illustration, that
  // every variant of it is here, and that the card showing it prints the label. Read from
  // the written file list rather than from the record, so a variant that failed to land is
  // a failure and not a note.
  const cardImageProblems = serviceCardImageProblems({ record, images, pages, bundleFiles: files });
  if (cardImageProblems.length > 0) await fail(`service card images for ${slug}:\n  - ${cardImageProblems.join("\n  - ")}`);

  // A bundle contains what this build put in it and nothing else. Without this, a
  // file from an earlier build survives in the folder — which is how a re-encoded hero
  // could leave its 2.6 MB predecessor sitting in the published demo path, still
  // reachable at a guessable URL, long after the page stopped referring to it. Directories
  // go the same way when they end up empty: a folder an earlier run left behind (the gate
  // audit of 6 Oct found an empty `img/` on every fixture bundle) is removed rather than
  // shipped, while a directory this build never creates is never reported.
  // The record is a phase item, like the proposal banner: a demonstration ships one and a
  // delivered site must not (`internalRecordProblems`), so the prune keeps `manifest.json`
  // only while this build is allowed to write it. A folder about to be handed to a client
  // therefore loses a record an earlier demonstration run left in it, instead of carrying
  // our own account of the build into the client's files.
  const shipsRecord = delivery.mode === "demo";
  const keep = new Set<string>(shipsRecord ? [...files, "manifest.json"] : files);
  const pruned = await pruneLeftovers(dir, keep);
  for (const rel of pruned.files) {
    warnings.push(
      rel === "manifest.json" && !shipsRecord
        ? `removed manifest.json, the build's own record, left in this folder by an earlier run: a delivered bundle ships the site and the client's README and no record of ours, because the record is written for us and describes the demonstration phase.`
        : `removed ${rel}, a file inside this bundle that this build did not write (a leftover from an earlier run).`,
    );
  }
  for (const rel of pruned.dirs) {
    warnings.push(`removed ${rel}, an empty directory inside this bundle — it holds no file the bundle ships, and an empty folder in a published path is a path a visitor can still land on.`);
  }

  // The record beside the folder answers to the same rule the folder does. A demonstration's
  // record is `manifest.json` **inside** the bundle, so a record of an earlier delivered build
  // left beside this slug describes a folder that is no longer a client's site: it goes, and the
  // removal is named, because a file this build did not write is never silently discarded.
  if (shipsRecord && (await stat(recordPath).then(() => true).catch(() => false))) {
    await rm(recordPath, { force: true });
    warnings.push(
      `removed ${slug}${BUILD_RECORD_SUFFIX}, our record of an earlier delivered build beside this folder: this build is a demonstration, and a demonstration's record is manifest.json inside the bundle.`,
    );
  }

  // Every page, not just the home page: a nav link to a file that was never written,
  // or a font a second page refers to, is a 404 on the published host — which serves
  // flat files and has no directory-index resolution, so `/demo/<slug>/` does not work
  // and only real paths do.
  const missing: string[] = [];
  for (const page of pages) {
    for (const ref of await referencedFilesExist(dir, page.html, css)) {
      missing.push(`${page.file} → ${ref}`);
    }
  }
  if (missing.length > 0) await fail(`bundle ${slug} refers to files it does not contain: ${missing.join(", ")}`);

  // What each page actually weighs, measured from the files on disk rather than
  // estimated from the record: the page itself, its stylesheet, its script if it has
  // one, its two fonts, and one file per image slot it shows — the hero variant a
  // 360px phone asks for, at DPR 1 and at DPR 2. The DPR 2 figure is the phone case (a
  // 360 CSS px phone has 720 device pixels across, so it downloads the 900w file, not the
  // 600w one) and it is the one the ceiling is judged against; both are printed, labelled,
  // so a figure can never be read as the other. Over the ceiling the bundle does not ship;
  // over the target it still does, and the manifest carries the per-page number so a
  // heavy-but-honest page is visible, not hidden.
  const sizes = new Map<string, number>();
  for (const f of files) sizes.set(f, (await stat(join(dir, f))).size);
  const weight: string[] = [];
  const pageBytes: { file: string; atDpr1: number; atDpr2: number }[] = [];
  for (const page of pages) {
    const loadout = { page: page.file, html: page.html, css, sizes, images };
    weight.push(...weightProblems(loadout));
    const cases = pageWeights(loadout);
    const atDpr1 = cases.find((c) => c.dpr === 1)?.bytes ?? 0;
    const atDpr2 = cases.find((c) => c.dpr === PHONE_DPR)?.bytes ?? 0;
    pageBytes.push({ file: page.file, atDpr1, atDpr2 });
  }
  const imageBudgets = imageBudgetProblems({ images, sizes });
  if (weight.length > 0 || imageBudgets.length > 0) {
    await fail(`bundle ${slug} breaks the weight budget in docs/design-system.md §8:\n  - ${[...weight, ...imageBudgets].join("\n  - ")}`);
  }
  const heaviest = [...pageBytes].sort((a, b) => b.atDpr2 - a.atDpr2)[0]!;
  opts.onNote(
    `weight: heaviest page is ${heaviest.file} at ${kb(heaviest.atDpr2)} cold at 360px DPR 2 (the phone case) and ${kb(heaviest.atDpr1)} at DPR 1 (target ${kb(BUDGET.pageTarget)}, ceiling ${kb(BUDGET.pageCeiling)}, judged against the DPR 2 figure)`,
  );
  for (const page of pageBytes) {
    if (page.atDpr2 > BUDGET.pageTarget) {
      warnings.push(
        `${page.file} weighs ${kb(page.atDpr2)} cold at 360px DPR 2 (the phone case; ${kb(page.atDpr1)} at DPR 1), over the ${kb(BUDGET.pageTarget)} target in docs/design-system.md §8 (the ${kb(BUDGET.pageCeiling)} ceiling is what fails a build).`,
      );
    }
  }

  const narrativeCount = narrativeParagraphs(record).length;
  const firstService = normaliseServices(record)[0]?.name;

  /* The ghost treatment's own numbers, read off the stylesheet this bundle ships rather
     than restated from the module that wrote it: the outline the resting rule declares, the
     doubled outline a state draws with an inset ring, and the height the action's own class
     is held to. Off, they are the numbers of a treatment that is not in the file. */
  const ghostResting = overlayStyleRules(css).find(
    (rule) => rule.selector.includes(".site-header") && rule.selector.includes(".call-button") && !/:/.test(rule.selector),
  );
  const ghostBorder = ghostResting ? (overlayDeclarations(ghostResting.body).get("border") ?? "") : "";
  const ghostOutlinePx = Number(/border[^;]*?([\d.]+)px/.exec(`${ghostBorder}; ${ghostResting ? overlayDeclarations(ghostResting.body).get("border-width") ?? "" : ""}`)?.[1] ?? NaN);
  const ghostStateRing = overlayStyleRules(css).some(
    (rule) => /:hover|:active/.test(rule.selector) && /box-shadow\s*:\s*inset\s+0\s+0\s+0\s+1px/.test(rule.body),
  );
  /* The outline one state renders, read off the last rule carrying that state's own selector:
     the resting outline plus the inset ring the state draws (a box-shadow, so the box itself
     never moves). 0 when the rule or its ring is missing — the same "not in the file" answer
     the resting number gives. */
  const ghostStateOutline = (state: "hover" | "active"): number => {
    const rules = overlayStyleRules(css).filter(
      (rule) => rule.selector.includes(".site-header") && rule.selector.includes(".call-button") && rule.selector.includes(`:${state}`),
    );
    const last = rules[rules.length - 1];
    if (!last) return 0;
    const ring = /inset\s+0\s+0\s+0\s+([\d.]+)px/.exec(overlayDeclarations(last.body).get("box-shadow") ?? "")?.[1];
    const base = Number.isFinite(ghostOutlinePx) ? ghostOutlinePx : 0;
    return base + (ring === undefined ? 0 : Number(ring));
  };
  const manifest: DemoManifest = {
    generator: GENERATOR,
    generated_at: ctx.generatedAt,
    slug,
    business: {
      name: record.name,
      category: record.category,
      city: record.address?.city ?? "",
      phone_printed: Boolean(copy.phone.number),
      email_printed: Boolean(record.email),
      source: record.source ?? "test fixture (fictional business)",
      /* The declared source, and the exact lines derived from it — so a reviewer (or a
         later audit) can see what the page claimed about its own provenance and why. */
      source_kind: copy.provenance.kind,
      provenance_line: copy.provenance.attribution,
      provenance_basis: copy.provenance.basis,
    },
    files: (shipsRecord ? [...files, "manifest.json"] : [...files]).sort(),
    images,
    /* The home header on the hero photograph (owner retouch, 6 Oct): the cell the header
       and the body share, the wash, its lightest alpha and the contrast white reaches on
       it — read from the stylesheet the bundle ships, so a reviewer reads the numbers
       rather than inferring them. */
    header: headerOverlayMeasure(css),
    /* The ghost controls (owner direction, 10 Oct 2026): the treatment the stylesheet
       carries, the two surfaces it is drawn on, the marker it declares and — the point of
       the row — the fact that no page moved for it. Everything here is false in every
       published build. */
    ghost_controls: {
      enabled: ghost.enabled,
      treatment: ghost.enabled ? ghost.surface : null,
      scope: ghost.enabled
        ? "the header's action on every page that carries one — white over the home page's photograph, ink on the paper-surfaced headers — and the nested service-card CTA, which is the same treatment in the card's own block"
        : null,
      basis: ghost.basis,
      marker: GHOST_CONTROLS_MARKER,
      selectors: { photo_header: GHOST_HOME_ACTION_SELECTOR, paper_header: GHOST_HEADER_ACTION_SELECTOR },
      surfaces: {
        photo_header: "white words and a white outline, transparent fill, over the home header's scrim (measured 5.9:1 for both against the lightest pixel a photograph can hold)",
        paper_header: "--ink words and an --ink outline on --paper (16.9:1 for both), transparent fill",
        card_cta: "--ink words and an --ink outline on the card's own --paper surface (16.9:1 for both) — the nested-CTA shape, which rides DEMO_SERVICE_CARD_ACTION_BAR",
      },
      numbers: {
        outline_px: Number.isFinite(ghostOutlinePx) ? ghostOutlinePx : 0,
        state_outline_px: ghostStateRing ? ghostStateOutline("hover") : 0,
        state_outline_px_active: ghostStateRing ? ghostStateOutline("active") : 0,
        state_cue:
          "On the photograph the states' cue is the control's own outline, not the fill: the scrim already paints that band at rgb(22, 17, 14), so an ink veil moves the surface by only a couple of RGB there and no alpha can change that (an opaque ink fill moves it by (-12, -5, 0)). The states therefore deepen the veil AND thicken the outline (the numbers above) with a white halo around the box, which is what a visitor sees on the darkened band. Each state rule declares its own color, so the words stay the surface's own colour: white on the photograph (measured 12.4:1 over the lightest pixel a photograph can hold in hover, 17.0:1 in active), ink on paper. Measured deltas for both halves are in design/ghost-controls-measurements.md.",
        min_height_px: declaredHeightPx(css, "call-button") ?? 0,
      },
      pages_changed: [],
      note: "The treatment is written in styles.css alone: with the opt-in set, not one page of this bundle changes, which is why `pages_changed` is empty by design and not by omission. The wash-side numbers for the home page's ghost are in `header.surface`, and the two refused resolutions of the contrast problem (a white ghost everywhere at 1.00:1, and dark inner-page headers) are named in docs/ghost-controls.md.",
    },
    /* The Northshore theme — the owner's experimental design pass of 24 Nov 2026. Written
       only when the theme is in force, so every other manifest is the one master writes. */
    ...(theme.enabled
      ? {
          theme: {
            enabled: true as const,
            treatment: NORTHSHORE_THEME_NAME,
            marker: NORTHSHORE_THEME_MARKER,
            basis: theme.basis,
            scope: "styles.css alone — the palette, the type scale, the squared shape tokens, the ruled lists, the dark title band on every inner page and the dark band for the inquiry steps",
            pages_changed: [] as string[],
            note: "The design pass is written in the stylesheet: not one page of this bundle changes, which is why `pages_changed` is empty by design and not by omission. Every colour pair it introduces is measured at build time against the floor it needs (PAIRS in src/demo/theme-northshore.ts).",
          },
        }
      : {}),
    /* The graphics layer (S3), as wired. Written **only when the layer is on**: with the
       switch off the manifest of every fixture is the manifest master writes, apart from
       the two timestamps — which is what makes the byte-identity claim a diff rather than
       a promise. */
    ...(graphics.enabled
      ? {
      graphics_layer: {
        enabled: true,
        treatment: graphics.scope,
        basis: graphics.basis,
        marker: GRAPHICS_MARKER,
        version_marker: css.includes(GRAPHICS_MARKER),
        switched_off_leaves: `${GRAPHICS_VAR} unset writes every page and stylesheet of this bundle exactly as master builds it; the four fixtures are compared with diff -r on a build with the switch off (docs/graphics-wiring.md)`,
        marks: [
              "the page's own mark in each inner page's eyebrow (Services, About, Contact, Privacy) — no arc divider under the band (removed on the owner's word, 24 Nov 2026)",
              "the services mark beside each recorded service name, inside the name block both card shapes share",
              "the hours mark on the Opening hours heading and the pin on the location heading",
              "the email and phone marks beside the printed details in the contact block",
              "the privacy mark beside the footer's notice link and beside the form's",
              "the message mark on the CTA band's heading",
              "the arrow-right after the home page's More about link",
              "the schematic map with its visible caption in the contact page's location column",
              "the no-photograph ground on the hero of a record that carries no picture",
        ],
        mark_sites: {
          page_head: "pageHead — PAGE_MARKS[id] in the eyebrow, no divider under the band",
          service_card: "servicesBlock — icon('services') inside the heading both shapes share",
          hours_and_location: "hoursAddressSection — icon('hours'), icon('pin'), and the map on the contact page",
          printed_details: "fallbackBlock — icon('email'), icon('phone')",
          footer_and_form: "footerBlock and contactFormSection — icon('privacy')",
          cta_band: "contactCtaSection — icon('message')",
          about_link: "aboutSection — icon('arrow-right') after More about {name}",
          hero: "heroSection — ground('no-photo') when the record carries no hero photograph",
          booking: "bookingBlock — icon('appointment') beside the demonstration link, never inside it",
        },
        not_wired: [
          "the wordmark: it belongs in the header, and wordmarkLinkProblems requires the header's link to carry the business's name as plain text and nothing else — replacing it is a change to a page signed off on 7 Oct",
          "any mark inside a control: the measured button boxes (108x44, 270x44, 488x44) are the numbers the owner has been shown",
          "a ground behind a control or behind body text: the CTA band's and the cards' surfaces carry the outlined buttons' measured contrast",
        ],
        requests_added: 0,
        files_added: 0,
        note: "Zero files and zero requests is not a promise: every mark is inline SVG and every rule is CSS, which the layer's own byte report carries as assets 0 / requests 0 (graphicsByteReport), and the per-page cold weights on and off are measured in docs/graphics-wiring.md.",

        },
        }
      : {}),
    /* The header's action slot and the touch controls beside it: what the action says,
       where it points and why, which pages omit it, and how big every thumb target is. */
    header_action: headerActionMeasure({
      pages,
      label: primaryActionLabel(record, copy).label,
      href: primaryActionHref(record, copy.booking),
      css,
      bookingMode: copy.booking.mode,
    }),
    /* The booking link: which of the three modes this build is in and why, where the link
       points, the words it carries, and which pages carry it — recorded so a reviewer reads
       the result rather than inferring it from the absence of a button (WORKFLOW.md rule 6). */
    booking: {
      mode: copy.booking.mode,
      basis: copy.booking.basis,
      url: copy.booking.href || null,
      configured_demo_url: demoBookingUrl || null,
      label: copy.booking.label || null,
      notice: copy.booking.notice || null,
      target: copy.booking.external ? "_blank" : null,
      rel: copy.booking.external ? "noopener noreferrer" : null,
      placement: copy.booking.mode === "none"
        ? null
        : "in the page body, directly above <form class=\"contact-form\">, with the demonstration notice immediately below it as .form-note small print at the form's 34rem measure — not a second .notice box, because the delivery notice above the form is the page's single boxed compliance notice (lead correction C2)",
      /* Body anchors only: the pages that carry one directly above the form. On a delivered
         bundle the pages that carry no body anchor are not empty-handed — the header's
         action points at the same booking page there, which `header` below records. */
      carries: pages.filter((page) => bookingBelongs(page.file, PAGE_SPECS.contact.file)).filter((page) => copy.booking.external).map((page) => page.file),
      omitted: pages.filter((page) => !bookingBelongs(page.file, PAGE_SPECS.contact.file)).map((page) => ({
        file: page.file,
        why:
          page.id === "privacy"
            ? "a privacy notice prints none of the business's details and offers no booking"
            : copy.booking.mode === "business"
              ? `carries no booking anchor in the page body: the body anchor sits only on the contact pages, directly above the form. This page carries the header action instead, pointing at the same destination (${copy.booking.href}) — see header`
              : "the header slot stays the contact action on a demonstration, and the notice that keeps a demonstration link honest has to be readable before the tap — so no other page carries an anchor",
      })),
      privacy_sentence: copy.booking.privacy || null,
      /* Where the header's action points, what it says and how it opens — the slot a
         delivered bundle's index, services and about pages use to reach the client's
         booking page. On a demonstration the slot is the contact action, unchanged. */
      header:
        copy.booking.mode === "business"
          ? {
              slot: "the page's primary action: the client's own booking page, on every page except the privacy notice and the contact section",
              label: primaryActionLabel(record, copy).label,
              href: primaryActionHref(record, copy.booking),
              carries: pages.filter((page) => headerActionBelongs(page.id)).map((page) => page.file),
              target: "_blank",
              rel: "noopener noreferrer",
            }
          : {
              slot: "unchanged while booking mode is demo",
              label: copy.contactLabel.label,
              href: PAGE_SPECS.contact.file,
            },
      basis_note:
        "A booking link is a plain anchor that leaves the site: https only, target=\"_blank\" with rel=\"noopener noreferrer\", no iframe, embed, script or stylesheet rule, and the arrow is a text glyph. bookingProblems refuses a business's booking page in the demonstration phase, our demonstration page in a delivered site, anything but https, a link on a page that should not carry it, a label that is not the derived one, a demonstration notice that is missing, doubled, moved away from the link or naming another business, a changed header slot while the bundle is a proposal, and any iframe/embed/object. The control's class must also be one the 44px audit measures (bookingAnchorSizeProblems): the first draft's button--ghost was neither measured nor visible on paper.",
    },
    /* The review-only comparison page: whether this bundle has one, why, and where the
       exception to the booking rule comes from. Absent entirely when no page was written,
       which is what keeps the manifest of an unconfigured build byte-identical. */
    ...(comparisonPage
      ? {
          booking_comparison: {
            file: comparisonPage.file,
            url: comparisonPage.url,
            basis: comparisonPage.basis,
            scope: `this one page, in this one bundle (${slug}), and nowhere else`,
            basis_note:
              "The plan's booking rule is a plain anchor — \"never an embed, script or iframe\" — and template-system.md \u00a72.5 forbids a booking iframe outright. Options 2 and 3 on this page break that rule because the owner asked for them in writing on 8 Oct 2026, for this demonstration only, to judge the live flow. The exception is held to one file: the page is rendered outside renderPages and so in not one of the nine, every check that walks the nine still refuses a remote script/iframe/embed on another page, this page is refused outright in the delivered phase, and DEMO_BOOKING_URL stays unset so no approved page changes. No sign-off is implied by this page.",
            measured: "see /home/team/shared/design/booking-comparison-notes-2026-10-08.md",
          },
        }
      : {}),
    /* Which family the page converts for, the rule that decided it, and the primary
       contact label with its own basis — derived in family.ts, recorded here so a
       reviewer reads the result and the reason together. */
    conversion: {
      family: copy.conversion.family,
      source: copy.conversion.source,
      basis: copy.conversion.basis,
      category_profile: copy.conversion.category_profile,
      matched_category_word: copy.conversion.matched_category_word,
      contact_label: copy.contactLabel.label,
      contact_label_source: copy.contactLabel.source,
      contact_label_basis: copy.contactLabel.basis,
      /* What the family rendering layer actually put on the pages: the fields the form
         asks for (and the ones this record could not support, with the reason), the
         labels it rendered, the under-button note, the days the hours rows state as
         open, the section order, Family B's three steps, the extras lines and the
         service-card action. A reviewer reads the result and the reason together. */
      form: {
        submit_label: copy.contactLabel.submit,
        note_under_button: copy.formNote,
        legends: fields.groups.map((group) => group.legend),
        fields: fields.fields.map((field) => field.manifest),
        omitted: fields.omitted.map((item) => ({ field: item.field, why: item.why })),
        preferred_days: { days: fields.preferredDays.days, basis: fields.preferredDays.basis },
      },
      section_order: Object.fromEntries(
        PAGE_IDS.map((id) => [PAGE_SPECS[id].file, SECTION_ORDER[copy.conversion.family][id] as string[]]),
      ),
      steps: copy.steps,
      extras: extras.map((line) => ({ label: line.label, value: line.value, source: line.source, field: line.field })),
      /* A service card is one link to that service's own contact page (owner revision
         #4, 6 Oct) — not a query string a script reads. The mechanism, its default and
         every page it produces are recorded here, so a reviewer reads what a tap does
         rather than inferring it. */
      service_action: {
        label: SERVICE_ACTION_LABELS[copy.conversion.family],
        label_slot: SERVICE_NAME_SLOT,
        label_basis:
          `the label is the family's own template with the recorded service's name in it (\`family.ts\` ` +
          `SERVICE_ACTION_LABELS), so a card reads e.g. "${firstService ? serviceActionLabel(copy.conversion.family, firstService) : "(no recorded service)"}" — ` +
          `never a generic "Request this", which would leave the action line and the heading free to disagree.`,
        /**
         * **Shape-aware** (owner direction, 10 Oct 2026): this sentence is the build's own
         * account of what its cards are, and a whole-card sentence on a nested-CTA page
         * would be a false statement a reviewer could check and find wrong. The two shapes
         * are mutually exclusive — neither page carries the other's markup, and the check
         * refuses it.
         */
        mechanism:
          cardShape === "nested-cta"
            ? "each card is a CONTAINER, not a link (owner direction, 10 Oct 2026: \"each " +
              "service card gets its own CTA button nested at the bottom of the card, " +
              "rather than the whole card being the tap target\"): the card carries the " +
              "surface, the heading and the note as inert text, and the card's single " +
              "control is an <a> at its foot, styled as the site's own primary button " +
              "carrying the family's composed label. It points at the page built for that " +
              "recorded service (contact-<service-slug>.html#form), whose own service " +
              "select carries that service's option with `selected` in the HTML — so the " +
              "choice is there with JavaScript off, on a static host that ignores query " +
              "strings. No script and no query string takes part, and no <button> is used: " +
              "a button cannot navigate with JavaScript off, and a control inside an <a> " +
              "would be invalid HTML."
            : "each card IS one link (owner text, 6 Oct 2026: \"Make each entire service card " +
              "one accessible keyboard/touch-safe interactive target, with no nested " +
              "interactive elements\"): the <a> carries the card's surface, the heading, the " +
              "note and the action line, which is text — the words the rejected nested button " +
              "used to carry — never a control of its own. It points at the page built for " +
              "that recorded service (contact-<service-slug>.html#form), whose own service " +
              "select carries that service's option with `selected` in the HTML — so the " +
              "choice is there with JavaScript off, on a static host that ignores query " +
              "strings. No script and no query string takes part, and no <button> is used: a " +
              "button cannot navigate with JavaScript off.",
        nested_interactive:
          cardShape === "nested-cta"
            ? "refused, in this shape: serviceCardProblems requires each card to carry exactly ONE " +
              "control — the CTA anchor at the card's foot — and rejects a second <a>, any <button>, " +
              "<input>, <select>, <textarea>, <details>, <summary>, <iframe>, <object> or <embed> on " +
              "the card, a heading or a note inside the anchor (the card is not a link in this shape, " +
              "and a control inside an <a> is invalid HTML), a card that is its own button with no " +
              "body, the CTA anywhere but the card's foot, a label the family did not compose, a " +
              "destination that is not that service's own contact page, an inline on* handler anywhere " +
              "in the card, and anything that costs a request. The 6 Oct whole-card clause (one link " +
              "covering the card, nothing nested inside it) is the other shape; this build does not " +
              "render it."
            : "refused: serviceCardProblems rejects a second link on the card, any <a>, <button>, <input>, " +
              "<select>, <textarea>, <details>, <summary>, <iframe>, <object> or <embed> inside the card's own " +
              "link, and any tabindex inside it — one target, one tab stop per card. It also rejects content left " +
              "beside the link (a heading or a note outside it is a dead zone on a card a thumb is meant to hit " +
              "anywhere) and an inline on* handler anywhere in the card.",
        target: serviceCardMeasure(
          css,
          classListOf(
            /<ul class="services">[\s\S]*?<a\b([^>]*)>/.exec(pages.find((page) => page.file === "services.html")?.html ?? "")?.[1] ?? "",
          ),
        ),
        default_option: fields.fields.find((f) => f.name === "service")?.preselected ?? null,
        pages: normaliseServices(record).map((service) => ({ service: service.name, file: servicePageFile(service.name) })),
        /**
         * The **card variant** this build renders, read by a reviewer rather than inferred
         * from the page: `shape` names it (`whole-card` — Treatment 1, the action bar at the
         * card's foot, owner direction 9 Oct 2026; or `nested-cta` — each card its own CTA
         * button, owner direction 10 Oct 2026), `pages` lists every page that carries it,
         * and the numbers beside it come from the two classes that shape makes its target.
         * Off in every published build: `enabled: false` and `shape: null` mean the cards
         * above are the whole story and no variant class is on any page.
         */
        card_variant: {
          enabled: cardAction.enabled,
          shape: cardAction.enabled ? cardAction.shape : null,
          scope: cardAction.enabled ? (cardAction.shape === "nested-cta" ? "every page of this bundle that renders a service card" : cardAction.page) : null,
          basis: cardAction.basis,
          classes: {
            card: cardShape === "nested-cta" ? SERVICE_CARD_ACTION_NESTED_CARD_CLASS : SERVICE_CARD_ACTION_CARD_CLASS,
            body: SERVICE_CARD_ACTION_BODY_CLASS,
            /** The control this shape makes the card's action: the bar's element, or the CTA anchor. */
            control: cardShape === "nested-cta" ? SERVICE_CARD_ACTION_CTA_CLASS : SERVICE_CARD_ACTION_BAR_CLASS,
            ...(cardShape === "nested-cta" ? {} : { chevron: SERVICE_CARD_ACTION_CHEVRON_CLASS, chevron_glyph: SERVICE_CARD_ACTION_GLYPH }),
          },
          /** The numbers the check reads, off the class the control wears — 44px floor, 2px ring. */
          control_measure: serviceCardMeasure(css, [cardShape === "nested-cta" ? SERVICE_CARD_ACTION_CTA_CLASS : SERVICE_CARD_ACTION_BAR_CLASS]),
          pages: cardAction.enabled
            ? pages.filter((page) => page.html.includes(cardShape === "nested-cta" ? SERVICE_CARD_ACTION_NESTED_CARD_CLASS : SERVICE_CARD_ACTION_CARD_CLASS)).map((page) => page.file)
            : [],
          cards: cardAction.enabled
            ? (pages.reduce((total, page) => total + (page.html.match(new RegExp(cardShape === "nested-cta" ? SERVICE_CARD_ACTION_NESTED_CARD_CLASS : SERVICE_CARD_ACTION_CARD_CLASS, "g"))?.length ?? 0), 0))
            : 0,
        },
      },
      narrative: {
        paragraphs: narrativeCount,
        excerpt_paragraphs: copy.aboutExcerptLength,
        field: "about_paragraphs",
        basis:
          narrativeCount > 0
            ? `the record carries ${narrativeCount} paragraph${narrativeCount === 1 ? "" : "s"} in \`about_paragraphs\`, printed verbatim; the home page shows the first one as an excerpt`
            : "the record carries no `about_paragraphs`, so the About section is the identity line, the services sentence and the provenance line",
      },
    },
    /**
     * Which of the owner's three phone versions this bundle is in, the number it prints and
     * the label in front of it — beside `conversion` and `delivery`, because it is derived
     * from the same two things (the phase and the record) and a reviewer should read the
     * decision next to the others (WORKFLOW.md rule 9).
     */
    phone: {
      mode: copy.phone.mode,
      number: copy.phone.number || null,
      label: copy.phone.label,
      basis: copy.phone.basis,
    },
    compliance: {
      /**
       * What the pages tell search engines, derived from the phase (WORKFLOW.md rule 9):
       * `noindex, nofollow` while this is an unsolicited proposal on our own domain, and
       * nothing at all once it is a client's own site — hiding a client from search
       * results is not ours to ask for. `phase` below records which one this build is.
       */
      robots_meta: delivery.mode === "demo" ? "noindex, nofollow" : "",
      banner_text: copy.banner,
      footer_disclaimer: copy.footerDisclaimer,
      /**
       * The proposal furniture, and the two directions the gate checks it in: every line
       * the demonstration phase requires on every page, and every line the business phase
       * refuses. Recorded so a reviewer reads which phase this bundle is in and what that
       * decided, instead of inferring it from the absence of a sentence.
       */
      phase: {
        mode: delivery.mode,
        basis: delivery.basis,
        required: delivery.mode === "demo" ? MANIFEST_PHASE_REQUIRED : [],
        refused: delivery.mode === "demo" ? [] : MANIFEST_PHASE_REFUSED,
      },
      banner_above_the_fold: true,
      business_own_assets_used: false,
      /* Printed with the phone number and email address; null on a delivered site. */
      contact_details_caveat: copy.contactCaveat || null,
      external_requests_on_load: [],
      external_requests_note:
        "The page loads nothing from the network: styles, script, favicon and images are files in this folder. The only outbound request the site can make is the contact-form POST, which happens when a visitor submits the form.",
      per_page: pages.map((page) => ({
        file: page.file,
        banner_above_the_fold: true,
        prints_business_details: PAGE_SPECS[page.id].printsDetails,
        caveat_instances: copy.contactCaveat ? page.html.split(esc(copy.contactCaveat)).length - 1 : 0,
        loads_site_js: page.html.includes("site.js"),
        illustration_labels: PAGE_SPECS[page.id].slots
          .flatMap((role) => images.filter((i) => i.role === role && isIllustrativeImage(i)))
          .map((i) => (i.role === "service" ? serviceCardIllustrationLabel() : illustrationLabel(record.name))),
      })),
    },
    privacy: {
      file: PAGE_SPECS.privacy.file,
      mode: privacy.mode,
      contact_email: privacy.contactEmail,
      last_updated: privacy.lastUpdated,
      open_items: privacy.openItems,
      // What the retention section was composed from: the one declared operator
      // practice, and the provider's own facts as printed. A reviewer can see the basis
      // without reconstructing it from the page.
      retention: {
        declared_cadence: privacy.retention.cadence,
        window_printed: privacy.retention.window || null,
        practice_sentence: privacy.retention.practiceSentence || null,
        provider_facts: privacy.retention.providerFacts,
        source: privacy.retention.source,
      },
      /* The field list the notice's collection sentence is composed from — the same
         list the form itself is rendered from (fields.ts). */
      collection_fields: fields.fields.map((f) => f.manifest),
    },
    form: {
      provider: form.provider.label,
      endpoint: form.endpoint,
      recipient: form.recipient,
      // How the phase was decided, recorded so nobody has to remember it: the
      // comparison, its outcome, and the exact notice the page carries.
      delivery: {
        mode: delivery.mode,
        party: delivery.party,
        basis: delivery.basis,
        recipient: delivery.recipient,
        business_published_address: delivery.business_address || null,
        claimed_by_record: delivery.claimed_by_record,
        notice: copy.formNotice,
        success_message: copy.formSuccess,
      },
      needs_account: form.provider.needs_account,
      who_owns_the_account: form.provider.who_owns_the_account({ phase: delivery.mode }),
      stores_submissions: form.provider.stores_submissions,
      free_tier: form.provider.free_tier,
      if_it_lapses: form.provider.if_it_lapses,
      fields: fields.fields.map((f) => f.manifest),
      submit_label: copy.contactLabel.submit,
      fallback_shown:
        delivery.mode === "business"
          ? `The form sits next to ${record.email ? `the business's email address (${record.email})` : "no recorded email address"} and phone number, so an enquiry still reaches the business if the relay is ever down.`
          : `The form sits next to the business's published email address ${record.email ? `(${record.email}) ` : ""}and phone number, so a visitor who wants the business itself rather than this demonstration can reach it directly.`,
    },
    handoff: {
      external_dependencies: [
        {
          name: form.provider.label,
          purpose:
            delivery.mode === "business"
              ? "delivers contact-form submissions to the business's own inbox"
              : `carries contact-form submissions to ${delivery.party} while this site is a demonstration — the business named on the page is not a recipient`,
          owner: form.provider.who_owns_the_account({ phase: delivery.mode }),
          cost: form.provider.free_tier,
          url: form.provider.url || "(the endpoint configured in this record)",
        },
        {
          name: "domain registrar",
          purpose: "the address the site is published at",
          owner: "the client, as registrant from day one (Site Sourced only as technical contact)",
          cost: "the client's annual domain renewal — the single recurring item",
          url: "",
        },
        {
          name: "static hosting",
          purpose: "serves this folder",
          owner: "the client",
          cost: "free tiers exist; no server runtime, database or build step is required to keep this page up",
          url: "",
        },
      ],
      recurring_costs: [
        "annual domain renewal (the client's, set to auto-renew)",
        "everything else in this bundle is static files with no runtime cost",
      ],
      day_one_ownership: [
        "the domain registration (client is registrant)",
        "the hosting account",
        "the contact-form account and access key",
        "these files, unencumbered",
      ],
    },
    warnings,
  };

  // …and the record itself is written only while the bundle is a demonstration.
  if (shipsRecord) await write("manifest.json", JSON.stringify(manifest, null, 2) + "\n");

  // The record's own rule, judged on the folder as it now stands rather than on the
  // intention that wrote it: a delivered folder that carries our record — or any file of
  // the site carrying a line of the prose we write for ourselves — fails here, by name, and
  // a demonstration that has lost its record fails too. Every other rule in this file
  // judges intent; this one reads the artifact, because the artifact is what a client
  // receives (`internalRecordProblems`).
  const recordProblems = internalRecordProblems({ mode: delivery.mode, carried: await readBundleTexts(dir) });
  if (recordProblems.length > 0) {
    await fail(`the bundle's own record does not answer to the phase for ${slug}:\n  - ${recordProblems.join(`\n  - `)}`);
  }

  let total = 0;
  for (const f of files) total += (await stat(join(dir, f))).size;

  // Our own record of the build, written **beside** the folder and never inside it: a delivered
  // folder is the client's site and the client's own README, and a client's files never describe
  // the demonstration phase (`internalRecordProblems`). The delivered phase therefore has no
  // record on disk unless this writes one, and `docs/handover-pack.md` §5.1 asks for exactly
  // this: the summary's slug, phase, files, bytes and warnings, plus the derivation bases
  // `--summary` omits. Written last, from the manifest the build composed, so it records the
  // bundle that is on disk — and only for a delivered build: a demonstration keeps its record
  // inside the bundle and its folder and bytes are untouched by this.
  if (!shipsRecord) {
    await Bun.write(recordPath, JSON.stringify(deliveredBuildRecord({ manifest, dir, bytes: total }), null, 2) + "\n");
  }

  return { slug, dir, files: manifest.files, images, warnings, bytes: total };
}

/**
 * Every bundle output file, in the order a human would read them.
 *
 * `manifest.json` is the **demonstration's** file: the record is written for us, so a
 * delivered bundle ships every entry above it and no record (`internalRecordProblems`).
 */
export const BUNDLE_FILES = [
  ...PAGE_IDS.map((id) => PAGE_SPECS[id].file),
  "styles.css",
  "site.js",
  "favicon.svg",
  "README.txt",
  "manifest.json",
] as const;

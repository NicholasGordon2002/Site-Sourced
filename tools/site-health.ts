// Cold health check for the published site and every demo bundle.
//
// Run:  bun run tools/site-health.ts            (checks the live site and all bundles it can find)
//       bun run tools/site-health.ts --base https://…   (a different host)
//
// It fetches everything fresh — no cache, no prior session state — and reports only things that
// are actually wrong, exiting 1 when it finds one. What it checks, per page:
//   * status codes: the site's own pages and every demo page
//   * every reference (`href`, `src`, `srcset`, `action`, CSS `url()`, `@import`): does the file
//     exist in the bundle, and does the live server return 200 for it
//   * in-page anchors (`page.html#frag`, `#frag`) against the ids the target page really has
//   * external origins on a demo page: a *load* (script, img, iframe, stylesheet, font) is a
//     failure, a *link* is allowed, a form action is allowed only if it is the form endpoint
//   * demo furniture: noindex, the proposal banner, the footer disclaimer, the take-down line,
//     and — on a page carrying a form — the notice sentence
//   * leakage: manifest.json / README.txt must not be served from a demo path
//   * weight: each page's cold 360px load at DPR 2 and DPR 1 against the 400 KB target / 750 KB
//     ceiling (page + stylesheet + fonts + favicon + script + one image file per slot)
//
// A demo bundle is looked for in the published copy first (`site/public/demo/<slug>/`) and, when
// it is not published, in the build output (`pipeline/out/demos/<slug>/`) — so a bundle that is
// built but not live is audited as a bundle and reported as unpublished, not as a broken URL.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";

const DEFAULT_BASE = "https://99ffee1c9a8b4a6ccdd3567892c8fd80.cto.site";
const SITE_PUBLIC = "/home/team/shared/site/public";
const STAGED = join(SITE_PUBLIC, "demo");
const BUILT = join(new URL("..", import.meta.url).pathname, "out", "demos");

const TARGET_KB = 400;
const CEILING_KB = 750;
const PHONE_WIDTH = 360;

const base = (() => {
  const i = process.argv.indexOf("--base");
  return (i > -1 ? process.argv[i + 1] : DEFAULT_BASE)!.replace(/\/$/, "");
})();

const findings: string[] = [];
const fail = (s: string) => findings.push(s);

interface Res { status: number; bytes: number; type: string; location?: string; body?: string }

async function get(url: string, readBody = false): Promise<Res> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(url, { redirect: "manual", headers: { "user-agent": "SiteSourcedHealthCheck/1.0" } });
      const body = readBody ? await r.text() : "";
      return {
        status: r.status,
        bytes: Number(r.headers.get("content-length") ?? body.length ?? 0),
        type: r.headers.get("content-type") ?? "",
        location: r.headers.get("location") ?? undefined,
        body,
      };
    } catch (e) {
      if (attempt === 2) return { status: -1, bytes: 0, type: String(e) };
      await Bun.sleep(400);
    }
  }
  return { status: -1, bytes: 0, type: "unreachable" };
}

// ---------------------------------------------------------------------------------------------
// references

const EXTERNAL = /^(?:https?:)?\/\//i;
const NOT_A_FETCH = /^(?:mailto:|tel:|data:|javascript:)/i;

type Kind = "link" | "form-action" | "script" | "iframe" | "asset" | "srcset" | "css-url" | "css-import" | "head-link";
/** A `<a href>` and a form's `action` do not load anything; every other reference does. */
const LOADS = (kind: Kind) => !["link", "form-action"].includes(kind);

function refs(html: string, css = ""): { ref: string; kind: Kind }[] {
  const out: { ref: string; kind: Kind }[] = [];
  const push = (ref: string, kind: Kind) => {
    const v = ref.trim();
    if (v && !v.startsWith("#")) out.push({ ref: v, kind });
  };
  const body = html.replace(/<!--[\s\S]*?-->/g, ""); // a tag quoted inside a comment is not a reference
  for (const m of body.matchAll(/<(a|link|script|img|source|iframe|form)\b[^>]*>/gi)) {
    const tag = m[0];
    const name = m[1]!.toLowerCase();
    const attr = (n: string) => (tag.match(new RegExp(`\\b${n}="([^"]*)"`, "i")) ?? [])[1];
    if (name === "form") {
      const action = attr("action");
      if (action) push(action, "form-action");
      continue;
    }
    const href = attr("href");
    if (href) push(href, name === "a" ? "link" : "head-link");
    const src = attr("src");
    if (src) push(src, name === "script" ? "script" : name === "iframe" ? "iframe" : "asset");
    const srcset = attr("srcset");
    if (srcset) for (const c of srcset.split(",")) push(c.trim().split(/\s+/)[0] ?? "", "srcset");
  }
  for (const m of html.matchAll(/url\((['"]?)([^'")]+)\1\)/gi)) push(m[2]!, "css-url");
  for (const m of css.matchAll(/url\((['"]?)([^'")]+)\1\)/gi)) push(m[2]!, "css-url");
  for (const m of css.matchAll(/@import\s+(?:url\()?['"]?([^'")\s;]+)/gi)) push(m[1]!, "css-import");
  return out;
}

// ---------------------------------------------------------------------------------------------
// weights

function bundleSizes(dir: string): Map<string, number> {
  const sizes = new Map<string, number>();
  const walk = (d: string, rel: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(join(d, e.name), r);
      else sizes.set(r, statSync(join(d, e.name)).size);
    }
  };
  walk(dir, "");
  return sizes;
}

/** The image file a browser picks for one image slot: the narrowest variant that covers the screen
 *  in device pixels, exactly as `sizes="100vw"` makes it choose. */
function pickImage(tag: string, devicePx: number): string | undefined {
  const srcset = (tag.match(/\bsrcset="([^"]*)"/i) ?? [])[1];
  if (!srcset) return (tag.match(/\bsrc="([^"]*)"/i) ?? [])[1];
  const candidates = srcset
    .split(",")
    .map((c) => ({ file: c.trim().split(/\s+/)[0] ?? "", width: Number((c.trim().split(/\s+/)[1] ?? "0").replace(/w$/, "")) }))
    .filter((c) => c.file);
  candidates.sort((a, b) => a.width - b.width);
  return (candidates.find((c) => c.width >= devicePx) ?? candidates[candidates.length - 1])?.file;
}

/** One tag per image slot. A `<picture>` is one slot: the browser takes the first `<source>` whose
 *  type it accepts — our WebP twin — and never fetches the JPEG `<img>` fallback, so the slot is
 *  charged the file the browser picks, not every tag inside the picture. A bare `<img>` or
 *  `<source>` outside a picture is a slot of its own. */
function imageSlots(html: string): string[] {
  const slots: string[] = [];
  const body = html.replace(/<!--[\s\S]*?-->/g, "");
  const rest = body.replace(/<picture\b[^>]*>([\s\S]*?)<\/picture>/gi, (_m, inner: string) => {
    const sources = [...inner.matchAll(/<source\b[^>]*>/gi)].map((s) => s[0]);
    const webp = sources.find((s) => /\btype="image\/webp"/i.test(s)) ?? sources[0];
    const img = (inner.match(/<img\b[^>]*>/i) ?? [])[0];
    const pick = webp ?? img;
    if (pick) slots.push(pick);
    return "";
  });
  for (const m of rest.matchAll(/<(?:img|source)\b[^>]*>/gi)) slots.push(m[0]);
  return slots;
}

function pageWeight(page: string, html: string, css: string, sizes: Map<string, number>, dpr: number): number {
  let total = sizes.get(page) ?? 0;
  const counted = new Set<string>([page]);
  for (const { ref } of refs(html, css)) {
    const path = ref.split(/[?#]/)[0]!.replace(/^\.\//, "");
    if (!path || EXTERNAL.test(path) || NOT_A_FETCH.test(path)) continue;
    // Raster images are charged once per slot below (a `<picture>` offers several files and the
    // browser fetches one); an SVG such as the favicon is a single file loaded by its `<link>`.
    if (/\.html?$/i.test(path) || /\.(jpe?g|png|webp|gif)$/i.test(path)) continue;
    const bytes = sizes.get(path);
    if (bytes === undefined || counted.has(path)) continue;
    total += bytes;
    counted.add(path);
  }
  for (const tag of imageSlots(html)) {
    const file = pickImage(tag, PHONE_WIDTH * dpr)?.split(/[?#]/)[0]?.replace(/^\.\//, "");
    if (!file || counted.has(file)) continue;
    const bytes = sizes.get(file);
    if (bytes === undefined) continue;
    total += bytes;
    counted.add(file);
  }
  return total;
}

const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;

// ---------------------------------------------------------------------------------------------
// the site's own pages

/** Follow a same-origin redirect chain (the demo clean URL 307s to its own `index.html`): returns
 *  the final response and the paths hopped through, so a documented redirect is audited at the
 *  page it lands on instead of being reported as a failure. */
async function getFollowing(path: string): Promise<{ res: Res; hops: string[]; finalPath: string }> {
  const hops: string[] = [];
  let url = base + path;
  let res = await get(url, true);
  for (let i = 0; i < 4 && res.status >= 300 && res.status < 400 && res.location; i++) {
    url = new URL(res.location, url).href;
    hops.push(new URL(url).pathname);
    res = await get(url, true);
  }
  return { res, hops, finalPath: new URL(url).pathname };
}

const seen = new Set<string>();
const queue = ["/"];
const checked = new Map<string, Res>();
/** Where each path's response was actually served from, so a redirected page's relative
 *  references resolve against its final URL and not the URL that redirected to it. */
const landedAt = new Map<string, string>();
while (queue.length) {
  const path = queue.shift()!;
  if (seen.has(path)) continue;
  seen.add(path);
  const { res: r, hops, finalPath } = await getFollowing(path);
  checked.set(path, r);
  landedAt.set(path, finalPath);
  if (hops.length && !checked.has(finalPath)) {
    checked.set(finalPath, r);
    landedAt.set(finalPath, finalPath);
  }
  const via = hops.length ? ` → ${hops.join(" → ")}` : "";
  if (r.status !== 200) {
    fail(`SITE ${path}${via} → ${r.status}${r.location ? ` → ${r.location}` : ""}`);
    continue;
  }
  // A URL that redirected must land on a real HTML page — the demo clean URL's whole promise.
  if (hops.length && !r.type.includes("html")) {
    fail(`SITE ${path}${via}: not an HTML page (${r.type || "no content type"})`);
    continue;
  }
  if (!r.type.includes("html")) continue;
  // The site's own home page must be ours, not the framework's starter screen: the starter page
  // says "Your site will appear here" and links to nothing, so it is a 200 that is still broken.
  if (path === "/" && /Your site will appear here/i.test(r.body ?? "")) {
    fail("SITE /: serves the framework placeholder page (\"Your site will appear here\")");
  }
  for (const { ref, kind } of refs(r.body ?? "")) {
    if (EXTERNAL.test(ref) || NOT_A_FETCH.test(ref) || kind === "form-action") continue;
    // Resolve against where the page actually landed: a redirected page's relative links are
    // relative to its final URL.
    const next = new URL(ref, base + finalPath).pathname;
    if (!seen.has(next)) queue.push(next);
  }
}
// every URL those pages reference, checked live
for (const [path, page] of checked) {
  if (!page.type.includes("html")) continue;
  for (const { ref } of refs(page.body ?? "")) {
    if (EXTERNAL.test(ref) || NOT_A_FETCH.test(ref)) continue;
    const target = new URL(ref, base + (landedAt.get(path) ?? path)).pathname;
    if (checked.has(target)) continue;
    const r = await get(base + target);
    checked.set(target, r);
    if (r.status !== 200) fail(`SITE ${path}: ${ref} → ${r.status}`);
  }
}

// ---------------------------------------------------------------------------------------------
// demo bundles

const FURNITURE: { name: string; test: RegExp }[] = [
  { name: "noindex, nofollow", test: /<meta\s+name="robots"\s+content="noindex, nofollow"/i },
  { name: "proposal banner", test: /This is an unsolicited design proposal from Site Sourced\. It is not affiliated with, endorsed by, or operated by /i },
  { name: "footer disclaimer", test: /<p class="disclaimer">This page is an unsolicited design proposal from Site Sourced/i },
  { name: "take-down line", test: /Ask and we will take it down/i },
];
const FORM_NOTICE = /the form below sends your message to Site Sourced, the company that built it/i;
const FORM_ENDPOINT = /^https:\/\/submit-form\.com\/[A-Za-z0-9]+$/;

const slugs = [...new Set([
  ...(existsSync(STAGED) ? readdirSync(STAGED, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []),
  ...(existsSync(BUILT) ? readdirSync(BUILT, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []),
])].sort();

const weights: { slug: string; page: string; dpr2: number; dpr1: number }[] = [];

for (const slug of slugs) {
  const published = existsSync(join(STAGED, slug, "index.html"));
  const dir = published ? join(STAGED, slug) : join(BUILT, slug);
  if (!existsSync(join(dir, "index.html"))) {
    fail(`DEMO ${slug}: no bundle found in ${STAGED} or ${BUILT}`);
    continue;
  }
  const pages = readdirSync(dir).filter((f) => f.endsWith(".html")).sort();
  const sizes = bundleSizes(dir);
  const css = existsSync(join(dir, "styles.css")) ? readFileSync(join(dir, "styles.css"), "utf8") : "";

  if (!published) {
    const root = await get(`${base}/demo/${slug}/index.html`);
    const loops = root.status === 307 || root.status === -1;
    console.log(`note: ${slug} is built but not published${loops ? " (the live URL redirects in a loop)" : ""}`);
  }

  for (const page of pages) {
    const html = readFileSync(join(dir, page), "utf8");
    const where = `DEMO ${slug}/${page}`;
    const pageIds = new Map<string, Set<string>>();
    for (const other of pages) pageIds.set(other, new Set((readFileSync(join(dir, other), "utf8").match(/\bid="([^"]+)"/g) ?? []).map((s) => s.slice(4, -1))));

    if (published) {
      const live = await get(`${base}/demo/${slug}/${page}`, true);
      if (live.status !== 200) fail(`${where}: live → ${live.status}${live.location ? ` → ${live.location}` : ""}`);
      else if (live.body !== html) fail(`${where}: live bytes differ from the staged bundle`);
    }

    for (const { name, test } of FURNITURE) if (!test.test(html)) fail(`${where}: missing ${name}`);

    const forms = [...html.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<form\b[^>]*>/gi)].map((m) => m[0]);
    if (forms.length) {
      if (!FORM_NOTICE.test(html)) fail(`${where}: form without the "goes to Site Sourced" notice`);
      for (const form of forms) {
        const action = (form.match(/\baction="([^"]*)"/i) ?? [])[1] ?? "";
        if (!FORM_ENDPOINT.test(action)) fail(`${where}: form action is not the form endpoint: ${action || "(none)"}`);
      }
    }

    for (const { ref, kind } of refs(html, css)) {
      if (NOT_A_FETCH.test(ref)) continue;
      if (EXTERNAL.test(ref)) {
        const origin = new URL(ref.startsWith("//") ? `https:${ref}` : ref).origin;
        if (LOADS(kind)) fail(`${where}: loads from another origin — ${kind} ${ref}`);
        else if (kind === "form-action" && !FORM_ENDPOINT.test(ref)) fail(`${where}: form posts to ${origin}`);
        continue;
      }
      const target = ref.split(/[?#]/)[0]!;
      if (!target) continue;
      const file = posix.normalize(posix.join(posix.dirname(page), target));
      if (!sizes.has(file)) {
        fail(`${where}: ${kind} points at a file the bundle does not have — ${ref}`);
        continue;
      }
      const [path, fragment] = [file, ref.split("#")[1]];
      if (fragment && !pageIds.get(path)?.has(fragment)) fail(`${where}: dead anchor ${ref} (no id="${fragment}" on ${path})`);
      if (published) {
        const url = `${base}/demo/${slug}/${file}`;
        if (!checked.has(url)) checked.set(url, await get(url));
        const r = checked.get(url)!;
        if (r.status !== 200) fail(`${where}: live ${file} → ${r.status}`);
      }
    }

    if (/<meta[^>]+http-equiv="refresh"/i.test(html)) fail(`${where}: meta refresh`);
    if (/rel="(?:preconnect|dns-prefetch)"/i.test(html)) fail(`${where}: preconnect / dns-prefetch`);

    weights.push({ slug, page, dpr2: pageWeight(page, html, css, sizes, 2), dpr1: pageWeight(page, html, css, sizes, 1) });
  }

  if (published) {
    for (const internal of ["manifest.json", "README.txt"]) {
      const r = await get(`${base}/demo/${slug}/${internal}`);
      if (r.status === 200) fail(`DEMO ${slug}: ${internal} is served from the live path`);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// report

console.log(`\nweights (cold 360px load; target ${TARGET_KB} KB, ceiling ${CEILING_KB} KB)`);
for (const w of weights) {
  const over = w.dpr2 > CEILING_KB * 1024 ? " OVER CEILING" : w.dpr2 > TARGET_KB * 1024 ? " over target" : "";
  console.log(`  ${w.slug}/${w.page}: ${kb(w.dpr2)} at DPR 2, ${kb(w.dpr1)} at DPR 1${over}`);
}

if (findings.length === 0) {
  console.log("\nno findings");
  process.exit(0);
}
console.log(`\n${findings.length} finding(s)`);
for (const f of findings) console.log(`  ${f}`);
process.exit(1);

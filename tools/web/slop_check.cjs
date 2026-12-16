// slop_check.cjs: measures how much a web page looks like a default machine-generated page. The sibling of web_check.cjs:
// web_check finds breakage, slop_check finds sameness.
//
//   node slop_check.cjs (--dir <site folder> [--page index.html] | --url <http(s) URL>) --out <new folder>
//   node slop_check.cjs compare <report.json> <report.json> ... [--out <file.md>]
//
// Opens the page in headless Chrome at 1440x900 and 390x844, one page at a time, scrolls it once, then measures the tells
// of craft.md section 1 (T1 to T16; T17 cannot be measured), a few rules taken from the Impeccable, Hallmark and
// taste-skill packs (P1 to P17), copy tells in the visible text (C1 to C14) and a fingerprint of the page (ground, faces,
// accent, hero posture, radius scale, font count, layout skeleton). Writes <out>/report.md, report.json, shots/, crops/.
// A tell is information: the exit code is 0 unless the tool itself fails (2). See SLOP_CHECK.md beside this file.
//
// Browser launch rule (measured on Windows 11): the installed Chrome must never start on a new profile (each start counts as a
// failed Windows sign-in; ten in ten minutes lock the account). The only start used here is chrome_launch.cjs's launch().
// The page is only read: nothing is clicked, typed or submitted.
"use strict";
const VERSION = "1.0.1";
const fs = require("fs"), path = require("path"), http = require("http"), os = require("os");
const TK = process.env.STUDIO_TOOLKIT_ROOT || path.resolve(__dirname, "..", "..");
const PUP = process.env.WEB_CHECK_PUPPETEER || path.join(TK, "node_modules", "puppeteer-core");
const CHROME = process.env.WEB_CHECK_CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const LAUNCHER = path.resolve(__dirname, "..", "qa", "chrome_launch.cjs");
const SIZES = [[1440, 900], [390, 844]];
const CROPS_PER_RULE = 5;
const FINDINGS_PER_RULE = 25;

// ------------------------------------------------------------------ the rules (ids, what they measure, sources)
// group: tell (craft.md section 1), pack (taken from a reference pack), copy (visible text). tell: the craft.md tell a rule
// belongs to. signal: a part of a composite tell, reported but not counted on its own.
const A = "craft.md (Anthropic frontend-design)", HM = "Hallmark sloplint (MIT)", IM = "Impeccable (Apache-2.0)", TS = "taste-skill copy-lint (MIT)", P = "Author writing preferences";
const RULES = [
  { id: "T1", group: "tell", tell: "T1", title: "Cream ground, serif display, terracotta accent", threshold: "all three: ground OKLCH L>=0.88, C 0.005-0.06, H 60-105; h1 in a serif; an accent in the top three with C 0.08-0.19, H 28-60", source: A + "; bands from " + HM + " rule 65" },
  { id: "T2", group: "tell", tell: "T2", title: "Near-black ground with one green or vermilion accent", threshold: "ground L<0.25 and 70% or more of the saturated colour weight in one hue family that is acid green (H 115-165, C>=0.15) or vermilion (H 15-45, C>=0.17)", source: A },
  { id: "T3", group: "tell", tell: "T3", title: "Broadsheet: hairline rules, no radius, dense columns", threshold: "10+ hairline edges (0.5-1.5 px) and 90%+ of boxes with radius 0 (5+ boxes) and a multi-column text block or 3+ text columns side by side", source: A },
  { id: "T4a", group: "tell", tell: "T4", title: "Card kit: 3+ sibling cards with the same radius and shadow", threshold: "3+ sibling boxes (120x80 px or more, a fill, border or shadow, radius above 0) sharing one radius and one shadow", source: A },
  { id: "T4b", group: "tell", tell: "T4", title: "Gradient washes as decoration", threshold: "2+ boxes of 20% of the screen area or more with a multi-colour gradient fill (patterns with a small px tile excluded)", source: A },
  { id: "T5a", group: "tell", tell: "T5", signal: true, title: "Purple-to-blue gradient", threshold: "a gradient with 2+ saturated stops (C>=0.08), at least one violet (H 270-335), all in violet, blue (215-270) or pink (335-15)", source: "craft.md T5 (Hallmark); bands from " + HM + " 2a and " + IM + " ai-color-palette" },
  { id: "T5b", group: "tell", tell: "T5", signal: true, title: "Inter or the system face on everything", threshold: "one family carries 90%+ of the visible characters, the h1 uses it too, and it is Inter, the system face, Roboto, Helvetica or Arial", source: "craft.md T5" },
  { id: "T5c", group: "tell", tell: "T5", signal: true, title: "Three icon cards in a row", threshold: "3 or 4 siblings on one row, each 160 px or wider, widths within 8%, each with an icon (12-96 px) above a heading", source: "craft.md T5; geometry from " + HM + " rule 3 (render)" },
  { id: "T5d", group: "tell", tell: "T5", signal: true, title: "Emoji used as icons", threshold: "an element whose whole text is 1-3 emoji, or a heading, list item, link or button that starts with one", source: "craft.md T5; " + HM + " 30a" },
  { id: "T5", group: "tell", tell: "T5", title: "The 2025 look (purple gradient, Inter, icon cards, emoji)", threshold: "2 or more of the signals T5a to T5d at one size", source: "craft.md T5" },
  { id: "T6", group: "tell", tell: "T6", title: "Tracked all-capitals label above headings", threshold: "2+ labels (56 chars, 7 words or fewer) ending 0-40 px above a heading 1.5x their size, in capitals and tracked 0.04 em or more (or mono)", source: A + ", H; geometry from " + HM + " rule 54" },
  { id: "T7", group: "tell", tell: "T7", title: "Details joined by middle dots", threshold: "a text block with 2+ middle dots or bullets as joiners, or 3+ blocks with one", source: A + ", H" },
  { id: "T8", group: "tell", tell: "T8", title: "Labels built as 'Word - fragment'", threshold: "2+ short blocks (80 chars or fewer) that open with one or two capitalised words, a spaced dash and a fragment", source: A },
  { id: "T9", group: "tell", tell: "T9", title: "Tinted near-black standing in for black", threshold: "a ground colour (25%+ of the ground samples, or the body) with every channel at 36 or less and not pure #000", source: A },
  { id: "T10", group: "tell", tell: "T10", title: "Mono face on small labels", threshold: "2+ labels (40 chars or fewer, 14 px or 0.85x body or smaller) set in a monospace face, outside code", source: A },
  { id: "T11", group: "tell", tell: "T11", title: "Arrow glued to link or button text", threshold: "1+ link or button whose text, or its ::before/::after, starts or ends with an arrow glyph", source: A + ", H" },
  { id: "T12", group: "tell", tell: "T12", title: "One word of a headline styled apart", threshold: "1+ h1-h3 with an inline part (under 60% of its text) in another colour, style, weight (200+ apart) or face", source: A + ", H" },
  { id: "T13", group: "tell", tell: "T13", title: "01 / 02 / 03 markers", threshold: "3+ distinct zero-padded markers (01, 02 ...) as text or CSS counters", source: A },
  { id: "T14a", group: "tell", tell: "T14", title: "Big-number hero with a small label", threshold: "in the first screen, a number of 56 px or more (40 px on a phone) with a label 0.4x its size or smaller beside it", source: A },
  { id: "T14b", group: "tell", tell: "T14", title: "Supporting stat strip near the top", threshold: "in the first 1.5 screens, 3+ siblings on one row, each a number (28 px+, 1.6x body) and a label", source: A },
  { id: "T15a", group: "tell", tell: "T15", title: "The same entrance animation on 4+ blocks", threshold: "4+ blocks that start at opacity under 0.1 and become visible while scrolling, with the same transition or animation", source: A },
  { id: "T15b", group: "tell", tell: "T15", title: "A hover lift on every card", threshold: "a group of 3+ similar siblings that all match a :hover rule changing transform, translate, scale, shadow or top", source: A + "; " + HM + " rule 11" },
  { id: "T16a", group: "tell", tell: "T16", title: "A card inside a card", threshold: "a card that holds another card (120x60 px+, its own fill or border, radius above 0)", source: "Hallmark (craft.md T16); " + HM + " rule 4" },
  { id: "T16b", group: "tell", tell: "T16", title: "Drawn browser or device frame", threshold: "three round dots of 6-16 px in a row at a box edge, or a class/id naming a browser bar, traffic lights, device frame, mockup or notch", source: "Hallmark (craft.md T16); " + HM + " 47a, 47b" },
  { id: "T16c", group: "tell", tell: "T16", title: "Decorative status dots", threshold: "a coloured round empty dot (4-16 px) that pulses forever, or 3+ static ones (pseudo-elements included)", source: "Hallmark (craft.md T16); " + HM + " 63; " + IM + " pulsing-dot" },
  // taken from the packs: only what our list did not cover
  { id: "P1", group: "pack", title: "Gradient text", threshold: "1+ element with background-clip: text over a multi-colour gradient", source: IM + " gradient-text; " + HM + " 2b" },
  { id: "P2", group: "pack", title: "Side-stripe accent border", threshold: "2+ boxes with a left or right border of 3 px+ in a non-neutral colour, other sides 1 px or less", source: IM + " side-tab; " + HM + " rule 3 (stripe)" },
  { id: "P3", group: "pack", title: "Coloured glow, blurred orb or spotlight", threshold: "1+ zero-offset shadow in a saturated colour (C>=0.08) blurred 16 px+, a positioned element or pseudo-element blurred 40 px+, or a coloured radial gradient fading to clear on a 240x160 px+ box", source: IM + " dark-glow, radial-halo, radial-spotlight-glow; " + HM + " 29" },
  { id: "P4", group: "pack", title: "Glass panels", threshold: "2+ elements with backdrop-filter blur over a fill under 95% opaque", source: HM + " 29 (glass)" },
  { id: "P5", group: "pack", title: "Bounce or overshoot easing", threshold: "a cubic-bezier with y1 or y2 outside -0.1 to 1.1, or a keyframe named bounce, elastic, wobble, jiggle or spring in use", source: IM + " bounce-easing; " + HM + " 12" },
  { id: "P6", group: "pack", title: "Blinking terminal cursor", threshold: "an endlessly animated single glyph (| _ block) or a thin bar (1-6 px by 8-48 px)", source: IM + " blinking-cursor" },
  { id: "P7", group: "pack", title: "Endless marquee strip", threshold: "a <marquee>, or an infinite animation whose keyframes move the strip sideways by 25% or more", source: IM + " marquee" },
  { id: "P8", group: "pack", title: "A face from the overused list", threshold: "the h1 face or the face of most characters is one of Impeccable's 17 overused families", source: IM + " overused-font (list in constants.rs)" },
  { id: "P9", group: "pack", title: "Italic serif display", threshold: "an h1 or h2 of 48 px+ set wholly in an italic serif", source: IM + " italic-serif-display" },
  { id: "P10", group: "pack", title: "Icon tiles above headings", threshold: "3+ tiles of 32-128 px (near square, filled or bordered) holding an icon, ending 0-48 px above a heading", source: IM + " icon-tile-stack; " + HM + " F5" },
  { id: "P11", group: "pack", title: "Pills everywhere", threshold: "5+ non-control elements 16-48 px tall with fully rounded ends and a fill or border", source: HM + " F7 (pills)" },
  { id: "P12", group: "pack", title: "Thin border with a wide shadow", threshold: "3+ siblings with a border of 1.5 px or less and a shadow blurred 24 px+", source: IM + " gpt-thin-border-wide-shadow; " + HM + " F24" },
  { id: "P13", group: "pack", title: "Placeholder images or avatars", threshold: "any src, srcset, poster or background URL on placehold.co, via.placeholder.com, dummyimage.com, source.unsplash.com/random, picsum.photos, pravatar.cc, dicebear.com, randomuser.me, ui-avatars.com or thispersondoesnotexist.com", source: HM + " 47c, F9" },
  { id: "P14", group: "pack", title: "Default framework palette colours", threshold: "a painted colour equal to a default violet (#6366f1 #8b5cf6 #7c3aed #a855f7 #9333ea #6d28d9 #667eea #764ba2), or 3+ distinct of the default Tailwind slate/blue set", source: HM + " 74; " + IM + " ai-color-palette (hex list)" },
  { id: "P15", group: "pack", title: "Grid or dot paper background", threshold: "a box of 30% of the screen area or more with a repeating gradient, or gradient layers tiled at 120 px or less", source: IM + " codex-grid-background, repeating-stripes-gradient" },
  { id: "P16", group: "pack", title: "Illustration assembled from primitives", threshold: "an inline SVG of 200x200 px+ with 8+ rect/circle/ellipse/line/polygon shapes in 3+ fills and 2 or fewer text elements, not named as chart, map, logo or diagram", source: IM + " shape-assembled-illustration; " + HM + " 80" },
  { id: "P17", group: "pack", title: "Hard offset shadows", threshold: "3+ elements with an unblurred shadow offset 4 px or more", source: IM + " hard-offset-shadow" },
  // copy tells
  { id: "C1", group: "copy", title: "Forbidden AI buzzwords and openers", threshold: "1+ of: straightforward, navigate/navigating, landscape, realm, delve, dive in, deep dive, genuinely, honestly, unlock potential, cutting-edge, holistic, synergy, forefront, 'in today's rapidly evolving', 'in the fast-moving world of'", source: P },
  { id: "C2", group: "copy", title: "Slop words from the packs", threshold: "1+ word from the merged pack list (literal uses such as 'leverage up to 100x' exempt)", source: TS + " slop words; " + HM + " 19; " + IM + " buzzwords; taste copy-tells.md dead metaphors" },
  { id: "C3", group: "copy", title: "'Not X, but Y' and other antithesis", threshold: "1+ of: not X but Y, it's not X. it's Y, 'X, not Y.' at a sentence end, a sentence opening 'Not', less X more Y", source: P + " (the most hated pattern); forms from " + TS + " contrast and " + IM + " aphoristic-cadence" },
  { id: "C4", group: "copy", title: "Em dash density", threshold: "more than 3 em dashes (or spaced en dashes or --) on the page", source: P + " (2-3 per article)" },
  { id: "C5", group: "copy", title: "Stock phrases", threshold: "1+ phrase from the merged list ('whether you're', 'look no further', 'we've got you covered' ...)", source: TS + " stock phrases; " + HM + " 19" },
  { id: "C6", group: "copy", title: "Generator residue", threshold: "1+ of lorem ipsum, [Company name], [insert, {{ var }}, 'as an AI', leaked markdown", source: TS + " residue" },
  { id: "C7", group: "copy", title: "Proof-shaped figures (check each against its source)", threshold: "1+ of 10x faster, trusted by N+, 99.9%, N+ users, 9N% of customers, saves N hours, N% more", source: HM + " 46a; " + TS + " proof-figure" },
  { id: "C8", group: "copy", title: "Hypophora: a question answered at once", threshold: "1+ block where a question of 10 words or fewer is followed by its answer, or a reveal ('The result? ...')", source: P + "; " + TS + " reveal" },
  { id: "C9", group: "copy", title: "Parataxis: fragment headings and clipped rhythm", threshold: "2+ headings made of two or three fragments, or 15+ prose sentences of which more than 30% are 4 words or fewer", source: P + "; " + TS + " two-fragment, rhythm; " + HM + " 19 triad" },
  { id: "C10", group: "copy", title: "Semicolon pivot", threshold: "1+ semicolon followed by but, yet, however, instead, whereas, still or though", source: P },
  { id: "C11", group: "copy", title: "Trailing -ing riders", threshold: "2+ clauses like ', ensuring ...' or ', enabling ...'", source: TS + " ing-rider" },
  { id: "C12", group: "copy", title: "Anaphora", threshold: "3+ consecutive sentences, or consecutive headings, opening with the same word", source: P },
  { id: "C13", group: "copy", title: "Stock labels and section titles", threshold: "a stock link label (learn more, read more, click here ...) used twice, or a heading like 'What our clients say', 'Testimonials', 'Trusted by'", source: HM + " 19; taste copy-tells.md" },
  { id: "C14", group: "copy", title: "Virtue words", threshold: "3+ of honest, calm, quiet(ly), actually, truly, simply, thoughtful(ly), carefully, intentional(ly), steady, dependable", source: TS + " virtue" },
];
const RULE = Object.fromEntries(RULES.map((r) => [r.id, r]));
const TELLS = ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11", "T12", "T13", "T14", "T15", "T16"];
const TELL_TITLE = { T1: "Cream, serif, terracotta", T2: "Near-black with one acid accent", T3: "Broadsheet", T4: "SaaS card kit", T5: "Purple gradient, Inter, icon cards, emoji",
  T6: "Tracked caps label above headings", T7: "Middle-dot strings", T8: "Word, spaced dash, fragment", T9: "Tinted near-black", T10: "Mono small labels",
  T11: "Arrow in link text", T12: "One headline word styled apart", T13: "01/02/03 markers", T14: "Big-number hero", T15: "Same entrance on every section, hover on every card",
  T16: "Card in card, drawn chrome, status dots", T17: "Invented numbers, testimonials, logo walls" };

class ToolError extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => process.stderr.write("  [slop_check] " + a.join(" ") + "\n");
const short = (u, n = 90) => { u = String(u || ""); return u.length > n ? u.slice(0, n - 3) + "..." : u; };
const mdEsc = (s) => String(s == null ? "" : s).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

function usage(code) {
  process.stderr.write("usage: node slop_check.cjs (--dir <site folder> [--page index.html] | --url <http(s) URL>) --out <new folder>\n" +
    "       node slop_check.cjs compare <report.json> <report.json> ... [--out <file.md>]\n");
  process.exit(code);
}
function bad(msg) { process.stderr.write("slop_check: " + msg + "\n"); usage(2); }

function parseArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const val = () => { const x = argv[++i]; if (x === undefined || x.startsWith("--")) bad(k + " needs a value"); return x; };
    switch (k) {
      case "--dir": a.dir = val(); break;
      case "--page": a.page = val(); break;
      case "--url": a.url = val(); break;
      case "--out": a.out = val(); break;
      case "-h": case "--help": usage(0); break;
      default: bad("unknown option " + k);
    }
  }
  if (!a.out) bad("--out is required (there is no default output folder)");
  if (!!a.dir === !!a.url) bad("give exactly one of --dir or --url");
  if (a.page && !a.dir) bad("--page goes with --dir");
  a.page = a.page || "index.html";
  return a;
}

// ------------------------------------------------------------------ read-only static server on 127.0.0.1 (as web_check)
const TYPES = { ".html": "text/html; charset=utf-8", ".htm": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript",
  ".cjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".avif": "image/avif", ".gif": "image/gif", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2",
  ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg",
  ".wav": "audio/wav", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".webmanifest": "application/manifest+json", ".pdf": "application/pdf" };
function serve(root) {
  root = path.resolve(root);
  const server = http.createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { Allow: "GET, HEAD" }); res.end(); return; }
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname); } catch (e) { res.writeHead(400); res.end(); return; }
    let p = path.resolve(root, "." + rel);
    if (p !== root && !p.startsWith(root + path.sep)) { res.writeHead(403); res.end(); return; }
    fs.stat(p, (err, st) => {
      if (!err && st.isDirectory()) p = path.join(p, "index.html");
      fs.readFile(p, (e2, data) => {
        if (e2) { res.writeHead(404, { "Content-Type": "text/plain" }); res.end("not found"); return; }
        res.writeHead(200, { "Content-Type": TYPES[path.extname(p).toLowerCase()] || "application/octet-stream", "Content-Length": data.length, "Cache-Control": "no-store" });
        res.end(req.method === "HEAD" ? undefined : data);
      });
    });
  });
  return new Promise((resolve, reject) => { server.on("error", reject); server.listen(0, "127.0.0.1", () => resolve(server)); });
}

// ------------------------------------------------------------------ in-page library (installed with page.evaluate)
function slopLib() {
  if (window.__sc) return true;
  const S = (window.__sc = { els: [], ground: new Map(), groundTop: new Map(), groundEl: new Map(), nstops: 0, cands: null });
  const cs = (el, p) => getComputedStyle(el, p || null);
  const clean = (s) => String(s || "").replace(/\s+/g, " ").trim();
  const cut = (s, n) => (s.length > n ? s.slice(0, n - 3) + "..." : s);
  const px = (v) => parseFloat(v) || 0;
  S.reg = (el) => { let i = S.els.indexOf(el); if (i < 0) { i = S.els.length; S.els.push(el); } return i; };
  S.sel = (el) => {
    if (!el || el.nodeType !== 1) return "";
    if (el === document.documentElement) return "html";
    const parts = [];
    for (let e = el; e && e.nodeType === 1 && e !== document.documentElement; e = e.parentElement) {
      if (e.id && /^[A-Za-z][\w-]*$/.test(e.id) && document.querySelectorAll("#" + e.id).length === 1) { parts.unshift("#" + e.id); break; }
      let s = e.tagName.toLowerCase();
      if (s === "body") { parts.unshift("body"); break; }
      const cls = [...e.classList].filter((c) => /^[A-Za-z_][\w-]*$/.test(c)).slice(0, 2);
      if (cls.length) s += "." + cls.join(".");
      const p = e.parentElement;
      if (p) { const same = [...p.children].filter((c) => c.tagName === e.tagName); if (same.length > 1) s += ":nth-of-type(" + (same.indexOf(e) + 1) + ")"; }
      parts.unshift(s);
    }
    return parts.join(" > ");
  };
  S.snip = (el) => {
    if (!el || el.nodeType !== 1) return "";
    let t = el.tagName === "IMG" ? clean(el.getAttribute("alt")) : clean(el.innerText || el.textContent);
    if (!t) { const h = el.outerHTML; t = h.slice(0, h.indexOf(">") + 1); }
    return cut(t, 80);
  };
  S.rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) }; };
  S.f = (el, evidence) => ({ i: el ? S.reg(el) : -1, selector: el ? S.sel(el) : "", snippet: el ? S.snip(el) : "", evidence, box: el ? S.rect(el) : null });
  S.box = (i) => {
    const el = S.els[i];
    if (!el || !el.isConnected) return null;
    el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    const r = el.getBoundingClientRect(), de = document.documentElement;
    return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height, dw: Math.max(de.scrollWidth, innerWidth), dh: Math.max(de.scrollHeight, innerHeight) };
  };
  S.effOpacity = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { o *= parseFloat(cs(e).opacity); if (o === 0) return 0; } return o; };

  // ---- colour: every CSS colour string goes through a 1x1 canvas, so oklch(), color-mix() and named colours all parse
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const cc = new Map();
  S.rgba = (str) => {
    str = String(str || "").trim(); if (!str) return null;
    if (cc.has(str)) return cc.get(str);
    let out = null;
    const m = /^rgba?\(\s*([\d.]+)[,\s]\s*([\d.]+)[,\s]\s*([\d.]+)\s*(?:[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(str);
    if (m) out = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : m[5] ? +m[4] / 100 : +m[4]];
    else if (str === "transparent" || str === "none") out = [0, 0, 0, 0];
    else {
      cx.fillStyle = "#010203"; const before = cx.fillStyle; cx.fillStyle = str;
      if (cx.fillStyle !== before) { cx.clearRect(0, 0, 1, 1); cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; out = [d[0], d[1], d[2], d[3] / 255]; }
    }
    cc.set(str, out); return out;
  };
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  S.lch = (c) => {
    if (!c) return null;
    const r = lin(c[0]), g = lin(c[1]), b = lin(c[2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    let H = (Math.atan2(B, A) * 180) / Math.PI; if (H < 0) H += 360;
    return { L, C: Math.hypot(A, B), H, a: c[3] };
  };
  S.hex = (c) => "#" + c.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
  S.hueName = (H) => H < 15 ? "rose" : H < 35 ? "red" : H < 60 ? "orange" : H < 115 ? "yellow" : H < 165 ? "green" : H < 215 ? "cyan" : H < 270 ? "blue" : H < 330 ? "violet" : "pink";
  const COLRE = /(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|#[0-9a-fA-F]{3,8}\b|\btransparent\b/g;
  S.stops = (img) => (String(img).match(COLRE) || []).map(S.rgba).filter(Boolean);
  S.splitTop = (s) => { const out = []; let d = 0, cur = ""; for (const ch of String(s)) { if (ch === "(") d++; if (ch === ")") d--; if (ch === "," && d === 0) { out.push(cur.trim()); cur = ""; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
  S.shadows = (v) => {
    if (!v || v === "none") return [];
    return S.splitTop(v).map((layer) => {
      const col = (layer.match(COLRE) || [])[0];
      const rest = col ? layer.replace(col, "") : layer;
      const n = (rest.match(/-?[\d.]+px/g) || []).map(parseFloat);
      return { c: col ? S.rgba(col) : [0, 0, 0, 1], x: n[0] || 0, y: n[1] || 0, blur: n[2] || 0, spread: n[3] || 0, inset: /\binset\b/.test(layer) };
    });
  };
  S.multiColour = (stops) => { const v = stops.filter((c) => c[3] > 0.05); if (v.length < 2) return false; return v.some((c) => Math.abs(c[0] - v[0][0]) + Math.abs(c[1] - v[0][1]) + Math.abs(c[2] - v[0][2]) > 24); };

  // ---- fonts
  const SYS = /^(-apple-system|blinkmacsystemfont|system-ui|ui-sans-serif|segoe ui|segoe ui variable.*)$/;
  S.stack = (ff) => String(ff || "").split(",").map((x) => x.trim().replace(/^["']|["']$/g, "").toLowerCase()).filter(Boolean);
  S.primary = (ff) => { let f = S.stack(ff)[0] || ""; if (SYS.test(f)) f = "system-ui"; return f; };
  const MONO = /mono|courier|consolas|menlo|monaco|\bcode\b|inconsolata|vt323|terminal|typewriter|fixedsys/;
  const SERIF = /serif|garamond|caslon|baskerville|bodoni|didot|playfair|fraunces|newsreader|cormorant|\blora\b|merriweather|georgia|times|tiempos|canela|freight|recoleta|spectral|vollkorn|crimson|cardo|literata|gelasio|besley|alegreya|domine|bitter|zilla|slab|abril|gloock|prata|yeseva|rozha|editorial new|sectra|\bogg\b|reckless|ibarra|cambria|palatino|antiqua|charter|iowan|minion|sabon|perpetua|old standard|petrona|brygada|piazzolla|noe display|lusitana/;
  const SANS_FIRST = /^(inter|sf pro|sf ui|segoe|helvetica|roboto|geist|system-ui|arial)/;
  const DISPLAY = /display|bebas|anton|archivo black|league gothic|unbounded|\bsyne\b|clash|monument|druk|big shoulders|orbitron|audiowide|michroma|chakra petch|oxanium|righteous|bungee|monoton|press start|silkscreen|black ops|lobster|pacifico|rubik (mono|glitch|vinyl)|bowlby|alfa slab|dela gothic|krona|major mono|\bexo\b|rajdhani|teko|stalinist|wallpoet|six caps|zen dots|tomorrow|space age|ethnocentric/;
  const SANS = /sans|grotesk|grotesque|gothic|inter|roboto|helvetica|arial|geist|manrope|satoshi|poppins|montserrat|\blato\b|nunito|raleway|figtree|outfit|urbanist|\bsora\b|jakarta|switzer|neue|segoe|avenir|futura|gill|franklin|verdana|tahoma|trebuchet|karla|rubik|barlow|archivo|hanken|onest|mona|hubot|aeonik|apercu|circular|graphik|suisse|haas|akzidenz|univers|frutiger|myriad|calibri|ubuntu|cabin|heebo|assistant|mulish|jost|lexend|red hat|bricolage|schibsted|epilogue|space grotesk|dm sans|work sans|public sans/;
  S.klass = (ff) => {
    const st = S.stack(ff); const p = S.primary(ff);
    if (MONO.test(p)) return "mono";
    if (/sans/.test(p) || SANS_FIRST.test(p)) return "sans";
    if (SERIF.test(p)) return "serif";
    if (DISPLAY.test(p)) return "display";
    if (SANS.test(p)) return "sans";
    for (const g of st.slice(1).reverse()) {
      if (g === "serif") return "serif";
      if (g === "monospace" || g === "ui-monospace") return "mono";
      if (g === "sans-serif" || g === "system-ui" || g === "ui-sans-serif") return "sans";
      if (g === "cursive" || g === "fantasy") return "display";
    }
    if (p === "serif") return "serif"; if (p === "monospace") return "mono"; if (p === "sans-serif") return "sans";
    return "unknown";
  };
  const ICONFONT = /material icons|material symbols|font ?awesome|icomoon|glyphicons|bootstrap-icons|remixicon|ionicons|tabler-icons|boxicons|codicon|octicons|dashicons|lineicons|themify|phosphor|lucide/;

  // ---- what is on the page
  const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|META|LINK|HEAD|TITLE|BR|WBR)$/;
  S.collect = () => {
    const out = [];
    for (const el of document.body.querySelectorAll("*")) {
      if (out.length >= 9000) break;
      if (SKIP.test(el.tagName)) continue;
      if (el instanceof SVGElement && el.tagName.toLowerCase() !== "svg") continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const s = cs(el);
      if (s.visibility !== "visible") continue;
      out.push({ el, r, s, y: r.top + scrollY, x: r.left + scrollX });
    }
    return out;
  };
  S.ownText = (el) => clean([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(" "));
  S.radius = (s) => Math.max(px(s.borderTopLeftRadius), px(s.borderTopRightRadius), px(s.borderBottomLeftRadius), px(s.borderBottomRightRadius));
  S.bgUnder = (el) => {                                 // the first opaque fill behind an element
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = S.rgba(cs(e).backgroundColor); if (c && c[3] >= 0.5) return c; }
    return [255, 255, 255, 1];
  };
  S.borderSides = (s) => ["Top", "Right", "Bottom", "Left"].map((k) => { const w = px(s["border" + k + "Width"]); const c = S.rgba(s["border" + k + "Color"]); const st = s["border" + k + "Style"]; return { w: st === "none" || st === "hidden" ? 0 : w, c: c || [0, 0, 0, 0] }; });
  S.boxy = (e) => {
    const s = e.s;
    const bg = S.rgba(s.backgroundColor);
    const under = e.el.parentElement ? S.bgUnder(e.el.parentElement) : [255, 255, 255, 1];
    const fill = bg && bg[3] >= 0.3 && Math.abs(bg[0] - under[0]) + Math.abs(bg[1] - under[1]) + Math.abs(bg[2] - under[2]) > 8;
    const border = S.borderSides(s).filter((b) => b.w >= 0.5 && b.c[3] >= 0.15).length >= 3;
    const shadow = S.shadows(s.boxShadow).some((l) => !l.inset && l.c[3] > 0.02 && (l.blur > 0 || l.x || l.y || l.spread));
    const img = /gradient|url\(/.test(s.backgroundImage);
    return fill || border || shadow || img;
  };
  const CONTROL = /^(A|BUTTON|INPUT|SELECT|TEXTAREA|LABEL|IMG|VIDEO|CANVAS|SVG|svg|PICTURE|IFRAME|SUMMARY|OPTION)$/;
  S.isCard = (e, minW, minH) => !CONTROL.test(e.el.tagName) && e.r.width >= (minW || 120) && e.r.height >= (minH || 80) && e.r.width < innerWidth * 0.98 && S.radius(e.s) > 0 && S.boxy(e) &&
    (clean(e.el.innerText).length >= 8 || e.el.querySelector("img,svg,video,canvas,picture"));

  // ---- the scroll pass
  S.preScroll = () => {                                 // blocks that are hidden before any scroll
    const c = [];
    for (const el of document.body.querySelectorAll("*")) {
      if (SKIP.test(el.tagName) || el instanceof SVGElement) continue;
      const s = cs(el);
      if (s.display === "none" || parseFloat(s.opacity) >= 0.1) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height < 16) continue;
      if (clean(el.innerText).length < 12 && !el.querySelector("img,svg,picture,video,canvas")) continue;
      const sig = [s.transitionProperty, s.transitionDuration, s.animationName !== "none" ? s.animationName : "", s.transform === "none" ? "" : s.transform.replace(/[\d.-]+/g, "n")].join("|");
      c.push({ el, sig, seen: false });
    }
    S.cands = c;
    return c.length;
  };
  S.sampleScroll = () => {
    S.nstops++;
    if (S.cands) for (const c of S.cands) if (!c.seen && parseFloat(cs(c.el).opacity) >= 0.9 && S.effOpacity(c.el) >= 0.9) c.seen = true;
    const vw = innerWidth, vh = innerHeight;
    for (let gx = 0; gx < 8; gx++) for (let gy = 0; gy < 5; gy++) {
      const x = Math.round((gx + 0.5) * vw / 8), y = Math.round((gy + 0.5) * vh / 5);
      let key = null, at = null;
      for (const el of document.elementsFromPoint(x, y)) {
        const t = el.tagName;
        if (/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME)$/.test(t)) { key = "media"; break; }
        if (el instanceof SVGElement) { if (t.toLowerCase() === "svg") { const r = el.getBoundingClientRect(); if (r.width * r.height > vw * vh * 0.2) { key = "media"; break; } } continue; }
        const s = cs(el);
        if ((s.position === "fixed" || s.position === "sticky") && el.getBoundingClientRect().height < vh * 0.5) continue;
        const bi = s.backgroundImage;
        if (bi && bi !== "none" && /url\(/.test(bi) && !/gradient/.test(bi)) { key = "media"; break; }
        const c = S.rgba(s.backgroundColor);
        if (c && c[3] >= 0.5) { key = S.hex(c); at = el; break; }
        if (bi && /gradient/.test(bi)) { const st = S.stops(bi).filter((q) => q[3] >= 0.5); if (st.length) { key = S.hex(st[0]); at = el; break; } }
      }
      if (!key) { key = "#ffffff"; at = document.documentElement; }
      S.ground.set(key, (S.ground.get(key) || 0) + 1);
      if (S.nstops === 1) S.groundTop.set(key, (S.groundTop.get(key) || 0) + 1);
      if (at && !S.groundEl.has(key)) S.groundEl.set(key, at);
    }
    return true;
  };

  // ---- text blocks: text grouped by its nearest non-inline box
  S.blocks = () => {
    const map = new Map();
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = tw.nextNode())) {
      if (!n.nodeValue.trim()) continue;
      const p = n.parentElement;
      if (!p || p.closest("script,style,noscript,template,code,pre,kbd,samp,textarea,svg,[aria-hidden='true']")) continue;
      let b = p;
      while (b && b !== document.body && /^(inline|contents)$/.test(cs(b).display)) b = b.parentElement;
      if (!map.has(b)) map.set(b, []);
      map.get(b).push(n.nodeValue);
    }
    const out = [];
    for (const [b, parts] of map) {
      const r = b.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || cs(b).visibility !== "visible") continue;
      const text = clean(parts.join(""));
      if (!text) continue;
      const h = b.closest("h1,h2,h3,h4,h5,h6,[role='heading']");
      out.push({ el: b, text, heading: !!h, level: h ? (parseInt((h.tagName.match(/\d/) || [])[0], 10) || parseInt(h.getAttribute("aria-level"), 10) || 2) : 0,
        footer: !!b.closest("footer"), control: !!b.closest("a,button,[role='button']"), fs: px(cs(b).fontSize), y: r.top + scrollY });
    }
    out.sort((a, b) => a.y - b.y);
    return out;
  };

  // ---- the analysis at one size
  S.analyse = (o) => {
    const vw = innerWidth, vh = innerHeight, va = vw * vh, phone = vw < 600;
    const R = {}, info = {};
    const rule = (id) => (R[id] = R[id] || { count: 0, findings: [], hit: false });
    const short = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 3) + "..." : s; };
    const add = (id, el, evidence) => { const x = rule(id); x.count++; if (x.findings.length < 25) x.findings.push(S.f(el, evidence)); };
    const all = S.collect();
    const vis = all.filter((e) => e.s.display !== "none");
    const blocks = S.blocks();
    const textEls = [];
    for (const e of vis) { const t = S.ownText(e.el); if (t && !e.el.closest("script,style,svg,[aria-hidden='true']")) textEls.push(Object.assign({ t, fs: px(e.s.fontSize) }, e)); }
    const sheet = { rules: [], keyframes: [], blocked: 0 };
    const walk = (list) => { for (const r of list) { if (r instanceof CSSKeyframesRule) sheet.keyframes.push(r); else { if (r instanceof CSSStyleRule) sheet.rules.push(r); if (r.cssRules && r.cssRules.length) walk(r.cssRules); } } };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules); } catch (e) { sheet.blocked++; } }
    info.blockedSheets = sheet.blocked;
    const pseudos = [];
    for (const e of vis.slice(0, 5000)) for (const w of ["::before", "::after"]) {
      const s = cs(e.el, w); if (!s || s.content === "none" || s.content === "normal" || s.display === "none") continue;
      pseudos.push({ host: e, w, s });
    }

    // fonts: characters per family
    const fam = new Map(); let chars = 0;
    for (const e of textEls) {
      const f = S.primary(e.s.fontFamily); if (ICONFONT.test(f)) continue;
      if (S.effOpacity(e.el) < 0.05) continue;
      fam.set(f, (fam.get(f) || 0) + e.t.length); chars += e.t.length;
    }
    const fams = [...fam.entries()].sort((a, b) => b[1] - a[1]);
    const h1 = [...document.querySelectorAll("h1")].find((h) => { const r = h.getBoundingClientRect(); return r.width > 1 && r.height > 1 && cs(h).visibility === "visible"; }) ||
      textEls.filter((e) => e.y < vh * 1.2).sort((a, b) => b.fs - a.fs)[0]?.el || null;
    const h1s = h1 ? cs(h1) : null;
    const bodyEl = textEls.filter((e) => /^(P|LI|DD|TD|BLOCKQUOTE)$/.test(e.el.tagName) && e.t.length > 40).sort((a, b) => b.t.length - a.t.length)[0]?.el || null;
    const bodyFs = bodyEl ? px(cs(bodyEl).fontSize) : 16;
    info.fonts = { families: fams.filter(([, n]) => n >= 20 || n / Math.max(1, chars) >= 0.01).map(([f, n]) => ({ family: f, share: Math.round((n / Math.max(1, chars)) * 100) / 100 })),
      display: h1s ? { family: S.primary(h1s.fontFamily), stack: h1s.fontFamily, class: S.klass(h1s.fontFamily), size: px(h1s.fontSize), weight: h1s.fontWeight, style: h1s.fontStyle } : null,
      body: bodyEl ? { family: S.primary(cs(bodyEl).fontFamily), stack: cs(bodyEl).fontFamily, class: S.klass(cs(bodyEl).fontFamily), size: bodyFs } : (fams[0] ? { family: fams[0][0], class: "unknown", size: 16 } : null) };
    info.displayI = h1 ? S.reg(h1) : -1; info.bodyI = bodyEl ? S.reg(bodyEl) : -1;

    // ground
    const g = [...S.ground.entries()].filter(([k]) => k !== "media").sort((a, b) => b[1] - a[1]);
    const gTotal = [...S.ground.values()].reduce((s, n) => s + n, 0) || 1;
    const groundHex = g[0] ? g[0][0] : S.hex(S.bgUnder(document.body));
    const gc = S.rgba(groundHex), gl = S.lch(gc);
    info.ground = { hex: groundHex, L: Math.round(gl.L * 100) / 100, C: Math.round(gl.C * 1000) / 1000, H: Math.round(gl.H), share: g[0] ? Math.round((g[0][1] / gTotal) * 100) / 100 : 1,
      class: gl.L < 0.3 ? "dark" : gl.L > 0.82 && gl.C < 0.05 ? "light" : "coloured", media: Math.round(((S.ground.get("media") || 0) / gTotal) * 100) / 100,
      others: g.slice(1, 4).map(([k, n]) => k + " " + Math.round((n / gTotal) * 100) + "%") };

    // palette: saturated colours by weight (text by characters, fills by area, borders by length)
    const pal = new Map();
    const addCol = (c, w, why) => { if (!c || c[3] < 0.5 || w <= 0) return; const l = S.lch(c); if (l.C < 0.07) return; const k = S.hex(c); const p = pal.get(k) || { hex: k, w: 0, l, why: new Set() }; p.w += w; p.why.add(why); pal.set(k, p); };
    for (const e of textEls) { if (S.effOpacity(e.el) < 0.05) continue; const strong = e.el.closest("a,button,h1,h2,h3,[role='button']") ? 3 : 1; addCol(S.rgba(e.s.color), e.t.length * strong, "text"); }
    for (const e of vis) {
      const a = e.r.width * e.r.height; if (a > va * 0.6) continue;
      addCol(S.rgba(e.s.backgroundColor), Math.min(a, va * 0.1) / 2000, "fill");
      for (const b of S.borderSides(e.s)) if (b.w >= 1) addCol(b.c, (Math.max(e.r.width, e.r.height) * b.w) / 400, "border");
    }
    const palette = [...pal.values()].sort((a, b) => b.w - a.w);
    const satW = palette.reduce((s, p) => s + p.w, 0) || 1;
    const famW = new Map(); for (const p of palette) { const k = S.hueName(p.l.H); famW.set(k, (famW.get(k) || 0) + p.w); }
    info.accent = palette[0] ? { hex: palette[0].hex, H: Math.round(palette[0].l.H), C: Math.round(palette[0].l.C * 1000) / 1000, name: S.hueName(palette[0].l.H), share: Math.round((palette[0].w / satW) * 100) / 100,
      families: [...famW.entries()].filter(([, w]) => w / satW >= 0.01).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, w]) => k + " " + Math.round((w / satW) * 100) + "%") } : null;

    // T1 cream + serif + terracotta
    const cream = gl.L >= 0.88 && gl.C >= 0.005 && gl.C <= 0.06 && gl.H >= 60 && gl.H <= 105;
    const serifDisplay = info.fonts.display && info.fonts.display.class === "serif";
    const terra = palette.slice(0, 3).find((p) => p.l.C >= 0.08 && p.l.C <= 0.19 && p.l.H >= 28 && p.l.H <= 60 && p.l.L >= 0.42 && p.l.L <= 0.8);
    info.T1parts = { cream, serifDisplay, terracotta: terra ? terra.hex : null };
    if (cream && serifDisplay && terra) add("T1", h1, "ground " + groundHex + " (L " + gl.L.toFixed(2) + ", C " + gl.C.toFixed(3) + ", H " + Math.round(gl.H) + "), display " + info.fonts.display.family + " (serif), accent " + terra.hex + " (H " + Math.round(terra.l.H) + ")");

    // T2 near-black + one acid accent
    if (gl.L < 0.25 && palette.length) {
      const top = [...famW.entries()].sort((a, b) => b[1] - a[1])[0];
      const topCols = palette.filter((p) => S.hueName(p.l.H) === top[0]);
      const best = topCols[0];
      const green = best.l.H >= 115 && best.l.H < 165 && best.l.C >= 0.15, verm = best.l.H >= 15 && best.l.H < 45 && best.l.C >= 0.17;
      info.T2parts = { dark: true, accentFamily: top[0], share: Math.round((top[1] / satW) * 100) / 100, accent: best.hex };
      if ((green || verm) && top[1] / satW >= 0.7) add("T2", document.body, "ground " + groundHex + " (L " + gl.L.toFixed(2) + "), one accent " + best.hex + " (" + (green ? "acid green" : "vermilion") + ", H " + Math.round(best.l.H) + ", C " + best.l.C.toFixed(2) + ") holds " + Math.round((top[1] / satW) * 100) + "% of the saturated colour");
    }

    // T9 tinted near-black ground
    for (const [k, n] of [...S.ground.entries()]) {
      if (k === "media") continue;
      const c = S.rgba(k); const share = n / gTotal;
      if (Math.max(c[0], c[1], c[2]) <= 36 && Math.max(c[0], c[1], c[2]) > 0 && share >= 0.25) add("T9", S.groundEl.get(k) || document.body, "ground " + k + " covers " + Math.round(share * 100) + "% of the samples; black would be #000000");
    }
    { const c = S.rgba(cs(document.body).backgroundColor); if (c && c[3] >= 0.5 && Math.max(c[0], c[1], c[2]) <= 36 && Math.max(c[0], c[1], c[2]) > 0 && !rule("T9").count) add("T9", document.body, "body background " + S.hex(c)); }

    // boxes, cards, radius scale
    const boxes = vis.filter((e) => e.el !== document.body && e.r.width >= 24 && e.r.height >= 16 && S.boxy(e));
    const radii = new Map();
    for (const e of boxes) {
      const r = S.radius(e.s); let k;
      if (r === 0) k = "0"; else if (r >= Math.min(e.r.width, e.r.height) / 2 - 1) k = e.r.width > e.r.height * 1.3 ? "pill" : "round"; else k = String(Math.round(r));
      radii.set(k, (radii.get(k) || 0) + 1);
    }
    info.radii = [...radii.entries()].filter(([, n]) => n >= 2).sort((a, b) => { const v = (k) => (k === "pill" ? 1e6 : k === "round" ? 1e7 : +k); return v(a[0]) - v(b[0]); }).map(([k, n]) => k + "x" + n);
    const cards = vis.filter((e) => S.isCard(e));
    const cardSet = new Set(cards.map((e) => e.el));

    // T3 broadsheet
    {
      let hair = 0;
      for (const e of vis) for (const [k, b] of S.borderSides(e.s).entries()) if (b.w >= 0.5 && b.w <= 1.5 && b.c[3] >= 0.2 && ((k % 2 === 0 && e.r.width >= 80) || (k % 2 === 1 && e.r.height >= 40))) hair++;
      hair += vis.filter((e) => e.el.tagName === "HR").length;
      const zero = boxes.filter((e) => S.radius(e.s) === 0).length;
      const zshare = boxes.length ? zero / boxes.length : 0;
      let colsEl = vis.find((e) => e.s.columnCount !== "auto" && parseInt(e.s.columnCount, 10) >= 2 && clean(e.el.innerText).length >= 200);
      if (!colsEl) {
        const tb = blocks.filter((b) => b.text.length >= 120 && !b.heading);
        for (const b of tb) { const r = b.el.getBoundingClientRect(); const row = tb.filter((c) => { const q = c.el.getBoundingClientRect(); return Math.abs(q.top - r.top) <= 12 && (q.right <= r.left || q.left >= r.right || c === b); }); if (row.length >= 3) { colsEl = { el: b.el.parentElement }; break; } }
      }
      info.T3parts = { hairlines: hair, zeroRadiusShare: Math.round(zshare * 100) / 100, boxes: boxes.length, columns: !!colsEl };
      if (hair >= 10 && boxes.length >= 5 && zshare >= 0.9 && colsEl) add("T3", colsEl.el, hair + " hairline edges, " + Math.round(zshare * 100) + "% of " + boxes.length + " boxes square, dense text columns");
    }

    // sibling groups
    const groups = new Map();
    for (const e of vis) { const p = e.el.parentElement; if (!p) continue; if (!groups.has(p)) groups.set(p, []); groups.get(p).push(e); }

    // T4a card kit
    for (const [p, kids] of groups) {
      const cs3 = kids.filter((e) => cardSet.has(e.el));
      if (cs3.length < 3) continue;
      const by = new Map();
      for (const e of cs3) { const k = e.s.borderRadius + " | " + e.s.boxShadow; if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
      for (const [k, list] of by) if (list.length >= 3) add("T4a", p, list.length + " sibling cards share radius " + list[0].s.borderRadius + " and shadow " + short(list[0].s.boxShadow, 70));
    }
    // T4b washes, P15 paper, T5a purple gradients, P3 spotlight
    const gradHosts = [];
    for (const e of vis) if (/gradient/.test(e.s.backgroundImage)) gradHosts.push({ el: e.el, s: e.s, r: e.r });
    for (const p of pseudos) if (/gradient/.test(p.s.backgroundImage)) gradHosts.push({ el: p.host.el, s: p.s, r: { width: px(p.s.width) || p.host.r.width, height: px(p.s.height) || p.host.r.height }, pseudo: p.w });
    const BANDS = { violet: (h) => h >= 270 && h < 335, blue: (h) => h >= 215 && h < 270, pink: (h) => h >= 335 || h < 15 };
    for (const h of gradHosts) {
      const layers = S.splitTop(h.s.backgroundImage).filter((l) => /gradient\(/.test(l));
      const area = h.r.width * h.r.height;
      const sizes = (h.s.backgroundSize || "").match(/[\d.]+px/g) || [];
      const tiled = sizes.length && sizes.every((v) => parseFloat(v) <= 120);
      const repeating = layers.some((l) => /^repeating-/.test(l));
      if ((repeating || (tiled && layers.length >= 1)) && area >= va * 0.3) add("P15", h.el, (repeating ? "repeating gradient" : layers.length + " gradient layer(s) tiled at " + h.s.backgroundSize) + (h.pseudo ? " on " + h.pseudo : ""));
      for (const l of layers) {
        const st = S.stops(l);
        if (!S.multiColour(st)) continue;
        if (!repeating && !tiled && area >= va * 0.2 && !/text/.test(h.s.backgroundClip + h.s.webkitBackgroundClip)) add("T4b", h.el, "gradient wash over " + Math.round((area / va) * 100) + "% of a screen" + (h.pseudo ? " (" + h.pseudo + ")" : "") + ": " + short(l, 90));
        const sat = st.filter((c) => c[3] >= 0.15).map(S.lch).filter((q) => q.C >= 0.08);
        if (sat.length >= 2 && sat.some((q) => BANDS.violet(q.H)) && sat.every((q) => BANDS.violet(q.H) || BANDS.blue(q.H) || BANDS.pink(q.H)) && h.r.width >= 8 && h.r.height >= 8)
          add("T5a", h.el, "gradient stops at hue " + sat.map((q) => Math.round(q.H)).join(", ") + (h.pseudo ? " (" + h.pseudo + ")" : ""));
        if (/^radial/.test(l) && h.r.width >= 240 && h.r.height >= 160) {
          const vs = st.filter((c) => c[3] > 0.05).map(S.lch);
          if (st.some((c) => c[3] <= 0.05) && vs.length && vs.length <= 2 && vs.some((q) => q.C >= 0.06)) add("P3", h.el, "coloured radial spotlight fading to clear" + (h.pseudo ? " (" + h.pseudo + ")" : ""));
        }
      }
    }

    // T5b one face
    {
      const top = fams[0];
      if (top && chars > 200) {
        const share = top[1] / chars;
        const h1f = info.fonts.display ? info.fonts.display.family : "";
        if (share >= 0.9 && h1f === top[0] && /^(inter|inter var|inter variable|inter display|system-ui|roboto|helvetica|helvetica neue|arial|sans-serif)$/.test(top[0]))
          add("T5b", h1, top[0] + " carries " + Math.round(share * 100) + "% of " + chars + " visible characters, the h1 included");
      }
    }
    // T5c icon cards, P10 icon tiles
    const isIcon = (el) => { const t = el.tagName.toLowerCase(); const r = el.getBoundingClientRect(); if (r.width < 12 || r.height < 12 || r.width > 96 || r.height > 96) return false;
      return t === "svg" || t === "img" || t === "i" || /icon/i.test(el.getAttribute("class") || "") || /^(\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F){1,2}$/u.test(clean(el.textContent)); };
    const headingIn = (el) => el.querySelector("h2,h3,h4,h5") || [...el.querySelectorAll("strong,b,p,div,span")].find((x) => { const s = cs(x); return S.ownText(x).length && S.ownText(x).length <= 60 && px(s.fontSize) >= 17 && parseInt(s.fontWeight, 10) >= 600; });
    for (const [p, kids0] of groups) {
      const kids = kids0.filter((e) => e.s.position !== "absolute" && e.s.position !== "fixed");
      if (kids.length < 3 || kids.length > 4) continue;
      if (kids.some((e) => Math.abs(e.r.top - kids[0].r.top) > 4 || e.r.width < 160)) continue;
      const mw = kids.reduce((s, e) => s + e.r.width, 0) / kids.length;
      if (kids.some((e) => Math.abs(e.r.width - mw) > mw * 0.08)) continue;
      const ok = kids.every((e) => { const hd = headingIn(e.el); if (!hd) return false; const ht = hd.getBoundingClientRect().top; return [...e.el.querySelectorAll("*")].some((x) => x !== hd && !hd.contains(x) && isIcon(x) && x.getBoundingClientRect().bottom <= ht + 4); });
      if (ok) add("T5c", p, kids.length + " cards on one row, each an icon above a heading");
    }
    {
      const heads = vis.filter((e) => /^H[1-6]$/.test(e.el.tagName) || (S.ownText(e.el).length && S.ownText(e.el).length <= 60 && px(e.s.fontSize) >= 17 && parseInt(e.s.fontWeight, 10) >= 600));
      const tiles = [];
      for (const e of vis) {
        const w = e.r.width, h = e.r.height;
        if (w < 32 || h < 32 || w > 128 || h > 128 || w / h < 0.7 || w / h > 1.4) continue;
        const bg = S.rgba(e.s.backgroundColor);
        if (!((bg && bg[3] >= 0.05) || /gradient/.test(e.s.backgroundImage) || S.borderSides(e.s).some((b) => b.w >= 1 && b.c[3] > 0.1))) continue;
        const icon = e.el.querySelector("svg,img,i,[class*='icon']") || (/^(\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F){1,2}$/u.test(clean(e.el.textContent)) ? e.el : null);
        if (!icon) continue;
        if (icon !== e.el && icon.getBoundingClientRect().width >= w * 0.95) continue;
        const below = heads.find((hd) => hd.el !== e.el && !e.el.contains(hd.el) && hd.r.top >= e.r.bottom - 4 && hd.r.top - e.r.bottom <= 48 && hd.r.left < e.r.right + 200 && hd.r.right > e.r.left);
        if (below) tiles.push(e);
      }
      if (tiles.length >= 3) for (const e of tiles) add("P10", e.el, "icon tile " + Math.round(e.r.width) + "x" + Math.round(e.r.height) + " px above a heading");
    }
    // T5d emoji
    {
      const EMO = /(\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)/u;
      for (const e of textEls) {
        const t = e.t;
        if (/^(\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|\s|\u200d){1,6}$/u.test(t) && EMO.test(t)) add("T5d", e.el, "emoji as an icon: " + t);
        else if (EMO.test(t.slice(0, 3)) && e.el.closest("h1,h2,h3,h4,h5,h6,li,a,button,label,summary,th")) add("T5d", e.el, "text opens with an emoji: " + cut(t, 40));
      }
    }
    { const sig = ["T5a", "T5b", "T5c", "T5d"].filter((k) => R[k] && R[k].count); info.T5signals = sig; if (sig.length >= 2) add("T5", document.body, "signals " + sig.join(", ")); }

    // T6 eyebrows
    {
      const heads = vis.filter((e) => /^H[1-4]$/.test(e.el.tagName));
      const labels = textEls.filter((e) => e.t.length <= 56 && e.t.split(/\s+/).length <= 7);
      const used = new Set();
      for (const hd of heads) {
        const hfs = px(hd.s.fontSize);
        const lab = labels.find((l) => !used.has(l.el) && !hd.el.contains(l.el) && !l.el.contains(hd.el) && l.r.bottom <= hd.r.top + 2 && hd.r.top - l.r.bottom <= 40 && l.r.left < hd.r.right && l.r.right > hd.r.left && l.fs * 1.5 <= hfs);
        if (!lab) continue;
        const letters = lab.t.replace(/[^\p{L}]/gu, "");
        const caps = lab.s.textTransform === "uppercase" || (letters.length >= 3 && letters.replace(/[^\p{Lu}]/gu, "").length / letters.length >= 0.8);
        const track = px(lab.s.letterSpacing) / Math.max(1, lab.fs);
        const mono = S.klass(lab.s.fontFamily) === "mono";
        if (caps && (track >= 0.04 || mono)) { used.add(lab.el); add("T6", lab.el, "\"" + lab.t + "\" above " + hd.el.tagName.toLowerCase() + " \"" + cut(clean(hd.el.innerText), 40) + "\": capitals, tracking " + track.toFixed(2) + " em" + (mono ? ", mono" : "") + ", " + lab.fs + " px under " + hfs + " px"); }
      }
    }
    // T7 middle dots, T8 word-dash-fragment, T13 markers
    {
      const one = [];
      for (const b of blocks) {
        const n = (b.text.match(/\S\s*[·•∙⋅]\s*\S/g) || []).length;
        if (n >= 2) add("T7", b.el, n + " joiners: \"" + cut(b.text, 70) + "\""); else if (n === 1) one.push(b);
      }
      if (!rule("T7").count && one.length >= 3) for (const b of one) add("T7", b.el, "\"" + cut(b.text, 70) + "\"");
      const WD = /^\p{Lu}[\p{L}\p{N}&'.]*(?:\s\p{Lu}[\p{L}\p{N}&'.]*)?\s[—–-]\s\S/u, t8 = new Set();
      for (const x of blocks.map((b) => ({ el: b.el, t: b.text })).concat(textEls.map((e) => ({ el: e.el, t: e.t })))) {
        if (x.t.length > 80 || !WD.test(x.t) || t8.has(x.el) || [...t8].some((o) => o.contains(x.el) || x.el.contains(o))) continue;
        t8.add(x.el); add("T8", x.el, "\"" + x.t + "\"");
      }
      const marks = new Map();
      for (const e of textEls) { const m = /^\(?(0[1-9])(?:[.):\]]|\s*[\/—–·.|-]\s*\S.{0,40})?$/.exec(e.t); if (m && !marks.has(m[1])) marks.set(m[1], e.el); }
      for (const p of pseudos) { const c = p.s.content; const m = /^"\(?(0[1-9])[.)]?\s*"/.exec(c); if (m && !marks.has(m[1])) marks.set(m[1], p.host.el); else if (/decimal-leading-zero/.test(c) && !marks.has("css")) marks.set("css", p.host.el); }
      for (const e of vis) if (e.el.tagName === "OL" && e.s.listStyleType === "decimal-leading-zero" && e.el.children.length >= 3) marks.set("ol", e.el);
      if (marks.size >= 3 || marks.has("css") || marks.has("ol")) for (const [k, el] of marks) add("T13", el, k === "css" ? "CSS counter in decimal-leading-zero" : k === "ol" ? "list numbered 01, 02, 03" : "marker " + k);
    }
    // T10 mono small labels
    for (const e of textEls) {
      if (e.t.length > 40 || e.el.closest("code,pre,kbd,samp,textarea")) continue;
      if (!(e.fs <= 14 || e.fs <= bodyFs * 0.85)) continue;
      if (S.klass(e.s.fontFamily) === "mono") add("T10", e.el, "\"" + e.t + "\" in " + S.primary(e.s.fontFamily) + " at " + e.fs + " px");
    }
    // T11 arrows
    {
      const AR = /^\s*([→←↑↓↗↘↖↙⟶⟵➔➜➝➞➟➠›»]|->|<-)|([→←↑↓↗↘↖↙⟶⟵➔➜➝➞➟➠›»]|->|<-)\s*$/;
      for (const e of vis) {
        const el = e.el;
        if (!el.matches("a,button,[role='button'],input[type='submit'],input[type='button']")) continue;
        const t = clean(el.tagName === "INPUT" ? el.value : el.innerText);
        let hitT = t.length <= 60 && AR.test(t) && t.replace(/[→←↑↓↗↘↖↙⟶⟵➔➜➝➞➟➠›»<>-]/g, "").trim().length > 0;
        if (!hitT) for (const w of ["::before", "::after"]) { const c = cs(el, w).content; if (c && /[→←↑↓↗↘↖↙⟶⟵➔➜➝➞➟➠›»]|->/.test(c)) hitT = true; }
        if (hitT) add("T11", el, "\"" + cut(t, 50) + "\"");
      }
    }
    // T12 one word apart
    for (const h of document.querySelectorAll("h1,h2,h3")) {
      const hr = h.getBoundingClientRect(); if (hr.width < 1) continue;
      const hs = cs(h), ht = clean(h.innerText); if (!ht) continue;
      for (const c of h.querySelectorAll("*")) {
        if (c.closest("a") && clean(c.closest("a").innerText).length >= ht.length * 0.6) continue;
        const ct = clean(c.innerText); if (!ct || ct.length >= ht.length * 0.6) continue;
        const s = cs(c); if (!/^inline/.test(s.display)) continue;
        const a = S.rgba(s.color), b = S.rgba(hs.color);
        const why = [];
        if (a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 40) why.push("colour " + S.hex(a));
        if (/gradient/.test(s.backgroundImage) && /text/.test(s.backgroundClip + s.webkitBackgroundClip)) why.push("gradient text");
        if (s.fontStyle !== hs.fontStyle) why.push(s.fontStyle);
        if (Math.abs(parseInt(s.fontWeight, 10) - parseInt(hs.fontWeight, 10)) >= 200) why.push("weight " + s.fontWeight);
        if (S.primary(s.fontFamily) !== S.primary(hs.fontFamily)) why.push("face " + S.primary(s.fontFamily));
        if (why.length) { add("T12", c, "\"" + cut(ct, 30) + "\" in \"" + cut(ht, 60) + "\": " + why.join(", ")); break; }
      }
    }
    // T14 big number, stat strip
    {
      const NUM = /^[~<>≈+−-]?\s?[$€£¥]?\d[\d,.]*\s?(%|\+|x|×|k|K|m|M|B|bn|ms|s|h|yrs?|years?)?\+?$/;
      const nums = textEls.filter((e) => NUM.test(e.t) && S.effOpacity(e.el) > 0.05);
      for (const e of nums) {
        if (e.y > vh || e.fs < (phone ? 40 : 56)) continue;
        const dist = (l) => Math.hypot(Math.max(0, l.r.left - e.r.right, e.r.left - l.r.right), Math.max(0, l.r.top - e.r.bottom, e.r.top - l.r.bottom));
        const lab = textEls.filter((l) => l !== e && !NUM.test(l.t) && l.fs <= e.fs * 0.4 && dist(l) <= 60).sort((a, b) => dist(a) - dist(b))[0];
        if (lab) add("T14a", e.el, "\"" + e.t + "\" at " + e.fs + " px with the label \"" + cut(lab.t, 40) + "\" at " + lab.fs + " px");
      }
      for (const [p, kids] of groups) {
        if (kids.length < 3) continue;
        const stat = kids.filter((k) => k.y < vh * 1.5 && nums.some((n) => k.el.contains(n.el) && n.fs >= 28 && n.fs >= bodyFs * 1.6) && clean(k.el.innerText).replace(/[\d,.%+$€£x×kKmMB~<>-]/g, "").trim().length >= 3);
        if (stat.length >= 3 && stat.every((k) => Math.abs(k.r.top - stat[0].r.top) <= 8)) add("T14b", p, stat.length + " stats on one row: " + stat.map((k) => cut(clean(k.el.innerText), 24)).join(" / "));
      }
    }
    // T15a reveals
    if (S.cands) {
      const by = new Map();
      for (const c of S.cands) if (c.seen) { if (!by.has(c.sig)) by.set(c.sig, []); by.get(c.sig).push(c.el); }
      info.reveals = { hiddenAtLoad: S.cands.length, revealed: S.cands.filter((c) => c.seen).length };
      for (const [sig, els] of by) {
        const top = els.filter((el) => !els.some((o) => o !== el && o.contains(el)));
        if (top.length >= 4) for (const el of top.slice(0, 6)) add("T15a", el, top.length + " blocks share one entrance (" + short(sig.replace(/\|+$/, ""), 80) + ")");
      }
    }
    // T15b hover lift on similar siblings; P5 bounce; P7 marquee keyframes
    {
      const hov = [];
      for (const r of sheet.rules) {
        const st = r.style; if (!/:hover/.test(r.selectorText)) continue;
        if (!(st.transform || st.translate || st.scale || st.boxShadow || st.top || st.marginTop || st.rotate)) continue;
        for (const part of S.splitTop(r.selectorText)) {
          const i = part.indexOf(":hover"); if (i < 0) continue;
          const rest = part.slice(i + 6); const end = rest.search(/[\s>+~]/);
          const subj = (part.slice(0, i) + (end < 0 ? rest : rest.slice(0, end))).trim();
          if (subj && !/[\s>+~]$/.test(subj)) hov.push(subj.replace(/:hover/g, ""));
        }
      }
      const matches = (el) => hov.some((q) => { try { return el.matches(q); } catch (e) { return false; } });
      for (const [p, kids] of groups) {
        const big = kids.filter((e) => e.r.width >= 120 && e.r.height >= 80);
        if (big.length < 3) continue;
        const sigOf = (e) => e.el.tagName + "." + [...e.el.classList].sort().join(".");
        const by = new Map(); for (const e of big) { const k = sigOf(e); if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
        for (const [k, list] of by) if (list.length >= 3 && list.every((e) => matches(e.el))) add("T15b", p, list.length + " siblings (" + k.toLowerCase() + ") all lift on hover");
      }
      const bez = /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/g;
      const seenB = new Set();
      for (const r of sheet.rules) {
        const st = r.style;
        const txt = [st.transition, st.transitionTimingFunction, st.animation, st.animationTimingFunction].join(" ");
        let m; bez.lastIndex = 0;
        while ((m = bez.exec(txt))) {
          const y1 = +m[2], y2 = +m[4];
          if ((y1 < -0.1 || y1 > 1.1 || y2 < -0.1 || y2 > 1.1) && !seenB.has(r.selectorText)) {
            seenB.add(r.selectorText);
            let el = null; try { el = document.querySelector(r.selectorText.replace(/:(hover|focus-visible|focus-within|focus|active|visited)/g, "")); } catch (e) {}
            add("P5", el, r.selectorText + " uses " + m[0]);
          }
        }
      }
      const bounceNames = new Set(sheet.keyframes.filter((k) => /bounce|elastic|wobble|jiggle|spring/i.test(k.name)).map((k) => k.name));
      const slide = new Set();
      for (const k of sheet.keyframes) for (const f of k.cssRules) { const t = f.style.transform || ""; const m = /translate(?:X|3d)?\(\s*(-?[\d.]+)%/.exec(t); if (m && Math.abs(+m[1]) >= 25) slide.add(k.name); }
      for (const e of vis) {
        const names = e.s.animationName.split(",").map((x) => x.trim());
        for (const n of names) { if (bounceNames.has(n)) add("P5", e.el, "animation \"" + n + "\""); }
        if (/infinite/.test(e.s.animationIterationCount) && names.some((n) => slide.has(n))) add("P7", e.el, "endless sideways animation \"" + names.join(", ") + "\"");
        if (e.el.tagName === "MARQUEE") add("P7", e.el, "<marquee>");
      }
    }
    // T16a card in card
    for (const c of cards) {
      const inner = cards.find((d) => d.el !== c.el && c.el.contains(d.el) && d.r.height >= 60 && !(d.r.width >= c.r.width * 0.9 && d.r.height >= c.r.height * 0.9));
      if (inner) add("T16a", c.el, "holds the card " + S.sel(inner.el).split(" > ").slice(-2).join(" > "));
    }
    // T16b drawn chrome, T16c status dots
    {
      const CHROMECLS = /(^|[-_\s])(browser|window-?bar|mac-?(bar|dots|window|buttons)|traffic-?lights?|title-?bar|url-?bar|address-?bar|chrome-?bar|device-?frame|phone-?frame|mockup|notch|terminal-?(bar|chrome|dots|header))([-_\s]|$)/i;
      const done = new Set();
      for (const e of vis) {
        const n = (e.el.getAttribute("class") || "") + " " + (e.el.id || "");
        if (!CHROMECLS.test(n)) continue;
        let up = false; for (let p = e.el.parentElement; p; p = p.parentElement) if (done.has(p)) { up = true; break; }
        if (!up) { add("T16b", e.el, "class or id \"" + clean(n) + "\""); done.add(e.el); }
      }
      const dotLike = (e) => { const w = e.r.width, h = e.r.height; return w >= 4 && w <= 16 && Math.abs(w - h) <= 2 && S.radius(e.s) >= w * 0.4 && !clean(e.el.textContent) && (() => { const c = S.rgba(e.s.backgroundColor); return c && c[3] >= 0.5; })(); };
      const trio = new Set();
      for (const [p, kids] of groups) {
        const d = kids.filter(dotLike);
        for (let i = 0; i + 2 < d.length; i++) {
          const a = d[i], b = d[i + 1], c = d[i + 2];
          if (Math.abs(a.r.top - b.r.top) <= 2 && Math.abs(b.r.top - c.r.top) <= 2 && b.r.left - a.r.right <= 16 && c.r.left - b.r.right <= 16 && b.r.left > a.r.left && c.r.left > b.r.left && Math.abs(a.r.width - c.r.width) <= 2) {
            [a, b, c].forEach((x) => trio.add(x.el));
            if (!done.has(p)) { add("T16b", p, "three dots in a row (" + [a, b, c].map((x) => S.hex(S.rgba(x.s.backgroundColor))).join(" ") + ")"); done.add(p); }
          }
        }
      }
      const statics = [];
      for (const e of vis) {
        if (trio.has(e.el) || e.el.closest("a,button,[role='button'],[role='tab']") || !dotLike(e)) continue;
        const l = S.lch(S.rgba(e.s.backgroundColor)); if (l.C < 0.06) continue;
        if (/infinite/.test(e.s.animationIterationCount) && e.s.animationName !== "none") add("T16c", e.el, "a " + Math.round(e.r.width) + " px " + S.hueName(l.H) + " dot that pulses forever (" + e.s.animationName + ")");
        else statics.push(e);
      }
      for (const p of pseudos) {
        const s = p.s, w = px(s.width), h = px(s.height);
        if (w < 4 || w > 16 || Math.abs(w - h) > 2 || px(s.borderTopLeftRadius) < w * 0.4 && !/%/.test(s.borderTopLeftRadius)) continue;
        if (p.host.el.closest("a,button,[role='button'],li")) continue;
        const c = S.rgba(s.backgroundColor); if (!c || c[3] < 0.5) continue; const l = S.lch(c); if (l.C < 0.06) continue;
        if (/infinite/.test(s.animationIterationCount) && s.animationName !== "none") add("T16c", p.host.el, p.w + " dot that pulses forever (" + s.animationName + ")"); else statics.push(p.host);
      }
      if (statics.length >= 3) for (const e of statics.slice(0, 6)) add("T16c", e.el, "one of " + statics.length + " coloured status dots");
    }

    // P1 gradient text, P2 side stripes, P3 glow/orb, P4 glass, P6 cursor, P9 italic serif, P11 pills, P12 thin border + wide shadow, P17 hard shadow
    const thinWide = new Set(), hard = [];
    // a blink: keyframes that change opacity or visibility and nothing that moves or resizes (Impeccable's blinking-cursor)
    const blinks = new Set(sheet.keyframes.filter((k) => [...k.cssRules].some((f) => f.style.opacity !== "" || f.style.visibility !== "") &&
      ![...k.cssRules].some((f) => f.style.transform || f.style.translate || f.style.scale || f.style.height || f.style.width)).map((k) => k.name));
    for (const e of vis) {
      const s = e.s;
      if (/text/.test(s.backgroundClip + " " + s.webkitBackgroundClip) && /gradient/.test(s.backgroundImage) && S.multiColour(S.stops(s.backgroundImage))) add("P1", e.el, "\"" + cut(clean(e.el.innerText), 40) + "\" painted with " + short(s.backgroundImage, 70));
      const sides = S.borderSides(s);
      for (const k of [1, 3]) {
        const b = sides[k], o = sides.filter((x, j) => j !== k);
        if (b.w >= 3 && b.c[3] >= 0.5 && S.lch(b.c).C >= 0.04 && o.every((x) => x.w <= 1) && e.r.height >= 32 && clean(e.el.innerText).length >= 8) add("P2", e.el, (k === 1 ? "right" : "left") + " border " + b.w + " px " + S.hex(b.c));
      }
      const sh = S.shadows(s.boxShadow).concat(S.shadows(s.textShadow));
      for (const l of sh) if (!l.inset && Math.abs(l.x) <= 2 && Math.abs(l.y) <= 2 && l.blur >= 16 && l.c[3] >= 0.2 && S.lch(l.c).C >= 0.08) { add("P3", e.el, "zero-offset " + S.hueName(S.lch(l.c).H) + " glow " + S.hex(l.c) + " blurred " + l.blur + " px"); break; }
      const fb = /blur\(\s*([\d.]+)px/.exec(s.filter); if (fb && +fb[1] >= 40 && (s.position === "absolute" || s.position === "fixed")) add("P3", e.el, "blurred orb (filter " + s.filter + ")");
      const bf = s.backdropFilter || s.webkitBackdropFilter || "";
      if (/blur\(/.test(bf)) { const bg = S.rgba(s.backgroundColor); if (bg && bg[3] < 0.95) add("P4", e.el, "backdrop-filter " + bf + " over " + s.backgroundColor); }
      if (/infinite/.test(s.animationIterationCount) && s.animationName.split(",").some((n) => blinks.has(n.trim()))) {
        const t = clean(e.el.textContent), w = e.r.width, h = e.r.height;
        if (/^[_|▌▍▎▏█▮❙❚｜]$/.test(t) || (!t && ((w >= 1 && w <= 6 && h >= 8 && h <= 48) || (h >= 1 && h <= 6 && w >= 4 && w <= 24)) && S.radius(s) < Math.min(w, h) * 0.4)) add("P6", e.el, "blinking " + (t ? "\"" + t + "\"" : Math.round(w) + "x" + Math.round(h) + " px bar") + " (" + s.animationName + ")");
      }
      if (/^H[12]$/.test(e.el.tagName) && px(s.fontSize) >= 48 && /italic|oblique/.test(s.fontStyle) && S.klass(s.fontFamily) === "serif") add("P9", e.el, S.primary(s.fontFamily) + " italic at " + px(s.fontSize) + " px");
      if (!CONTROL.test(e.el.tagName) && !e.el.closest("a,button,label") && e.r.height >= 16 && e.r.height <= 48 && e.r.width > e.r.height * 1.5 && S.radius(s) >= e.r.height / 2 - 1 && S.boxy(e) && clean(e.el.innerText).length && clean(e.el.innerText).length <= 30) rule("P11").pills = (rule("P11").pills || []).concat([e]);
      const thin = sides.filter((b) => b.w > 0 && b.w <= 1.5 && b.c[3] >= 0.15).length >= 2;
      if (thin && S.shadows(s.boxShadow).some((l) => !l.inset && l.blur >= 24 && l.c[3] >= 0.06)) thinWide.add(e.el);
      if (S.shadows(s.boxShadow).some((l) => !l.inset && l.blur === 0 && l.spread >= 0 && Math.max(Math.abs(l.x), Math.abs(l.y)) >= 4 && l.c[3] > 0.1)) hard.push(e);
    }
    for (const p of pseudos) {
      const fb = /blur\(\s*([\d.]+)px/.exec(p.s.filter);
      if (fb && +fb[1] >= 40 && (p.s.position === "absolute" || p.s.position === "fixed")) add("P3", p.host.el, "blurred orb on " + p.w + " (filter " + p.s.filter + ")");
    }
    { const pl = (R.P11 && R.P11.pills) || []; if (R.P11) delete R.P11; if (pl.length >= 5) for (const e of pl) add("P11", e.el, "pill \"" + cut(clean(e.el.innerText), 24) + "\" " + Math.round(e.r.height) + " px tall"); }
    for (const [p, kids] of groups) { const t = kids.filter((e) => thinWide.has(e.el)); if (t.length >= 3) add("P12", p, t.length + " siblings with a hairline border and a shadow blurred " + Math.max(...S.shadows(t[0].s.boxShadow).map((l) => l.blur)) + " px"); }
    if (hard.length >= 3) for (const e of hard.slice(0, 8)) add("P17", e.el, "shadow " + short(e.s.boxShadow, 60));
    // P8 overused faces
    {
      const OVER = /^(inter|roboto|open sans|lato|montserrat|arial|helvetica|fraunces|instrument sans|instrument serif|geist|geist sans|geist mono|mona sans|plus jakarta sans|space grotesk|recoleta)$/;
      const norm = (f) => f.replace(/[\s_-]+/g, " ").replace(/ (var|variable)$/, "").trim();
      const seen = new Set();
      if (info.fonts.display && OVER.test(norm(info.fonts.display.family))) { add("P8", h1, "display face " + info.fonts.display.family); seen.add(norm(info.fonts.display.family)); }
      if (fams[0] && OVER.test(norm(fams[0][0])) && !seen.has(norm(fams[0][0])) && textEls.length >= 20) add("P8", bodyEl || document.body, "most characters (" + Math.round((fams[0][1] / chars) * 100) + "%) are in " + fams[0][0]);
    }
    // P13 placeholder media
    {
      const PH = /(placehold\.co|placeholder\.com|via\.placeholder|dummyimage\.com|source\.unsplash\.com\/random|picsum\.photos|pravatar\.cc|dicebear\.com|randomuser\.me|ui-avatars\.com|thispersondoesnotexist\.com|placekitten|loremflickr)/i;
      for (const el of document.querySelectorAll("img,source,video,image,[style*='url(']")) {
        const u = [el.getAttribute("src"), el.getAttribute("srcset"), el.getAttribute("poster"), el.getAttribute("href"), el.getAttribute("style")].filter(Boolean).join(" ");
        const m = PH.exec(u); if (m) add("P13", el.closest("picture") || el, "placeholder source " + m[1]);
      }
      for (const e of vis) { const m = PH.exec(e.s.backgroundImage); if (m) add("P13", e.el, "background from " + m[1]); }
    }
    // P14 default palette
    {
      const VIOLET = new Set(["#6366f1", "#8b5cf6", "#7c3aed", "#a855f7", "#9333ea", "#6d28d9", "#667eea", "#764ba2", "#7e22ce"]);
      const TW = new Set(["#0f172a", "#1e293b", "#3b82f6", "#f8fafc", "#64748b"]);
      const found = new Map();
      const look = (c, el, why) => { if (!c || c[3] < 0.5) return; const k = S.hex(c); if ((VIOLET.has(k) || TW.has(k)) && !found.has(k)) found.set(k, { el, why }); };
      for (const e of vis) { look(S.rgba(e.s.color), e.el, "text"); look(S.rgba(e.s.backgroundColor), e.el, "fill"); for (const b of S.borderSides(e.s)) if (b.w >= 1) look(b.c, e.el, "border"); for (const c of S.stops(e.s.backgroundImage)) look(c, e.el, "gradient"); }
      const v = [...found.keys()].filter((k) => VIOLET.has(k));
      if (v.length || found.size >= 3) for (const [k, x] of found) add("P14", x.el, k + " (" + x.why + ")");
    }
    // P16 primitive SVG
    for (const svg of document.querySelectorAll("svg")) {
      const r = svg.getBoundingClientRect(); if (r.width < 200 || r.height < 200) continue;
      if (svg.querySelectorAll("text").length > 2 || svg.querySelector("pattern")) continue;
      const nm = [svg.id, svg.getAttribute("class"), svg.getAttribute("aria-label"), svg.closest("[class]")?.getAttribute("class")].join(" ");
      if (/chart|graph|map|logo|diagram|plot/i.test(nm)) continue;
      const prim = svg.querySelectorAll("rect,circle,ellipse,line,polygon,polyline");
      const fills = new Set([...svg.querySelectorAll("rect,circle,ellipse,polygon,path,polyline")].map((x) => cs(x).fill).filter((f) => f && f !== "none"));
      if (prim.length >= 8 && fills.size >= 3) add("P16", svg, prim.length + " primitive shapes in " + fills.size + " fills, " + Math.round(r.width) + "x" + Math.round(r.height) + " px");
    }

    // hits
    const MIN = { T4b: 2, T6: 2, T7: 1, T8: 2, T10: 2, P2: 2, P4: 2, P11: 5 };
    for (const [id, x] of Object.entries(R)) x.hit = x.count >= (MIN[id] || 1);

    // fingerprint: hero posture and skeleton
    const kidsOf = (el) => [...el.children].filter((c) => { if (SKIP.test(c.tagName)) return false; const s = cs(c); if (s.display === "none" || s.visibility !== "visible") return false; const r = c.getBoundingClientRect(); return r.width >= 1 && r.height >= 1; });
    const H = (el) => el.getBoundingClientRect().height;
    const flowKids = (el) => kidsOf(el).filter((c) => !/^(absolute|fixed)$/.test(cs(c).position));
    const SECT = /^(SECTION|ARTICLE|HEADER|FOOTER|NAV|ASIDE)$/;
    const stacked = (k) => { for (let i = 1; i < k.length; i++) if (k[i].getBoundingClientRect().top < k[i - 1].getBoundingClientRect().bottom - 4) return false; return true; };
    let list = kidsOf(document.body);
    for (let pass = 0; pass < 6; pass++) {
      let changed = false; const next = [];
      for (const el of list) {
        const k = flowKids(el), h = H(el), big = k.filter((c) => H(c) >= 60);
        const wrapper = k.length === 1 && H(k[0]) >= 0.7 * h && h > 300 && !(SECT.test(el.tagName) && !SECT.test(k[0].tagName));
        const container = k.length >= 2 && stacked(k) && big.length >= 2 && (el.tagName === "MAIN" || (!SECT.test(el.tagName) && h >= 1.3 * vh) || (SECT.test(el.tagName) && k.filter((c) => SECT.test(c.tagName)).length >= 2) || h >= 2.5 * vh);
        if (wrapper || container) { next.push(...k); changed = true; } else next.push(el);
      }
      list = next; if (!changed) break;
    }
    list = list.filter((el) => { const s = cs(el), r = el.getBoundingClientRect(); if (r.height < 40 || r.right <= 0 || r.left >= vw || el.closest("[aria-hidden='true'],[inert]") || S.effOpacity(el) < 0.05) return false; if (s.position === "fixed" || s.position === "absolute") return (/^(HEADER|NAV)$/.test(el.tagName) || !!el.querySelector("nav")) && r.top + scrollY < 10 && r.height < vh * 0.5; return true; })
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    const colsOf = (root) => {
      const W = root.getBoundingClientRect().width; const q = [[root, 0]];
      while (q.length) {
        const [el, d] = q.shift(); if (d > 7) continue;
        const k = flowKids(el).filter((c) => { const r = c.getBoundingClientRect(); return r.width >= 0.12 * W && r.height >= 60; });
        const rows = [];
        for (const c of k.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)) { const t = c.getBoundingClientRect().top; const row = rows.find((rw) => Math.abs(rw.t - t) <= 16); if (row) row.items.push(c); else rows.push({ t, items: [c] }); }
        let best = null;
        for (const rw of rows) { const it = rw.items.map((c) => c.getBoundingClientRect()).sort((a, b) => a.left - b.left); let n = 0, edge = -1e9; for (const r of it) if (r.left >= edge - 2) { n++; edge = r.right; } if (n >= 2 && (!best || n > best.n)) best = { n, rows: rows.length }; }
        if (best) return { cols: Math.min(best.n, 6), items: k.length, el };
        for (const c of kidsOf(el)) q.push([c, d + 1]);
      }
      return { cols: 1, items: 0, el: null };
    };
    const mediaShare = (root) => { const R0 = root.getBoundingClientRect(); const A0 = R0.width * R0.height || 1; let a = 0; for (const m of root.querySelectorAll("img,video,canvas,picture,svg,iframe")) { const r = m.getBoundingClientRect(); if (r.width >= 100 && r.height >= 100) a += r.width * r.height; } return Math.min(1, a / A0); };
    const h1Sec = h1 ? list.find((s) => s.contains(h1)) : null;
    let heroIdx = -1;
    const sections = list.map((el, i) => {
      const r = el.getBoundingClientRect(), co = colsOf(el), ms = mediaShare(el), tx = clean(el.innerText).length;
      const navish = (/^(HEADER|NAV)$/.test(el.tagName) || el.querySelector("nav")) && r.height < 200 && i === 0;
      const foot = el.tagName === "FOOTER" || (i === list.length - 1 && !!el.querySelector("footer") && r.height < 1.5 * vh);
      if (heroIdx < 0 && !navish && !foot && r.top + scrollY < vh * 0.5) heroIdx = i;
      let type;
      if (navish) type = "nav"; else if (foot) type = "footer";
      else if (ms >= 0.55) type = "media" + (co.cols > 1 ? co.cols : "");
      else if (co.cols >= 3) type = "grid" + co.cols;
      else if (co.cols === 2 && co.items >= 4) type = "grid2";
      else if (co.cols === 2) type = "split";
      else {
        let lst = false;
        for (const c of el.querySelectorAll("*")) { const k = flowKids(c).filter((x) => H(x) >= 40); if (k.length >= 3 && stacked(k) && new Set(k.map((x) => x.tagName + x.className)).size === 1) { lst = true; break; } }
        type = lst ? "list" : tx >= 400 ? "text" : "band";
      }
      return { el, type, cols: co.cols, top: Math.round(r.top + scrollY), height: Math.round(r.height), media: Math.round(ms * 100) / 100, chars: tx };
    });
    if (heroIdx < 0 && h1Sec) heroIdx = list.indexOf(h1Sec);
    let posture = "left-led", heroWhy = "";
    if (heroIdx >= 0 && sections[heroIdx]) {
      const hs = sections[heroIdx];
      const lead = h1 && hs.el.contains(h1) ? h1 : (textEls.filter((e) => hs.el.contains(e.el) && e.y < vh).sort((a, b) => b.fs - a.fs)[0] || {}).el || null;
      const leadS = lead ? cs(lead) : null;
      const big = [...document.querySelectorAll("img,video,canvas,picture,svg")].concat(vis.filter((e) => /url\(/.test(e.s.backgroundImage)).map((e) => e.el))
        .find((m) => { const r = m.getBoundingClientRect(); return r.width >= vw * 0.9 && Math.min(r.bottom, vh) - Math.max(r.top, 0) >= vh * 0.6; });
      const text = lead ? (() => { const rg = document.createRange(); rg.selectNodeContents(lead); const rs = [...rg.getClientRects()].filter((q) => q.width > 2); if (!rs.length) return null; return { l: Math.min(...rs.map((q) => q.left)), r: Math.max(...rs.map((q) => q.right)) }; })() : null;
      let splitBeside = null;                            // a tall column beside the h1's own column
      if (lead) for (let a0 = lead; a0 && a0 !== hs.el.parentElement && !splitBeside; a0 = a0.parentElement) {
        const p0 = a0.parentElement; if (!p0) break;
        const ra = a0.getBoundingClientRect();
        for (const sib of flowKids(p0)) {
          if (sib === a0) continue;
          const rs = sib.getBoundingClientRect();
          const side = rs.left >= ra.right - 2 || rs.right <= ra.left + 2;
          const vover = Math.min(ra.bottom, rs.bottom) - Math.max(ra.top, rs.top);
          if (side && vover >= 0.5 * Math.min(ra.height, rs.height) && rs.width >= vw * 0.2 && rs.height >= 100) { splitBeside = Math.round(rs.width) + " px"; break; }
        }
      }
      if (big) { posture = "full-bleed"; heroWhy = big.tagName.toLowerCase() + " covers the first screen"; }
      else if (splitBeside) { posture = "split"; heroWhy = "the headline's column has a " + splitBeside + " column beside it"; }
      else if (text && Math.abs((text.l + text.r) / 2 - vw / 2) < vw * 0.05 && (leadS.textAlign === "center" || text.r - text.l < vw * 0.6)) { posture = "centred"; heroWhy = "the headline's lines centre on the screen"; }
      else if (text && (text.l + text.r) / 2 > vw * 0.6) { posture = "asymmetric"; heroWhy = "the headline sits right of centre"; }
      else heroWhy = "the headline starts at the left";
      hs.type = "hero:" + posture;
    }
    info.hero = { posture, why: heroWhy };
    info.sections = sections.map((s) => ({ type: s.type, cols: s.cols, top: s.top, height: s.height, media: s.media, chars: s.chars, selector: S.sel(s.el) }));
    info.skeleton = sections.map((s) => s.type).join(" > ");

    const out = { rules: R, info };
    if (o && o.copy) out.blocks = blocks.map((b) => ({ i: S.reg(b.el), selector: S.sel(b.el), text: b.text, heading: b.heading, level: b.level, footer: b.footer, control: b.control, fs: b.fs }));
    if (o && o.copy) { out.title = document.title || ""; const m = document.querySelector("meta[name='description']"); out.meta = m ? m.getAttribute("content") || "" : ""; }
    return out;
  };
  return true;
}

// ------------------------------------------------------------------ copy tells (Node side, on the page's text blocks)
const W = (list) => new RegExp("\\b(" + list.join("|") + ")\\b", "gi");
const C1_RE = [
  /\bstraightforward(ly)?\b/gi, /\bnavigat(e|es|ed|ing)\b/gi, /\blandscapes?\b/gi, /\brealms?\b/gi, /\bdelv(e|es|ed|ing)\b/gi, /\bdiv(e|es|ing) (in|into)\b/gi, /\bdeep[- ]dives?\b/gi,
  /\bgenuinely\b/gi, /\bhonestly\b/gi, /\bunlock(s|ing)? (the |your |their |its |our )?(full )?potential\b/gi, /\bcutting[- ]edge\b/gi, /\bholistic(ally)?\b/gi, /\bsynerg(y|ies|istic)\b/gi, /\bforefront\b/gi,
  /\bin today'?s (rapidly |fast[- ]|ever[- ])?(evolving|changing|moving|paced|digital)/gi, /\bin the fast[- ]moving world of\b/gi,
];
const C2_WORDS = ["tapestry", "testament to", "embark(s|ed|ing)?", "beacon", "multifaceted", "paradigm", "myriad", "plethora", "meticulous(ly)?", "intricate", "interplay", "garner(s|ed)?",
  "elevat(e|es|ed|ing)", "unlock(s|ed|ing)?", "unleash(es|ed|ing)?", "empower(s|ed|ing|ment)?", "harness(es|ed|ing)?", "supercharg(e|ed|es|ing)", "turbocharg(e|ed|es)", "seamless(ly)?", "effortless(ly)?",
  "revolutionary", "revolutioni[sz](e|es|ed|ing)", "transformative", "next-level", "world-class", "best-in-class", "game[- ]chang(er|ers|ing)", "state-of-the-art", "bespoke", "leverag(e|es|ed|ing)",
  "reimagin(e|ed|es|ing)", "next-gen(eration)?", "powerful", "robust", "nestled", "boasts", "unparalleled", "unrivall?ed", "industry-leading", "mission-critical", "future-proof(ed)?",
  "streamlin(e|es|ed|ing)", "enterprise-grade", "journeys?", "in the [a-z]+ space", "pivotal", "crucial", "plays an? (key|vital|crucial|pivotal|central) role", "where [a-z]+ meets [a-z]+"];
const C2_RE = W(C2_WORDS);
const LITERAL = [
  [/^leverag/i, (after, before) => /^\s*(of\s+\d|up to|ratio|limit|\d|trading|position)/i.test(after) || /\d+:\d+|\d+x/i.test(after.slice(0, 24)) || /(with|max|maximum|margin|financial|high|low|no|use)\s+$/i.test(before)],
  [/^powerful/i, (after) => /^\s*\d[\d,.]*\s?(w|kw|hp|ps|v|nm|mah|wh|kwh|lumens?|lm|watts?|volts?|pa|bar|cc|l|litres?|liters?|kg|rpm)\b/i.test(after)],
  [/^robust/i, (after) => /^\s*(steel|aluminium|aluminum|oak|frame|chassis|hinge|weld|tyre|tire|leather|timber|beam)/i.test(after)],
  [/^elevated/i, (after) => /^\s*(train|track|walkway|platform|terrace|deck|heart rate|position|view|railway|road|highway)/i.test(after)],
  [/^unlock/i, (after) => /^\s*(the |your |a )?(door|bike|car|phone|scooter|locker|gate|box|room|screen)/i.test(after)],
  [/^seamless/i, (after) => /^\s*(knit|garment|socks|tights|leggings|bra|pipe|steel|gutter|flooring|tube)/i.test(after)],
  [/^bespoke/i, (after) => /^\s*(tailor|suit|shirt|shoe|joinery|kitchen|furniture|cabinet|wardrobe)/i.test(after)],
  [/^harness/i, (after) => !/^\s*(the|your|our|its|their|this|that|every|all|ai|data|power)\b/i.test(after)],
  [/^journey/i, (after, before) => /(train|bus|flight|car|road|rail|ferry|boat|walking|drive)\s+$/i.test(before) || /^\s*(time|by (train|car|bus|air))/i.test(after)],
];
const C3_RE = [
  /\bnot\s+(?:just|only|merely|simply)?\s*[^.!?;:,]{1,50},?\s+but\s+(?:also\s+|rather\s+)?[a-z]/gi,
  /\b(?:it'?s|this is|that'?s|we'?re|we are|they'?re)\s+not\s+(?:just\s+|only\s+|about\s+)?[^.!?]{1,50}[.;,—–]\s*(?:it'?s|this is|we'?re|they'?re|that'?s)\s+(?!not)/gi,
  /\b(?:isn'?t|aren'?t|wasn'?t)\s+(?:just\s+|only\s+|about\s+)?[^.!?]{1,50}[.;,—–]\s*(?:it'?s|this is|we'?re|they'?re|that'?s)\s+(?!not)/gi,
  /,\s+not\s+(?!only\b|just\b|even\b|yet\b|always\b|to\b|all\b|much\b|least\b|sure\b|necessarily\b|counting\b|including\b|quite\b|really\b|a\s+lot\b)[a-z][^,.!?;]{0,40}[.!?](?=\s|$)/gi,
  /(?:^|[.!?]\s+)not\s+(?:a|an|the|just|another|because)?\s*[a-z][^.!?]{0,40}\.\s+[A-Z]/gi,
  /\bless\s+[a-z]+[^.!?]{0,20}[,.]\s*more\s+[a-z]+/gi,
];
const C5_RE = [
  /in today'?s (fast-paced|digital|modern|ever-changing|busy)/gi, /unlock the (power|potential)/gi, /harness the power/gi, /the future of [a-z]+ is (here|now)/gi, /say goodbye to/gi, /whether you'?re an? /gi,
  /look no further/gi, /join (thousands|millions|hundreds) of/gi, /trusted by (teams|businesses|companies|brands|people) (worldwide|everywhere|around the world)/gi, /imagine a world/gi,
  /ready to (transform|take your|elevate|level up)/gi, /ever-evolving/gi, /one-stop shop/gi, /take (it|your [a-z]+|things) to the next level/gi, /\bhere'?s the thing\b/gi, /\blet that sink in\b/gi,
  /\blet'?s dive in\b/gi, /\bit'?s (important|worth) (to note|noting)\b/gi, /\b(in|with) just a few clicks\b/gi, /\bwe'?ve got you covered\b/gi, /\bthe possibilities are endless\b/gi, /\bat your fingertips\b/gi,
  /\b[a-z]+ made (simple|easy)\b/gi, /\bno credit card required\b/gi, /\beverything you need to\b/gi, /\ball in one place\b/gi, /\bbuilt for the modern\b/gi, /\bin the heart of\b/gi, /\bas seen in\b/gi,
];
const C6_RE = [/lorem ipsum/gi, /\[(your |company |brand |business )?(company|brand|business|product) name\]/gi, /\bcertainly!/gi, /\bi hope this helps\b/gi, /\bas an ai\b/gi, /\[insert\b/gi, /\{\{\s*[\w.]+\s*\}\}/g, /\bgreat question!/gi,
  /\*\*(?=[^\s*])[^*\n]{1,60}(?<=[^\s*])\*\*/g, /(^|\s)#{2,3} [A-Z]/g];
const C7_RE = [/\b\d+(?:\.\d+)?\s?x\s(faster|more|better|cheaper|quicker)\b/gi, /\btrusted by\s+[\d,.]+\s?(k|m)?\+?/gi, /\b99\.9+%/g, /\b[\d,.]+\s?(k|m)?\+\s(teams|customers|users|companies|businesses|clients|people|members|creators|developers|happy)\b/gi,
  /\b(9\d|100)%\s(of\s)?(customers|clients|users|satisfaction|satisfied)\b/gi, /\bsaves?\s\d+\s(hours|hrs)\b/gi, /\b\d+%\s(faster|uptime|conversion|accuracy|retention|growth|fewer|less|more)\b/gi];
const C8_REVEAL = [/\b(the result|the best part|the catch|the secret|the difference|the twist|the answer)\?\s/gi, /\bwhy does (this|it) matter\?/gi];
const C11_RE = /, (ensuring|enabling|allowing|empowering|helping|letting|giving|making it|creating|delivering|fostering)\b/gi;
const C13_LINK = /^(learn more|read more|find out more|click here|more info|see more)\s*[→›»>]*$/i;
const C13_HEAD = /^(kind words|what (our )?(clients|customers|people|they|users) (say|said)|testimonials|loved by|trusted by|our clients)\b/i;
const C14_RE = /\b(honest|calm|calmly|quiet|quietly|actually|truly|simply|thoughtful|thoughtfully|carefully|intentional|intentionally|steady|dependable)\b/gi;

function copyRules(blocks, title, meta) {
  const R = {};
  const rule = (id) => (R[id] = R[id] || { count: 0, findings: [], hit: false });
  const add = (id, b, evidence) => { const x = rule(id); x.count++; if (x.findings.length < FINDINGS_PER_RULE) x.findings.push({ i: b ? b.i : -1, selector: b ? b.selector : "", snippet: b ? short(b.text, 80) : "", evidence, box: null }); };
  const norm = (t) => t.replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"');
  const items = blocks.map((b) => Object.assign({}, b, { t: norm(b.text) }));
  if (title) items.push({ i: -1, selector: "<title>", text: title, t: norm(title), heading: false, meta: true });
  if (meta) items.push({ i: -1, selector: "meta description", text: meta, t: norm(meta), heading: false, meta: true });
  const each = (id, res, b, label) => { for (const re of res) { re.lastIndex = 0; let m; while ((m = re.exec(b.t))) { add(id, b, (label || "") + "\"" + short(m[0].trim(), 70) + "\""); if (!re.global) break; } } };
  let words = 0, dashes = [];
  const sentences = [];
  for (const b of items) {
    each("C1", C1_RE, b);
    C2_RE.lastIndex = 0; let m;
    while ((m = C2_RE.exec(b.t))) {
      const w = m[0], after = b.t.slice(m.index + w.length, m.index + w.length + 40), before = b.t.slice(Math.max(0, m.index - 24), m.index);
      if (LITERAL.some(([k, f]) => k.test(w) && f(after, before))) continue;
      add("C2", b, "\"" + w + "\"");
    }
    each("C3", C3_RE, b);
    each("C5", C5_RE, b);
    each("C6", C6_RE, b);
    each("C7", C7_RE, b);
    each("C8", C8_REVEAL, b);
    if (b.meta) continue;
    const wc = b.t.split(/\s+/).filter(Boolean).length; words += wc;
    // a dash inside a date or number range ("2023 – 2025", "2025 — Now") is not a prose dash
    const prose = b.t.replace(/(\d|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?)\s*[—–-]{1,2}\s*(?=\d|now\b|present\b|today\b|current\b)/gi, "$1 to ");
    const d = (prose.match(/—|\s–\s|\s--\s/g) || []).length; if (d) dashes.push([b, d]);
    const sents = b.t.split(/(?<=[.!?])\s+(?=["'(]?[A-Z0-9])/).map((s) => s.trim()).filter(Boolean);
    for (let i = 0; i + 1 < sents.length; i++) {
      const q = sents[i], a = sents[i + 1];
      if (!b.control && /\?$/.test(q) && q.split(/\s+/).length <= 10 && !/\?$/.test(a)) { add("C8", b, "\"" + short(q + " " + a, 80) + "\""); break; }
    }
    if (b.heading && !b.footer) {
      if ((/^[^.?!]{2,48}[.!] [^.?!]{2,55}[.!]?$/.test(b.t) && b.t.split(/\s+/).length <= 14) || /^(\S+[.!]\s*){3}$/.test(b.t)) add("C9", b, "fragment heading \"" + short(b.t, 60) + "\"");
    }
    if (!b.heading && wc >= 5) for (const s of sents) sentences.push(s);
    { const re = /;\s*(but|yet|however|instead|whereas|still|though)\b/gi; let k; while ((k = re.exec(b.t))) add("C10", b, "\"" + short(b.t.slice(Math.max(0, k.index - 30), k.index + 30), 70) + "\""); }
    { C11_RE.lastIndex = 0; let k; while ((k = C11_RE.exec(b.t))) add("C11", b, "\"" + short(b.t.slice(k.index, k.index + 50), 60) + "\""); }
    {
      const first = sents.map((s) => (s.match(/^["'(]?([A-Za-z']+)/) || [])[1]).map((w) => (w || "").toLowerCase());
      for (let i = 0; i + 2 < first.length; i++) if (first[i] && first[i].length >= 2 && first[i] === first[i + 1] && first[i] === first[i + 2]) { add("C12", b, "three sentences open with \"" + first[i] + "\": \"" + short(sents.slice(i, i + 3).join(" "), 70) + "\""); break; }
    }
    if (b.control && C13_LINK.test(b.t)) rule("C13").links = (rule("C13").links || []).concat([b]);
    if (b.heading && C13_HEAD.test(b.t)) add("C13", b, "section title \"" + short(b.t, 50) + "\"");
    { C14_RE.lastIndex = 0; let k; while ((k = C14_RE.exec(b.t))) add("C14", b, "\"" + k[0] + "\""); }
  }
  // consecutive headings that open with the same word
  const heads = items.filter((b) => b.heading && !b.meta);
  for (let i = 0; i + 2 < heads.length; i++) {
    const w = heads.slice(i, i + 3).map((h) => ((h.t.match(/^([A-Za-z']+)/) || [])[1] || "").toLowerCase());
    if (w[0] && w[0].length >= 2 && w[0] === w[1] && w[0] === w[2]) { add("C12", heads[i], "three headings in a row open with \"" + w[0] + "\""); i += 2; }
  }
  const total = dashes.reduce((s, [, n]) => s + n, 0);
  if (total > 3) for (const [b, n] of dashes.slice(0, 10)) add("C4", b, n + " dash(es) here; " + total + " on the page (" + Math.round((total / Math.max(1, words)) * 1000) + " per 1000 words)");
  if (sentences.length >= 15) { const shortS = sentences.filter((s) => s.split(/\s+/).length <= 4).length; if (shortS / sentences.length > 0.3) add("C9", null, shortS + " of " + sentences.length + " prose sentences are 4 words or fewer"); }
  const links = (R.C13 && R.C13.links) || []; if (R.C13) delete R.C13.links;
  const byLabel = new Map(); for (const b of links) { const k = b.t.toLowerCase().replace(/[^a-z ]/g, "").trim(); if (!byLabel.has(k)) byLabel.set(k, []); byLabel.get(k).push(b); }
  for (const [k, l] of byLabel) if (l.length >= 2) for (const b of l) add("C13", b, "stock link label \"" + k + "\" used " + l.length + " times");
  if (R.C13 && !R.C13.count) delete R.C13;
  const MIN = { C9: 2, C11: 2, C14: 3 };
  for (const [id, x] of Object.entries(R)) { x.hit = x.count >= (MIN[id] || 1); if (id === "C9" && x.findings.some((f) => /prose sentences/.test(f.evidence))) x.hit = true; }
  return { rules: R, words, dashes: total };
}

// ------------------------------------------------------------------ the run
async function run(a, R) {
  let server = null, pageUrl;
  if (a.dir) {
    const root = path.resolve(a.dir);
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new ToolError("--dir is not a folder: " + root);
    if (!fs.existsSync(path.join(root, a.page))) throw new ToolError("the page " + a.page + " is not in " + root);
    server = await serve(root);
    pageUrl = "http://127.0.0.1:" + server.address().port + "/" + a.page.replace(/\\/g, "/").split("/").map(encodeURIComponent).join("/");
  } else {
    let u; try { u = new URL(a.url); } catch (e) { throw new ToolError("--url is not a web address: " + a.url); }
    if (!/^https?:$/.test(u.protocol)) throw new ToolError("--url must start with http:// or https://");
    pageUrl = u.href;
  }
  R.pageUrl = pageUrl;
  const puppeteer = require(PUP);
  const { launch } = require(LAUNCHER);                      // the only allowed way to start the installed Chrome
  const browser = await launch(puppeteer, { executablePath: CHROME, headless: true, protocolTimeout: 180000,
    args: ["--disable-gpu", "--use-angle=swiftshader", "--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none", "--mute-audio"] });
  const shotsDir = path.join(a.out, "shots"), cropsDir = path.join(a.out, "crops");
  const cropsLeft = {};
  try {
    for (const [w, h] of SIZES) {
      const t0 = Date.now();
      log("size " + w + "x" + h);
      const page = await browser.newPage();
      page.on("dialog", (d) => d.dismiss().catch(() => {}));
      await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
      let resp;
      try { resp = await page.goto(pageUrl, { waitUntil: "load", timeout: 60000 }); }
      catch (e) { throw new ToolError("could not load " + pageUrl + ": " + e.message); }
      if (resp && resp.status() >= 400) throw new ToolError("the page itself answered HTTP " + resp.status() + ": " + pageUrl);
      await page.waitForNetworkIdle({ idleTime: 500, timeout: 8000 }).catch(() => {});
      await page.evaluate(() => document.fonts.ready.then(() => true)).catch(() => {});
      await sleep(800);
      await page.evaluate(slopLib);
      await page.evaluate(() => window.__sc.preScroll());
      await page.evaluate(() => window.scrollTo({ top: 0, left: 0, behavior: "instant" }));
      await page.evaluate(() => window.__sc.sampleScroll());
      await page.screenshot({ path: path.join(shotsDir, "fold-" + w + ".jpg"), type: "jpeg", quality: 85 }); R.shots.push("shots/fold-" + w + ".jpg");
      const maxY = () => page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0) - innerHeight);
      const to = (y) => page.evaluate((y) => window.scrollTo({ top: y, left: 0, behavior: "instant" }), y);
      let m = await maxY();
      for (let y = Math.round(h * 0.75), k = 0; y <= m + Math.round(h * 0.75) && k < 60; y += Math.round(h * 0.75), k++) { await to(Math.min(y, m)); await sleep(300); await page.evaluate(() => window.__sc.sampleScroll()); m = await maxY(); if (y >= m) break; }
      await sleep(500); await page.evaluate(() => window.__sc.sampleScroll());
      await to(0); await sleep(500);
      const res = await page.evaluate((o) => window.__sc.analyse(o), { copy: w === SIZES[0][0] });
      if (w === SIZES[0][0]) {
        const dh = await page.evaluate(() => document.documentElement.scrollHeight);
        const cap = 16000;
        if (dh <= cap) await page.screenshot({ path: path.join(shotsDir, "full-" + w + ".jpg"), type: "jpeg", quality: 80, fullPage: true });
        else { await page.screenshot({ path: path.join(shotsDir, "full-" + w + ".jpg"), type: "jpeg", quality: 80, clip: { x: 0, y: 0, width: w, height: cap }, captureBeyondViewport: true }); R.notes.push("full-" + w + ".jpg shows the first " + cap + " px of a " + dh + " px page"); }
        R.shots.push("shots/full-" + w + ".jpg");
        const cr = copyRules(res.blocks || [], res.title, res.meta);
        Object.assign(res.rules, cr.rules);
        R.copyStats = { words: cr.words, dashes: cr.dashes };
        R.info = res.info;
        if (res.info.blockedSheets) R.notes.push(res.info.blockedSheets + " style sheet(s) from another site could not be read; hover and easing rules in them were not seen");
      } else R.infoPhone = res.info;
      // per rule: record the size, then crop up to five findings
      for (const [id, x] of Object.entries(res.rules)) {
        if (!RULE[id]) continue;
        const slot = (R.rules[id] = R.rules[id] || { hit: false, counts: {}, findings: [] });
        slot.counts[w] = x.count;
        if (x.hit) slot.hit = true;
        for (const f of x.findings) {
          let g = slot.findings.find((y) => y.selector === f.selector && y.evidence === f.evidence);
          if (!g) { if (slot.findings.length >= FINDINGS_PER_RULE) continue; g = Object.assign({}, f, { widths: [] }); delete g.i; slot.findings.push(g); g._i = {}; }
          g.widths.push(w); g._i[w] = f.i;
        }
        cropsLeft[id] = cropsLeft[id] === undefined ? CROPS_PER_RULE : cropsLeft[id];
        if (!x.hit) continue;
        for (const g of slot.findings) {
          if (cropsLeft[id] <= 0 || g.crop || g._i[w] === undefined || g._i[w] < 0) continue;
          try {
            const b = await page.evaluate((i) => window.__sc.box(i), g._i[w]);
            if (!b) continue;
            await sleep(80);
            const x0 = Math.max(0, Math.floor(b.x - 8)), y0 = Math.max(0, Math.floor(b.y - 8));
            const cw = Math.min(Math.ceil(b.w + 16), 1600, b.dw - x0), chh = Math.min(Math.ceil(b.h + 16), 1200, b.dh - y0);
            if (cw < 2 || chh < 2) continue;
            const name = id + "-" + w + "-" + (CROPS_PER_RULE - cropsLeft[id] + 1) + ".png";
            await page.screenshot({ path: path.join(cropsDir, name), type: "png", clip: { x: x0, y: y0, width: cw, height: chh }, captureBeyondViewport: true });
            g.crop = "crops/" + name; cropsLeft[id]--;
          } catch (e) { /* an element that cannot be pictured keeps its finding */ }
        }
      }
      await page.close();
      R.timing[w] = Math.round((Date.now() - t0) / 100) / 10;
    }
  } finally {
    await browser.close().catch(() => {});
    if (server) server.close();
  }
  for (const s of Object.values(R.rules)) for (const g of s.findings) delete g._i;
}

// ------------------------------------------------------------------ fingerprint and reports
function fingerprint(R) {
  const i = R.info || {}, p = R.infoPhone || {};
  const f = i.fonts || {};
  return {
    ground: i.ground ? i.ground.class : "?", groundHex: i.ground ? i.ground.hex : "?", groundL: i.ground ? i.ground.L : null,
    display: f.display ? f.display.family : "?", displayClass: f.display ? f.display.class : "?",
    body: f.body ? f.body.family : "?", bodyClass: f.body ? f.body.class : "?",
    accent: i.accent ? i.accent.hex : "none", accentHue: i.accent ? i.accent.H : null, accentName: i.accent ? i.accent.name : "none",
    hero: i.hero ? i.hero.posture : "?", heroPhone: p.hero ? p.hero.posture : "?",
    radii: (i.radii || []).map((r) => r.split("x")[0]).join("/") || "none",
    fontCount: (f.families || []).length, fonts: (f.families || []).map((x) => x.family),
    skeleton: i.skeleton || "", sections: (i.sections || []).length,
  };
}
function summary(R) {
  const tellHit = {};
  for (const t of TELLS) {
    const ids = RULES.filter((r) => r.tell === t && !r.signal).map((r) => r.id);
    tellHit[t] = ids.filter((id) => R.rules[id] && R.rules[id].hit);
  }
  const tells = TELLS.filter((t) => tellHit[t].length);
  const pack = RULES.filter((r) => r.group === "pack" && R.rules[r.id] && R.rules[r.id].hit).map((r) => r.id);
  const copy = RULES.filter((r) => r.group === "copy" && R.rules[r.id] && R.rules[r.id].hit).map((r) => r.id);
  const signals = RULES.filter((r) => r.signal && R.rules[r.id] && R.rules[r.id].hit).map((r) => r.id);
  return { tells, tellHit, pack, copy, signals, packTotal: RULES.filter((r) => r.group === "pack").length, copyTotal: RULES.filter((r) => r.group === "copy").length };
}

function writeReports(a, R, error) {
  const sm = summary(R), fp = fingerprint(R);
  const json = {
    tool: "slop_check", version: VERSION, command: "node " + process.argv.slice(1).map((s) => (/\s/.test(s) ? "\"" + s + "\"" : s)).join(" "),
    started: R.started, finished: new Date().toISOString(), seconds: Math.round((Date.now() - R.t0) / 100) / 10, secondsPerSize: R.timing,
    target: a.dir ? { dir: path.resolve(a.dir), page: a.page, servedAs: R.pageUrl } : { url: R.pageUrl }, sizes: SIZES.map(([w, h]) => ({ width: w, height: h })),
    error: error || null,
    summary: { tellsHit: sm.tells.length, tellsMeasurable: 16, tells: sm.tells, packHit: sm.pack.length, packTotal: sm.packTotal, pack: sm.pack, copyHit: sm.copy.length, copyTotal: sm.copyTotal, copy: sm.copy, signals: sm.signals },
    fingerprint: fp, details: { desktop: R.info || null, phone: R.infoPhone || null, copy: R.copyStats || null },
    rules: Object.fromEntries(RULES.map((r) => [r.id, Object.assign({ group: r.group, tell: r.tell || null, signal: !!r.signal, title: r.title, threshold: r.threshold, source: r.source }, R.rules[r.id] || { hit: false, counts: {}, findings: [] })])),
    shots: R.shots, notes: R.notes,
  };
  fs.writeFileSync(path.join(a.out, "report.json"), JSON.stringify(json, null, 2));

  const L = [];
  const target = a.dir ? path.resolve(a.dir) + (a.page !== "index.html" ? " (" + a.page + ")" : "") : R.pageUrl;
  if (error) L.push("**TOOL ERROR**: the check did not finish: " + error, "");
  L.push("**Tells hit: " + sm.tells.length + " of 16 measurable** (T17 cannot be measured)" + (sm.tells.length ? ": " + sm.tells.join(", ") : "") + ". Pack rules hit: " + sm.pack.length + " of " + sm.packTotal +
    (sm.pack.length ? " (" + sm.pack.join(", ") + ")" : "") + ". Copy tells hit: " + sm.copy.length + " of " + sm.copyTotal + (sm.copy.length ? " (" + sm.copy.join(", ") + ")" : "") + ".", "");
  L.push("# Slop check: " + target, "");
  L.push("Sizes " + SIZES.map(([w, h]) => w + "x" + h).join(", ") + ". Ran " + R.started.replace("T", " ").slice(0, 16) + " UTC in " + json.seconds + " s. slop_check " + VERSION + ". A tell is information: it is fine when the brief or the site's identity asks for it. There is no score.", "");
  const line = (g) => "- at " + g.widths.join(", ") + ": `" + mdEsc(g.selector || "page") + "`" + (g.snippet ? " \"" + mdEsc(g.snippet) + "\"" : "") + ". " + mdEsc(g.evidence) + (g.crop ? " [crop](" + g.crop + ")" : "");
  const ruleBlock = (r) => {
    const x = R.rules[r.id];
    L.push("### " + r.id + " " + r.title + " (" + Object.entries(x.counts).map(([w, n]) => n + " at " + w).join(", ") + ")", "", "Threshold: " + r.threshold + ". Source: " + r.source + ".", "");
    x.findings.slice(0, 8).forEach((g) => L.push(line(g)));
    if (x.findings.length > 8) L.push("- and " + (x.findings.length - 8) + " more in report.json");
    L.push("");
  };
  L.push("## Tells", "");
  L.push("| Tell | | Hit | Rules that fired |", "|---|---|---|---|");
  for (const t of TELLS) L.push("| " + t + " | " + TELL_TITLE[t] + " | " + (sm.tellHit[t].length ? "**yes**" : "no") + " | " + (sm.tellHit[t].join(", ") || "") + (t === "T5" && sm.signals.length ? " (signals " + sm.signals.join(", ") + ")" : "") + " |");
  L.push("| T17 | " + TELL_TITLE.T17 + " | cannot be measured | whether a figure, quote or logo is real needs its source; C7 lists proof-shaped figures to check |", "");
  for (const r of RULES.filter((r) => r.group === "tell" && R.rules[r.id] && R.rules[r.id].hit)) ruleBlock(r);
  const near = [];
  const i = R.info || {};
  if (i.T1parts && !sm.tellHit.T1.length) { const n = [i.T1parts.cream, i.T1parts.serifDisplay, !!i.T1parts.terracotta].filter(Boolean).length; if (n === 2) near.push("T1: two of three parts (cream ground " + (i.T1parts.cream ? "yes" : "no") + ", serif display " + (i.T1parts.serifDisplay ? "yes" : "no") + ", terracotta accent " + (i.T1parts.terracotta || "no") + ")"); }
  if (i.T2parts && !sm.tellHit.T2.length) near.push("T2: dark ground with " + i.T2parts.accentFamily + " as the main accent family (" + Math.round(i.T2parts.share * 100) + "% of saturated colour, " + i.T2parts.accent + "); needs acid green or vermilion at 70%+");
  if (i.T3parts && !sm.tellHit.T3.length) { const t = i.T3parts; const n = [t.hairlines >= 10, t.zeroRadiusShare >= 0.9 && t.boxes >= 5, t.columns].filter(Boolean).length; if (n === 2) near.push("T3: two of three parts (" + t.hairlines + " hairlines, " + Math.round(t.zeroRadiusShare * 100) + "% square boxes, columns " + (t.columns ? "yes" : "no") + ")"); }
  if (sm.signals.length === 1) near.push("T5: one signal only (" + sm.signals[0] + ")");
  for (const id of ["T6", "T8", "T10", "P2", "P4", "P11"]) { const x = R.rules[id]; if (x && !x.hit) { const n = Math.max(...Object.values(x.counts)); if (n) near.push(id + ": " + n + " seen, under the threshold"); } }
  if (near.length) { L.push("### Below a threshold (not counted)", ""); near.forEach((n) => L.push("- " + n)); L.push(""); }
  const sig = RULES.filter((r) => r.signal && R.rules[r.id] && R.rules[r.id].hit);
  if (sig.length) { L.push("### T5 signals", ""); for (const r of sig) ruleBlock(r); }
  L.push("## Rules from the reference packs", "");
  if (!sm.pack.length) L.push("None hit.", "");
  for (const r of RULES.filter((r) => r.group === "pack" && R.rules[r.id] && R.rules[r.id].hit)) ruleBlock(r);
  L.push("## Copy tells", "", "Visible text, the title and the meta description: " + (R.copyStats ? R.copyStats.words + " words, " + R.copyStats.dashes + " em dash(es)." : "not read."), "");
  if (!sm.copy.length) L.push("None hit.", "");
  for (const r of RULES.filter((r) => r.group === "copy" && R.rules[r.id] && R.rules[r.id].hit)) ruleBlock(r);
  L.push("## Fingerprint", "");
  const fd = (i.fonts || {});
  L.push("| Field | Value |", "|---|---|",
    "| Ground | " + fp.ground + " " + fp.groundHex + ", OKLCH L " + fp.groundL + (i.ground ? " (" + Math.round(i.ground.share * 100) + "% of ground samples" + (i.ground.media ? ", media " + Math.round(i.ground.media * 100) + "%" : "") + (i.ground.others.length ? "; also " + i.ground.others.join(", ") : "") + ")" : "") + " |",
    "| Display face | " + mdEsc(fp.display) + " (" + fp.displayClass + ")" + (fd.display ? ", " + fd.display.size + " px, weight " + fd.display.weight + (fd.display.style !== "normal" ? ", " + fd.display.style : "") : "") + " |",
    "| Body face | " + mdEsc(fp.body) + " (" + fp.bodyClass + ")" + (fd.body ? ", " + fd.body.size + " px" : "") + " |",
    "| Accent | " + (i.accent ? i.accent.hex + ", " + i.accent.name + " (H " + i.accent.H + ", C " + i.accent.C + "), " + Math.round(i.accent.share * 100) + "% of saturated colour; families " + i.accent.families.join(", ") : "none (no saturated colour)") + " |",
    "| Hero posture | " + fp.hero + (i.hero ? " (" + i.hero.why + ")" : "") + "; at 390: " + fp.heroPhone + " |",
    "| Corner radius scale | " + (i.radii && i.radii.length ? i.radii.join(", ") + " (value x count, px)" : "none") + " |",
    "| Font families | " + fp.fontCount + ": " + (fd.families || []).map((x) => x.family + " " + Math.round(x.share * 100) + "%").join(", ") + " |",
    "| Skeleton | `" + mdEsc(fp.skeleton) + "` |", "");
  if (i.sections) { L.push("Sections at 1440, top to bottom:", "", "| # | Type | Columns | Top | Height | Media | Characters | Element |", "|---|---|---|---|---|---|---|---|"); i.sections.forEach((s, k) => L.push("| " + (k + 1) + " | " + s.type + " | " + s.cols + " | " + s.top + " | " + s.height + " | " + s.media + " | " + s.chars + " | `" + mdEsc(short(s.selector, 60)) + "` |")); L.push(""); }
  if (R.notes.length) { L.push("## Notes", ""); [...new Set(R.notes)].forEach((n) => L.push("- " + mdEsc(n))); L.push(""); }
  if (R.shots.length) L.push("## Screenshots", "", R.shots.map((s) => "[" + path.basename(s, ".jpg") + "](" + s + ")").join(", "), "");
  fs.writeFileSync(path.join(a.out, "report.md"), L.join("\n"));
  return sm;
}

// ------------------------------------------------------------------ compare
function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
// Row labels: the shortest path tail that tells the pages apart (manifesto\bare, ledgerline\bare), host plus path for
// --url targets. Each row grows its own tail only while it collides with another row.
function compareLabels(rows) {
  const parts = rows.map(({ j, f }) => {
    const t = j.target || {};
    if (t.dir) { const p = path.resolve(t.dir).split(/[\\/]+/).filter(Boolean); if (t.page && !/^index\.html?$/i.test(t.page)) p[p.length - 1] += " " + t.page; return { segs: p, sep: path.sep }; }
    if (t.url) { try { const u = new URL(t.url); return { segs: [(u.host + u.pathname.replace(/\/+$/, "") + u.search) || t.url], sep: "/" }; } catch (e) { return { segs: [t.url], sep: "/" }; } }
    return { segs: path.resolve(path.dirname(f)).split(/[\\/]+/).filter(Boolean), sep: path.sep };
  });
  const k = parts.map(() => 1);
  const label = (i) => parts[i].segs.slice(-k[i]).join(parts[i].sep);
  for (let changed = true; changed;) {
    changed = false;
    const seen = new Map(); rows.forEach((_, i) => { const l = label(i); if (!seen.has(l)) seen.set(l, []); seen.get(l).push(i); });
    for (const ix of seen.values()) if (ix.length > 1) for (const i of ix) if (k[i] < parts[i].segs.length) { k[i]++; changed = true; }
  }
  const out = rows.map((_, i) => label(i)), count = new Map();
  return out.map((l) => { const n = (count.get(l) || 0) + 1; count.set(l, n); return out.filter((x) => x === l).length > 1 ? l + " #" + n : l; });
}
function compare(args) {
  const files = [];
  let outFile = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--out") { outFile = args[++i]; if (!outFile || outFile.startsWith("--")) bad("compare --out needs a file name"); }
    else files.push(args[i]);
  }
  if (files.length < 2) bad("compare needs two or more report.json files");
  if (outFile) { outFile = path.resolve(outFile); if (fs.existsSync(outFile)) bad("compare --out " + outFile + " already exists; give a new file (nothing is overwritten)"); }
  const rows = files.map((f) => {
    let j; try { j = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { bad("cannot read " + f + ": " + e.message); }
    if (j.tool !== "slop_check") bad(f + " is not a slop_check report");
    return { f, j, fp: j.fingerprint, s: j.summary };
  });
  compareLabels(rows).forEach((l, i) => { rows[i].name = l; });
  const L = [];
  L.push("| Page | Tells | Pack | Copy | Ground | Display | Body | Accent | Hero | Radii | Fonts | Skeleton |", "|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const r of rows) L.push("| " + [r.name, r.s.tellsHit + " (" + r.s.tells.join(" ") + ")", r.s.packHit, r.s.copyHit, r.fp.ground + " " + r.fp.groundHex + " L" + r.fp.groundL, r.fp.display + " (" + r.fp.displayClass + ")", r.fp.body + " (" + r.fp.bodyClass + ")",
    r.fp.accent + " " + r.fp.accentName, r.fp.hero, r.fp.radii, r.fp.fontCount, "`" + r.fp.skeleton + "`"].map(mdEsc).join(" | ") + " |");
  const key = (r) => [r.fp.ground, r.fp.groundHex, r.fp.display, r.fp.body, r.fp.accentName, r.fp.hero, r.fp.radii, r.fp.fontCount, r.fp.skeleton].join("|");
  const looks = (r) => [r.fp.ground, r.fp.displayClass, r.fp.hero].join(" / ");
  const distinct = (fn) => new Set(rows.map(fn)).size;
  L.push("", "Distinct full fingerprints: " + distinct(key) + " of " + rows.length + ".");
  L.push("Distinct skeletons: " + distinct((r) => r.fp.skeleton) + " of " + rows.length + ". Distinct looks (ground / display class / hero posture): " + distinct(looks) + " of " + rows.length + ".");
  for (const r of rows) {
    const sections = r.j.details?.desktop?.sections;
    const height = r.j.sizes?.[0]?.height;
    if (sections?.length === 1 && height > 0 && sections[0].height >= 2 * height) {
      L.push("", "**Limited coverage for " + mdEsc(r.name) + ".** One detected section spans at least two screens. Compare the rendered opening, middle and end before interpreting layout similarity.");
    }
  }
  const groups = new Map(); for (const r of rows) { const k = r.fp.skeleton; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r.name); }
  for (const [k, n] of groups) if (n.length > 1) L.push("- Same skeleton: " + n.join(", ") + " (`" + k + "`)");
  const lk = new Map(); for (const r of rows) { const k = looks(r); if (!lk.has(k)) lk.set(k, []); lk.get(k).push(r.name); }
  for (const [k, n] of lk) if (n.length > 1) L.push("- Same look axes: " + n.join(", ") + " (" + k + ")");
  L.push("", "Skeleton similarity (1 = same sequence of section types; edit distance over section tokens):", "");
  L.push("| | " + rows.map((r) => r.name).join(" | ") + " |", "|---|" + rows.map(() => "---").join("|") + "|");
  for (const a of rows) {
    const ta = a.fp.skeleton.split(" > ");
    L.push("| " + a.name + " | " + rows.map((b) => { const tb = b.fp.skeleton.split(" > "); const s = 1 - lev(ta, tb) / Math.max(ta.length, tb.length, 1); return (a === b ? "-" : s >= 0.8 ? "**" + s.toFixed(2) + "**" : s.toFixed(2)); }).join(" | ") + " |");
  }
  L.push("", "Pairs at 0.80 or more are bold: one layout in different clothes is likely.");
  process.stdout.write(L.join("\n") + "\n");
  if (outFile) {
    try { fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.writeFileSync(outFile, L.join("\n") + "\n", { flag: "wx" }); }
    catch (e) { process.stderr.write("slop_check: cannot write " + outFile + ": " + e.message + "\n"); process.exit(2); }
    process.stderr.write("  [slop_check] comparison written to " + outFile + "\n");
  }
  process.exit(0);
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === "compare") return compare(argv.slice(1));
  const a = parseArgs(argv);
  a.out = path.resolve(a.out);
  if (fs.existsSync(a.out) && fs.readdirSync(a.out).length) { process.stderr.write("slop_check: --out " + a.out + " already has files in it; give a new folder (nothing is overwritten)\n"); process.exit(2); }
  fs.mkdirSync(path.join(a.out, "shots"), { recursive: true });
  fs.mkdirSync(path.join(a.out, "crops"), { recursive: true });
  const R = { t0: Date.now(), started: new Date().toISOString(), rules: {}, shots: [], notes: [], timing: {} };
  let code = 0, error = null;
  try { await run(a, R); }
  catch (e) { code = 2; error = e instanceof ToolError ? e.message : (e && e.stack) || String(e); process.stderr.write("slop_check: " + error + "\n"); }
  let sm = null;
  try { sm = writeReports(a, R, error); } catch (e) { process.stderr.write("slop_check: could not write the report: " + e.stack + "\n"); code = 2; }
  if (sm) process.stdout.write((error ? "TOOL ERROR; " : "") + "tells " + sm.tells.length + "/16, pack " + sm.pack.length + "/" + sm.packTotal + ", copy " + sm.copy.length + "/" + sm.copyTotal + "; " + Math.round((Date.now() - R.t0) / 100) / 10 + " s; report " + path.join(a.out, "report.md") + "\n");
  process.exit(code);
}
main();

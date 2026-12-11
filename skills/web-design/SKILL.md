---
name: web-design
description: Web design router for AI coding agents - structure and copy, craft tier, look draw or showpiece competition, tokens, responsive build, slop detection, and measured checks at phone, tablet, and desktop sizes. Visual assets on the page (hero loops, generated plates, 3D scenes, charts) belong to the `studio` skill.
---

# Web Design - Router (v2)

One entry point for web pages and sites. Third-party design skills live read-only outside auto-loading skill folders (never run their installers, hooks, or scripts). Inside an existing project, that project's own files win for its specifics.

---

## Step 0 - Declare the Craft Tier FIRST (Shared Protocol With `studio`)

Read [`../studio/references/tiers-and-media.md`](../studio/references/tiers-and-media.md) and state the **Tier** before any layout or look draw. **Anything new without a named tier defaults to Tier 2 (Signature).**

- **Tier 1 - Calibrated / Utility:** Plain utility pages, existing calibrated brand templates, or explicitly "quick/simple" pages. Quiet restraint (one memorable element, everything else quiet) applies **only here**.
- **Tier 2 - Signature / Elevated (Default for anything new):** Subject-specific concept + Media Split (`studio` `gen_plate.py` for photography/illustration, `paper-shaders` / `three.js` / GSAP recipes for live hero craft) + novelty-weighted look draw -> **3-4 live rough hero studies side-by-side** + **1 Adversarial Critic pass** before v1 review.
- **Tier 3 - Showpiece / Flagship:** Portfolios, launch pages, showcases, or whenever the brief asks to stand out. Replaces Step 3 & Step 5 with **`references/showpiece.md`**: seeded facet x craft draw -> 6 isolated writers -> blind judge -> 4 live filmed demos side by side -> **lifts all one-effect limits** so shaders, pointer physics, scroll, 3D, and motion serve one unmistakable idea.

---

## 1. Non-Negotiables

1. **The director never chooses a new look from memory.** Sites with an identity keep it; new sites follow Step 0 (Tier 2 look draw or Tier 3 `showpiece.md` competition).
2. **Subject first, real content only.** Every page starts with one picture or behaviour that belongs only to its subject (Swap Test). Real copy and source-verified facts exist before layout; zero placeholder Latin, zero invented numbers/quotes.
3. **Content-Architecture Gate before full build (Step 2).** Write a 1-page Visitor-Job Section Plan first (each section's 1-sentence job, proof-to-claim ownership, no duplicate timelines, external video links checked via YouTube `oembed` rather than HTTP 200 alone).
4. **Tokens before code.** Declare colours, typography, spacing, and radii once (`DESIGN.md` + `:root`).
5. **Show the real medium first.** Review a live rough page in a browser (with `?motion=1` for motion review in panes that force reduced motion) before polishing.
6. **Restraint by tier:** Tier 1 spends boldness in one place. Tier 2 coordinates 1-2 recipes around the subject idea. Tier 3 (`showpiece.md`) lifts one-effect caps entirely. Passing automated checks is the floor, never the verdict.
7. **Measure the generic look separately from faults:** Run `node tools/web/slop_check.cjs --dir <site_dir> --out <report_dir>` to inspect 16+ dated AI visual tells (`T1-T16`), 17 pack tells (`P1-P17`, including `P16` shape-assembled SVG illustrations), and 14 copy tells (`C1-C14`), plus `compare` across candidate builds.
8. **Windows browser launch rule (strict):** Never launch installed Chrome/Edge on a blank profile (`tools/qa/chrome_launch.cjs` / `tools/qa/chrome_profile.py`).
9. **Build to be changed & director/builder split:** Modular parts, `STATE.md` + `RULES.md` apart from history, cheapest-rung edits, never overwrite `-vN`. Retire builders after 2 tasks or ~300K tokens.

---

## 2. Production Order (Every Site)

1. **Step 0 - Brief & Tier:** Confirm page job, audience, real content/facts, identity, and **Tier** (default **Tier 2 Signature** for new pages; **Tier 3 Showpiece** for portfolios/launches/flagships).
2. **Step 2 - Visitor-Job Structure & Copy:** Write a 1-page section plan (each section's 1-sentence job, whose result each metric is, live link/oEmbed verification) + real copy before layout.
3. **Step 3 - Concept & Look:**
   - **Tier 3 (Showpiece):** follow **`references/showpiece.md`** (replaces Step 3 & Step 5).
   - **Existing identity:** keep identity tokens.
   - **New Tier 2 / Tier 1 site:** write `need.json` + 5-line director default -> draw 3 cards -> mock 3 drawn cards + director default as live pages (each with its 3-line subject idea) -> inspect at `1440x900` and `390x844` -> review side by side.
4. **Step 4 - Tokens:** Write `DESIGN.md` + `:root`.
5. **Step 5 - Hero First (Tier 1-2):** Build nav + hero with real copy -> run `slop_check.cjs` + Tier 2 Adversarial Critic -> inspect at `1440` and `390` -> show live as a draft.
6. **Step 6 - Sections One at a Time:** Real copy + `studio` assets (`gen_plate.py` / loops / 3D; plainly labelled frames only until real assets arrive). Design desktop (`1440x900`), tablet (`820x1180`), and phone (`390x844`) intentionally.
7. **Step 7 - Ship Checks & Deliver:** Run ship checks + fresh-eyes pass once at approval/publish. Self-host fonts at ship (zero CDN dependency).

---

## 3. Stack Defaults

- **Small / single-page sites:** plain HTML, one CSS file with `:root` tokens, vanilla JS (Astro for multi-page sites).
- **Motion & shaders:** CSS first; beyond that, pin local copies of GSAP, Lenis, `paper-shaders`, and `three.js` (zero CDNs). Always honour `prefers-reduced-motion: reduce` and scripts-off readability.

---
name: web-design
description: Web design router for AI coding agents - structure and copy, craft tier, look draw or showpiece competition, tokens, responsive build, slop detection, and measured checks at phone, tablet, and desktop sizes. Visual assets on the page (hero loops, generated plates, 3D scenes, charts) belong to the `studio` skill.
---

# Web Design - Router (v2)

One entry point for web pages and sites. Third-party design skills live read-only outside auto-loading skill folders (never run their installers, hooks, or scripts). Inside an existing project, that project's own files win for its specifics.

---

## Step 0 - Declare the Craft Tier FIRST (Shared Protocol With `studio`)

Read [`../studio/references/tiers-and-media.md`](../studio/references/tiers-and-media.md) and state the **Tier** before any layout or look draw. **Anything new without a named tier defaults to Tier 2 (Signature).**

- **Tier 1.** For calibrated or quick tasks, use the known system directly.
- **Tier 2.** For new work by default, develop a subject idea and select the medium deliberately.
- **Tier 3.** For ambitious work, apply the shared tier guide §3. Scope interpretation separately from finish, compare open alternatives in the actual medium and keep approval specific to the decision.

---

## 1. Non-Negotiables

1. Preserve existing identity decisions. When the brief is open allow a concept to form before consulting the look library.
2. Work with real material. Test subject fit through the whole experience. Verify facts, claims and attribution.
3. **Content-Architecture Gate before full build (Step 2).** Write a 1-page Visitor-Job Section Plan first (each section's 1-sentence job, proof-to-claim ownership, no duplicate timelines, external video links checked via YouTube `oembed` rather than HTTP 200 alone).
4. **Tokens before code.** Declare colours, typography, spacing, and radii once (`DESIGN.md` + `:root`).
5. **Show the real medium first.** Review a live rough page in a browser (with `?motion=1` for motion review in panes that force reduced motion) before polishing.
6. Choose pacing and interactions by their purpose. Functional checks set a floor.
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
   - **Tier 1** goes straight to the requested change. For open Tier 2 looks, compare rough studies. For an open interaction, test that behavior instead.
4. **Step 4 - Tokens:** Write `DESIGN.md` + `:root`.
5. **Draft.** Inspect a real passage including later material on desktop and mobile. Include a fresh critic on Tier 2 and Tier 3.
6. **Step 6 - Sections One at a Time:** Real copy + `studio` assets (`gen_plate.py` / loops / 3D; plainly labelled frames only until real assets arrive). Design desktop (`1440x900`), tablet (`820x1180`), and phone (`390x844`) intentionally.
7. **Step 7 - Ship Checks & Deliver:** Run ship checks + fresh-eyes pass once at approval/publish. Self-host fonts at ship (zero CDN dependency).

---

## 3. Stack Defaults

- **Small / single-page sites:** plain HTML, one CSS file with `:root` tokens, vanilla JS (Astro for multi-page sites).
- **Motion & shaders:** CSS first; beyond that, pin local copies of GSAP, Lenis, `paper-shaders`, and `three.js` (zero CDNs). Always honour `prefers-reduced-motion: reduce` and scripts-off readability.

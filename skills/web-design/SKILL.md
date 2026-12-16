---
name: web-design
description: Web design router for AI coding agents - structure and copy, craft tier, look draw or showpiece competition, tokens, responsive build, slop detection, and measured checks at phone, tablet, and desktop sizes. Visual assets on the page (hero loops, generated plates, 3D scenes, charts) belong to the `studio` skill.
---

# Web Design - Router (v2)

One entry point for web pages and sites. Third-party design skills live read-only outside auto-loading skill folders (never run their installers, hooks, or scripts). Inside an existing project, that project's own files win for its specifics.

---

## Step 0 — Choose the craft tier and decision scope

Read [the shared guide](../studio/references/tiers-and-media.md). Default to Tier 2 for new creative work. Explicitly simple requests use Tier 1.

**Before dispatch**, apply the shared guide §3. Execute settled work directly. For one open choice, vary only that choice. On an open flagship, protect an independent interpretation before supplying new layout, tokens or recipes. Keep the actual constraints. For a settled build, hand over the selected treatment and specific changes. Use the available authorized workflow. A single maker can implement directly.

If a scene doubles as navigation, coordinate the visual and interactive layers under §2 of that guide.

- **Tier 1.** For calibrated or quick tasks, use the known system directly.
- **Tier 2.** For new work by default, develop a subject idea and select the medium deliberately.
- **Tier 3.** For ambitious work, apply the shared tier guide §3. Scope interpretation separately from finish, compare open alternatives in the actual medium and keep approval specific to the decision.

---

## 1. Non-Negotiables

1. Preserve existing identity decisions. When the brief is open allow a concept to form before consulting the look library.
2. Work with real material. Test subject fit through the whole experience. Verify facts, claims and attribution.
3. Before full production, map each section to a visitor need and verified evidence. Check ownership, repeated content and external video embeds (use oEmbed where available). Preserve existing plans on scoped edits.
4. Use existing identity tokens from the start. Define new tokens in `DESIGN.md` and `:root` after selecting a direction, before production code. A study can carry local provisional styles.
5. **Show the real medium first.** Review a live rough page in a browser (with `?motion=1` for motion review in panes that force reduced motion) before polishing.
6. Choose pacing and interactions by their purpose. Functional checks set a floor.
7. After a concept exists use `node tools/web/slop_check.cjs --dir <site_dir> --out <report_dir>` for diagnostic evidence. Compare rendered experiences directly. A distinct fingerprint alone proves little.
8. **Windows browser launch rule (strict):** Never launch installed Chrome/Edge on a blank profile (`tools/qa/chrome_launch.cjs` / `tools/qa/chrome_profile.py`).
9. Keep modular parts, current decisions in `STATE.md` and project constraints in `RULES.md` for ongoing work. Preserve numbered versions and make the smallest effective change.

---

## 2. Production Order (Every Site)

1. Confirm the job, audience, constraints, tier and open decisions. For routine or settled changes go straight to the change and applicable checks. Keep the production checks for a settled full build.
2. Gather real copy, rights and verified evidence. Keep the order open during exploration. Confirm the section plan for a full build after direction selection.
3. **Step 3 - Concept & Look:**
   - **Open flagship.** Use [showpiece](references/showpiece.md) with the shared guide §3. Apply the draft check below once.
   - **Existing identity:** keep identity tokens.
   - **Tier 1** goes straight to the requested change. For open Tier 2 looks, compare rough studies. For an open interaction, test that behavior instead.
4. **Step 4 - Production tokens:** Write `DESIGN.md` + `:root`.
5. **Draft review.** For new creative work test a substantive passage including later material where applicable. Use the shared guide §4 once. Inspect actual desktop and mobile views. Run applicable mechanical checks on the implementation.
6. **Step 6 - Sections One at a Time:** Real copy + `studio` assets (`gen_plate.py` / loops / 3D; plainly labelled frames only until real assets arrive). Design desktop (`1440x900`), tablet (`820x1180`), and phone (`390x844`) intentionally.
7. **Step 7 - Ship Checks & Deliver:** Run ship checks + fresh-eyes pass once at approval/publish. Self-host fonts at ship (zero CDN dependency).

---

## 3. Stack Defaults

- **Small / single-page sites:** plain HTML, one CSS file with `:root` tokens, vanilla JS (Astro for multi-page sites).
- **Motion & shaders:** CSS first; beyond that, pin local copies of GSAP, Lenis, `paper-shaders`, and `three.js` (zero CDNs). Always honour `prefers-reduced-motion: reduce` and scripts-off readability.

# Studio Mode: Motion Video

Load alongside `modes/qa-and-composition.md`, `references/tiers-and-media.md`, and the project's house layer. Drawing/rigging craft floor: `references/drawing-and-rigging.md`.

---

## 1. Core Production Order (Every Video)

1. **Step 0 - Brief, Tier & Media Split (`references/tiers-and-media.md`).**
   - Confirm message, audience, duration, aspect/fps (check 16:9 + 9:16), audio, and destination.
   - Declare **Tier** (**Tier 2 Signature** is the default for anything new; Tier 1 only for calibrated series templates or explicit "quick" requests; Tier 3 Showpiece for flagships).
   - Declare **Media Split** per scene/object: which objects come from **`gen_plate.py` (`nb3`/`sunburst`)**, which are **rigged SVG/vector** (`drawing-and-rigging.md`), which use **`paper-shaders`/`three.js`**, or **Blender**. Never leave builders to improvise crude SVG stand-ins.
   - **Compaction-proof series rule:** for recurring video series, run **1 video = 1 fresh lead session** and copy/fill `CONTRACT.json` into the episode folder before planning.

2. **Look & Concept Selection.**
   - **Existing series:** follow the house layer directly (no look draw); bind `CONTRACT.json` with 2 canonical anchor frames and run `house_lint.py` at storyboard and render stages.
   - **New Tier 2 piece:** run `tools/look/look_draw.py` (§2 below) OR anchor to a concrete best-in-class visual reference + pull 1-2 recipes/shaders.
   - **New Tier 3 showpiece:** run Divergent Concept Competition (`tiers-and-media.md` §3) before writing a full storyboard.

3. **Plan Beats & Clear Pre-Build Visual Gates (Before Any Animation Code).**
   Write a 1-page `plan.md` (specificity bar: `references/drawing-and-rigging.md` §3) and clear these mandatory gates for any video > ~20 s:
   - **Mechanism & Words-Off Gate:** state (a) the exact visual cause-and-effect that explains the hardest idea, (b) the 2-3 bespoke visuals created for this topic alone, and (c) no single diagram holds >= 20 s. On storyboard key frames, **hide all text labels (Words-Off Test)**: if the pictures cannot carry the story without dense text, redesign the pictures - never patch confusion by adding more labels.
   - **100% Object Sheet Gate:** render every new generated (`nb3`/`sunburst`) or drawn (`drawing-and-rigging.md`) object/character solo at 100% scale on one sheet and inspect before building scenes.
   - **Pre-build fresh-eyes + `house_lint.py` pass:** a zero-history reviewer inspects the storyboard muted; for series, run `house_lint.py` to check palette hues, text density, and anchor-board alignment before writing motion code.

4. **Build Deterministic.**
   Every frame is a pure function of `t` (`render(t)` driven by GSAP `onUpdate` / `hf-seek`). Zero `requestAnimationFrame`, wall-clock timers, unseeded randomness, or live network calls at render time. For rigged characters, pre-simulate damped springs once at load and log limb lengths (`0.90-1.15x` rest) per frame.

5. **Verify (Draft vs. Ship + Adversarial Critic).**
   - **Tier 2-3 before v1 review:** run **1 Adversarial Critic pass** (`tiers-and-media.md` §4: differentiation, craft floor, words-off clarity, media fit) on full-size stills + `strip.py` action strips, fix the top 2-3 real defects, then deliver a labelled draft.
   - **Ship / Shown Series Versions:** run composition rules 1-8 + `house_lint.py` + `pacing_check.py` + `flicker_check.py` + `strip.py` + fresh-eyes pass once per version reviewed (never on internal WIP renders).

---

## 2. Look Draw Protocol (New Tier 2 Formats & New Series)

Never pick a style from memory (unguided LLM runs collapse to one default dark-navy/vector/orange look). Study worked examples and run `tools/look/look_draw.py`:

1. Write `need.json` (takeaway, audience, venue, duration, hard exclusions) before opening the look library.
2. Narrow strictly by exclusion rules tied to brief constraints - never hand-pick inclusions.
3. Run `python tools/look/look_draw.py draw --need need.json` to draw 3 distinct directions (base look + 1 graft, novelty-weighted away from past picks).
4. Build 2 real frames per direction (isolated builder per card) + 1 labelled baseline in the director's default look. Review side by side at 100%, then `record` the pick.

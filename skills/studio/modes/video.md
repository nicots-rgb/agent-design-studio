# Studio Mode: Motion Video

Load alongside `modes/qa-and-composition.md`, `references/tiers-and-media.md`, and the project's house layer. Drawing/rigging craft floor: `references/drawing-and-rigging.md`.

---

## 1. Core Production Order (Every Video)

1. **Step 0 - Brief, Tier & Media Split (`references/tiers-and-media.md`).**
   - Confirm message, audience, duration, aspect/fps (check 16:9 + 9:16), audio, and destination.
   - Declare **Tier** (**Tier 2 Signature** is the default for anything new; Tier 1 only for calibrated series templates or explicit "quick" requests; Tier 3 Showpiece for flagships).
   - Preserve approved constraints. Choose media for the functions each scene needs. Finalize open choices after the relevant motion or sound study.
   - **Compaction-proof series rule:** for recurring video series, run **1 video = 1 fresh lead session** and copy/fill `CONTRACT.json` into the episode folder before planning.

2. **Look & Concept Selection.**
   - **Existing series:** follow the house layer directly (no look draw); bind `CONTRACT.json` with 2 canonical anchor frames and run `house_lint.py` at storyboard and render stages.
   - **New Tier 2.** Explore just the open question. Use a reference or the optional draw in §2 for a new look. Check timing with an actual cut.
   - **Tier 3.** Use the shared guide §3 to explore open questions before committing to a storyboard.

3. **Plan beats before full production.** A short exploratory cut may come first.
   Write a 1-page `plan.md` (specificity bar: `references/drawing-and-rigging.md` §3) and clear these mandatory gates for any video > ~20 s:
   - **Comprehension.** Use the medium-specific check in §4. Examine cause and effect without labels in explanatory pictures, keep words for type and hear the cut for footage.
   - Inspect reusable characters, cutouts and identity assets at 100%. Test integrated detail at actual speed and scale. Retain house requirements.
   - For explanatory sequences, inspect the storyboard muted for cause and effect. Listen to sound-led work in context. Apply the series contract at storyboard and render. Use `house_lint.py --contract-only` for a contract preflight when frames do not yet exist.

4. **Build Deterministic.**
   Every frame is a pure function of `t` (`render(t)` driven by GSAP `onUpdate` / `hf-seek`). Zero `requestAnimationFrame`, wall-clock timers, unseeded randomness, or live network calls at render time. For rigged characters, pre-simulate damped springs once at load and log limb lengths (`0.90-1.15x` rest) per frame.

5. **Verify the actual cut.**
   - For a new Tier 2 or 3 draft use the fresh read in shared §4 once. Check pacing, the first idea and a later consequence. Frame strips help inspect movement. Play the real sequence with intended sound.
   - **Ship / Shown Series Versions:** run composition rules 1-8 + `house_lint.py` + `pacing_check.py` + `flicker_check.py` + `strip.py` + fresh-eyes pass once per version reviewed (never on internal WIP renders).

---

## 2. Look Draw Protocol (New Tier 2 Formats & New Series)

Use these steps only when a look draw is chosen. For a single specified change keep the approved look. For an open premise allow at least one interpretation to form before assigning cards.

1. Write `need.json` (takeaway, audience, venue, duration, hard exclusions) before opening the look library.
2. Narrow strictly by exclusion rules tied to brief constraints - never hand-pick inclusions.
3. Run `python tools/look/look_draw.py draw --need need.json` to draw 3 distinct directions (base look + 1 graft, novelty-weighted away from past picks).
4. Build 2 real frames per direction (isolated builder per card) + 1 labelled baseline in the director's default look. Review side by side at 100%, then `record` the pick.

# Shared Craft Tiers, Media Split & Pre-Build Gates (`studio` + `web-design`)

Single canonical protocol governing **both** `studio` and `web-design`. Read and declare **Step 0** before opening a look library, writing markup, or rendering a single pixel.

---

## Step 0 - Declare the Craft Tier FIRST (Mandatory)

Pick the tier at the top of every brief and state it in one line. **Default rule:** anything **new** with no tier named starts at **Tier 2 (Signature)**. Never silently drop a new creative brief to Tier 1.

| Tier | When to Use | Restraint vs. Ambition | Mandatory Gates (Cannot Skip) |
|---|---|---|---|
| **Tier 1 — Utility** | Known system, quick request, routine series | Go directly to implementation. | House and functional checks. No mandatory draw. |
| **Tier 2 — Signature** | New work by default | Explore the open decision using the subject and the right medium. | Compare alternatives when needed. Apply §4. |
| **Tier 3 — Showpiece** | Portfolio, launch or flagship | Ambitious craft even if the concept is settled. | Explore open questions via §3. Check later material in the real medium and apply §4. |

---

## Section 2 - Mandatory Media Split (Never Code What Should Be Generated)

Before sketching layout, list every visual element in the piece and assign its exact production medium. **Crude inline SVG polygons, capsule figures, or CSS-cropped PNG stand-ins are banned across all three tiers.**

| Visual Element | Canonical Engine | How to Run / Start |
|---|---|---|
| **Characters/mascots (non-rigged scenes), editorial illustrations, photoreal scenes, holiday/mood backgrounds, rich textures, surgical fixes on existing stills** | **`gemini-nano-banana-3`** (default: best multi-ref fidelity + surgical edits, 1K/2K/4K) or **`gpt-image-2.6-sunburst`** (art-directed illustration & moody lighting) | `python tools/image/gen_plate.py nb3\|sunburst --prompt "..." --refs <brand_or_char.png> --out plate-v1.png` (composite sharp logos & typography in code over the plate). |
| **Razor-sharp typography, brand logos, data tables/charts, UI overlays, deterministic timelines** | **HyperFrames** (HTML/CSS/SVG + GSAP `render(t)`) or plain HTML/CSS (`web-design`) | Official brand files verbatim; never redraw a logo. For hybrid cards/banners, generate the visual plate with `nb3`/`sunburst` and overlay typography + brand mark cleanly in code. |
| **Rigged 2D mascot animation & crafted vector props** | **HyperFrames SVG** obeying **`drawing-and-rigging.md`** | Catmull-Rom/Bezier curves, silhouette-first, 3-value shading, directional light, contact shadows, SVG part-rigging with limb length locked to `0.90-1.15x` rest, verified with `strip.py` + `loop_check.py`. |
| **Live tactile shaders, halftone/dither press, fluted glass, liquid metal, grain, interactive WebGL** | **`paper-shaders` + `three.js`** | Use proven fragment shaders (`halftone-dots`, `halftone-cmyk`, `dithering`, `image-dithering`, `fluted-glass`, `liquid-metal`, `grain-gradient`, `paper-texture`, `god-rays`, `water`) in both `web-design` and HyperFrames `studio` pieces. |
| **Modelled 3D (materials, lighting, OptiX bakes, product renders)** | **Blender Cycles OptiX** | Dedicated GPU host; state explicitly rather than faking Cycles in flat WebGL. |
| **Hand-painted watercolour / ink / picture books** | **`ClaudeAnimationBase`** (`p5.js` + `p5.brush`) | See `DEPENDENCIES.md`. |

---

## Section 3 — Directing open work across media

**Decide what is open independently of craft tier.** A prescribed high-production shot can have a settled concept. A small experiment can question the whole interaction. For a fixed task, execute it directly with the appropriate house, medium and QA checks. If one element is open, explore that element. Reserve a competition for a genuine choice of directions.

1. Give builders verified facts, actual material, audience, desired outcome, constraints and explicit approvals. Separate what people need to find from a proposed order, widget or metaphor. Leave every unsettled design decision available. For an open flagship, use independent builders with a clean brief where available. Protect at least one interpretation from other pitches, recipe names, earlier treatments and example aesthetics until it has an idea. A second can start from reference study or a material experiment. Let them disagree about what matters.
2. When stuck, draw a perspective, operation, scale or constraint from plausible options. You can reverse an assumption or change whose experience leads. Discard unproductive draws. If the look itself is open, the existing seeded look draw is useful. Keep the seed and pick with the brief, use a distinct recorded exploration slug for another draw and keep playback deterministic. A short list of predefined effects can silently preselect every answer.
3. Inspect reference sequences through their endings. Identify the job each choice did and how it could change here. Pull specific craft examples and recipes once the problem is clear. One approach may start with the material itself. Explain any fixed brand or content constraints to every builder.
4. Show genuinely different playable studies together. Test the most difficult moment, its lead-in and a later payoff. For stills compare at actual reading size. For edits compare the cut with sound and for motion examine the change in meaning over time. If the underlying encounter repeats, count it as one direction and reopen the decision that was common to all.
5. Have a fresh critic describe what they noticed, understood, could do and would remember before hearing the pitch. Compare the set for repetition afterward. Keep craft faults, task success and taste separate. Let the person commissioning the work choose. An earlier winner is evidence scoped to that decision.

**Feedback record.** Attach the observation to its artifact and context. Capture the stated reason, any inference marked as such, the exact scope of approval and what remains open. Pass only explicit constraints as requirements to the next builder. A compliment alone never locks a component. A rejected implementation alone never bans its category.

---

## Section 4 - Pre-Reveal Quality Gates (Distinct From Mechanical QA)

Mechanical checkers (`house_lint.py`, `slop_check.cjs`, `pacing_check.py`, `flicker_check.py`) catch broken layout, drift, and determinism bugs. They **cannot** judge taste or explanation. Run these three human-level gates before showing Pass 1:

1. **100% Object Sheet Gate (Tier 1 custom props, all Tier 2-3 pieces):** render every newly created or generated object/character alone at 100% scale on a neutral sheet before placing it in a full scene or film. If any object looks like clip art, a raw polygon, or weaker than official brand assets, regenerate (`nb3`/`sunburst`) or redraw (`drawing-and-rigging.md`) before proceeding.
2. **Comprehension in the medium.** Hide labels when testing explanatory pictures. Keep words for typography and test reading order. Listen to the cut for footage. Skip object sheets where no custom objects are made.
3. **Adversarial Critic Pass (Tier 2 & Tier 3 before review of v1):** hand an isolated agent (zero build history, zero code) only the 1-line brief, the full-size stills/motion strip (plus canonical house anchors if a series), and ask it to ruthlessly attack four things:
   - **Differentiation:** does this look like out-of-the-box AI output or a generic template? Name the exact tell.
   - **Craft floor:** is any single prop, icon, portrait, or transition below finished studio quality?
   - **Clarity & honesty:** does every picture carry meaning without reading fine print, and does every number/claim belong to the right owner?
   - **Media fit:** was anything hand-coded in SVG that should have been generated (`nb3`/`sunburst`) or built with a real shader/3D pass?
   Fix the top 2-3 real defects found, then show as a labelled draft (never spiral into >1 unattended polish round).

---

## Section 5 - Compaction-Proof Series Rule (Zero Drift Across Long Runs)

Long multi-deliverable sessions inevitably lose prose house-layer rules across context compactions. Prevent drift mechanically:

1. **1 deliverable = 1 fresh lead session** for ongoing video/campaign series. Never run a single lead conversation across multiple weeks of episodes.
2. **Executable `CONTRACT.json` in every series folder** (< 30 lines): binds `tier`, `house_layer`, `allowed_palette_hex`, `max_hue_drift_pct`, `max_text_nodes`, `anchor_frames` (2 canonical approved frames), and `asset_sources`.
3. **Run `house_lint.py` before storyboard approval and before final render:**
   `python tools/qa/house_lint.py <project_dir> --frames <draft_dir> --out <report_dir>`
   It checks PNG hues, visible text where HTML is available and declared asset sources. Review up to four drafts beside two approved frames in `anchor-board.png`.

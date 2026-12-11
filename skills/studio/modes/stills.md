# Studio Mode: Stills, Graphics & Silent Loops

Load alongside `modes/qa-and-composition.md`, `references/tiers-and-media.md`, and the project's house layer for banners, blog covers, social cards, inline tables/charts, posters, thumbnails, and silent loops.

---

## Workflow

1. **Step 0 - Declare Tier + Media Split (`references/tiers-and-media.md`).**
   - **Tier 1 (Calibrated Series / Quick):** existing series (partnership banner, release cover, inline chart/table) -> keep the series kit, **no look draw**.
   - **Tier 2 (Signature - default for anything new):** write the 1-line visual concept + Media Split first, anchor to a real reference or `look_draw.py`, pull 1-2 real techniques/shaders (`paper-shaders`, `three.js`, or crafted vector), and show **2-3 rough direction frames side by side** before polishing.
   - **Tier 3 (Showpiece):** flagship hero loop or launch visual -> run Divergent Concept Competition (`tiers-and-media.md` §3) and show 3-4 live rough prototypes side by side.

2. **Route Each Layer to the Right Engine (Never Code Illustrated Scenes in SVG).**
   - **Illustrated, photoreal, moody, or non-rigged character plates:** generate with `tools/image/gen_plate.py` (`gemini-nano-banana-3` default for multi-ref fidelity + surgical edits; `gpt-image-2.6-sunburst` for art-directed illustration/lighting):
     `python tools/image/gen_plate.py nb3 --prompt "..." --refs <official_char_or_logo.png> --aspect 16:9 --res 2K --out plate-v1.png`
     Then composite razor-sharp logos, typography, badges, or UI cleanly in HTML/CSS or PIL over the plate.
   - **Rigged 2D mascot loops & crafted vector props:** HyperFrames HTML/SVG following **`references/drawing-and-rigging.md`** (Catmull-Rom/Bezier curves, silhouette-first, 3-value shading, contact shadow, limb length `0.90-1.15x` rest, written `plan.md` first).
   - **Tactile shaders / WebGL / glass / data-driven stills:** HyperFrames `snapshot --at <t>` with `paper-shaders` or `three.js` (`buildReady = document.fonts.ready`). Silent loops drive one pure `render(t)` from GSAP `onUpdate`.

3. **Rebuild an Existing Series From Live Examples (Never From Memory).**
   - Pull recent published pieces into a contact sheet and measure positions, colours, gradients, and font sizes directly from pixels.
   - Parameterise every variable (`SLUG`, `PARTNER`, title, logo, accent, data), then **calibrate by overlay**: refill the template with one published example's own text/logos, lay it over the original, and fix discrepancies until they match cleanly.

4. **Pre-Reveal Gates & Checks.**
   - **Tier 2-3 before full polish:** **100% Object Sheet** (inspect every custom/generated object solo at full size) + **1 Adversarial Critic pass** (`tiers-and-media.md` §4).
   - **Series / Ship gate:**
     - `python tools/qa/house_lint.py <project_dir> --out <report_dir>` when a `CONTRACT.json` exists (palette-hue compliance, text density, side-by-side canonical anchor board).
     - Composition rules 1-8 (`modes/qa-and-composition.md`) judged at **100% resolution** at the smallest delivered size.
     - Logos pulled verbatim from brand masters (zero AI warping on official marks).
   - **Silent loops additionally require:**
     - **`tools/qa/loop_check.py <loop.mp4>`** (seam ratio `<= 2.5`, zero 1-frame tile pops, longest hold) and `loop_check.py --png frame0.png frameT.png`.
     - **`tools/qa/strip.py <loop.mp4> --from <t0> --to <t1> --crop x,y,w,h`** across every key action window.
     - **`tools/qa/pacing_check.py --loop`** and **`tools/qa/flicker_check.py`**.
     - **Even video dimensions** for `yuv420p` (`1280x720`, not `1200x675`).

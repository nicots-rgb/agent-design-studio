# Shared Craft Tiers, Media Split & Pre-Build Gates (`studio` + `web-design`)

Single canonical protocol governing **both** `studio` and `web-design`. Read and declare **Step 0** before opening a look library, writing markup, or rendering a single pixel.

---

## Step 0 - Declare the Craft Tier FIRST (Mandatory)

Pick the tier at the top of every brief and state it in one line. **Default rule:** anything **new** with no tier named starts at **Tier 2 (Signature)**. Never silently drop a new creative brief to Tier 1.

| Tier | When to Use | Restraint vs. Ambition | Mandatory Gates (Cannot Skip) |
|---|---|---|---|
| **Tier 1 - Calibrated Floor** | Existing calibrated series (partnership banners, inline blog charts/tables, routine series graphics), plain utility UI, or requests explicitly marked **"quick / simple"**. | Fast, clean, unmistakable brand fit. Safe quiet defaults (`one quiet effect`) apply **only here**. | 1. Load house kit / `CONTRACT.json` (no look draw).<br>2. **Zero crude SVG polygon art** (use `gen_plate.py` with refs for illustrated/photo/character plates, or `drawing-and-rigging.md` curves + 3-value shading).<br>3. One deliberate focal hook + fast draft/series gate (`house_lint.py` / `slop_check.cjs`). |
| **Tier 2 - Signature / Elevated** *(Default for anything new)* | New banners/loops, explainers, concept videos, interactive visualizations/UIs, serious product or feature pages. | Actively swings past generic stock layouts on Pass 1. Coordinates 1-2 real techniques/shaders/recipes around a subject-specific visual mechanism. | 1. **Concept + Media Split** written before layout (Section 2 below).<br>2. **Reference Anchor + Toolkit Pull:** name 1 real reference or drawn look (`look_draw.py`) AND pull at least 1-2 real recipes/shaders/techniques.<br>3. **Pre-Build Gate:** show **2-3 rough direction frames** + **100% Object Sheet** (every custom object at full size) + **Words-Off Test** (explainers) + **1 Adversarial Critic pass** (Section 4) before full build. |
| **Tier 3 - Showpiece / Flagship** | Portfolios, launch hero loops, 3D/Blender/WebGL experiences, flagship films, or whenever the brief asks to **"go all out / stand out"**. | **Lifts all "one quiet effect" caps.** Many coordinated mechanisms (shaders, 3D, camera, lighting, scroll/pointer physics, hybrid plates, sound) serve **one** unmistakable subject-specific idea. | 1. **Divergent Concept Competition** (Section 3 & `skills/web-design/references/showpiece.md`): seeded facet x craft/medium draw -> 4-6 isolated concept writers -> 1 blind judge -> **3-4 live rough prototypes / motion studies shown side-by-side**.<br>2. **Adversarial Critic + Fresh-Eyes Pass** on filmed motion (`strip.py` / screen recordings), never static contact sheets alone. |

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

## Section 3 - Tier 3 Divergent Concept Competition (Stills, Video, 3D & Web)

A look draw gives a **style card** (palette, type, texture), never a **concept**. For any Tier 3 showpiece - web page, flagship loop, hero 3D scene, or signature film - run this competition before building the full deliverable:

1. **Content & constraints pack first:** approved facts, real assets, brand tokens, never-list. Nothing starts without it.
2. **Seeded facet x craft/medium draw:** list 6+ true facets of the subject and 6+ distinct physical/technical craft mechanisms (e.g., halftone proof press, optical prism, architectural blueprint, mechanical split-flap, glass refraction, live oscilloscope). Pair them with a seeded shuffle so concepts start far apart.
3. **4-6 isolated concept writers:** each agent sees only the brief + its one pair and writes a 350-450 word pitch passing the **Swap Test**: *cover the logo and names - could this belong to a competitor unchanged? If yes, reject and rethink.*
4. **1 blind judge:** scores every pitch on *stop-and-look impact*, *belongs only to this subject*, *clarity of message/work*, and *buildability*, selecting 3-4 spread-apart finalists with 1 concrete risk and 1 builder instruction each.
5. **3-4 live rough prototypes shown side by side:** real browser pages (with `?motion=1` for review), real 3-5 s motion studies, or real 100% keyframe stills - never text descriptions. Only the picked direction goes to full production. Full web procedure: `skills/web-design/references/showpiece.md`.

---

## Section 4 - Pre-Reveal Quality Gates (Distinct From Mechanical QA)

Mechanical checkers (`house_lint.py`, `slop_check.cjs`, `pacing_check.py`, `flicker_check.py`) catch broken layout, drift, and determinism bugs. They **cannot** judge taste or explanation. Run these three human-level gates before showing Pass 1:

1. **100% Object Sheet Gate (Tier 1 custom props, all Tier 2-3 pieces):** render every newly created or generated object/character alone at 100% scale on a neutral sheet before placing it in a full scene or film. If any object looks like clip art, a raw polygon, or weaker than official brand assets, regenerate (`nb3`/`sunburst`) or redraw (`drawing-and-rigging.md`) before proceeding.
2. **Words-Off Test (all explainers, storyboards, and hero compositions):** temporarily hide all text labels on the key frames. Can a stranger still tell what the visual mechanism is doing? If removing text turns the frame into meaningless boxes or arrows, redesign the picture - never patch confusion by adding more labels.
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
   `python tools/qa/house_lint.py <project_dir> --out <report_dir>`
   It mechanically verifies palette-hue compliance, text-node density, asset-source integrity, and generates `anchor-board.png` placing every draft frame directly beside the canonical house anchor frames.

# Shared Craft Tiers, Media Split & Pre-Build Gates (`studio` + `web-design`)

Shared production and review guidance for both skills. Resolve the scope of the current request before assigning work.

---

## Step 0 — Choose finish and freedom separately

Use Tier 1 for explicitly simple or calibrated work, Tier 2 by default for new creative work and Tier 3 for exceptional finish. Record the tier and what is settled or open in the brief. A small edit inherits its surrounding quality. Use §3 before dispatch and §4 when reviewing.

| Tier | When to Use | Restraint vs. Ambition | Mandatory Gates (Cannot Skip) |
|---|---|---|---|
| **Tier 1 — Utility** | Known system, quick request, routine series | Go directly to implementation. | House and functional checks. No mandatory draw. |
| **Tier 2 — Signature** | New work by default | Explore the open decision using the subject and the right medium. | Compare alternatives when needed. Apply §4. |
| **Tier 3 — Showpiece** | Portfolio, launch or flagship | Ambitious craft even if the concept is settled. | Explore open questions via §3. Check later material in the real medium and apply §4. |

---

## Section 2 — Choose the production media

Choose the medium by what must stay controllable. During exploration a choice can be provisional. At production assign each layer and its handoff. Preserve original branding, crisp words and real evidence. Avoid crude stand-ins.

**When a scene is also an interface**, Studio owns image quality and Web owns behavior. Agree on a single geometry or projection for the artwork, hit regions, highlights and reflections. Use procedural Canvas or WebGL for responsive geometry and light, a generated plate for stable detail, and live text or controls where useful. A mixed scene can use all three. Test the largest close-up, occlusion and the return. Separate ambient time from user-controlled progress. Film exports still use deterministic time.

**Image output.** For a generated still use an available image tool with the needed references, edits and rights. With `gen_plate.py nb3`, the default expects one final image. For several, pass `--expect-images 3 --out new-folder` with the desired count and a new directory. This validates the response and saves PNGs plus an ordered manifest. It cannot force the provider to return layers. Before relying on separation, check alpha, registration, edge halos, exposed background and recomposition at the intended travel and crop.

| Visual Element | Canonical Engine | How to Run / Start |
|---|---|---|
| **Characters/mascots (non-rigged scenes), editorial illustrations, photoreal scenes, holiday/mood backgrounds, rich textures, surgical fixes on existing stills** | **`gemini-nano-banana-3`** (default: best multi-ref fidelity + surgical edits, 1K/2K/4K) or **`gpt-image-2.6-sunburst`** (art-directed illustration & moody lighting) | `python tools/image/gen_plate.py nb3\|sunburst --prompt "..." --refs <brand_or_char.png> --out plate-v1.png` (composite sharp logos & typography in code over the plate). |
| **Razor-sharp typography, brand logos, data tables/charts, UI overlays, deterministic timelines** | **HyperFrames** (HTML/CSS/SVG + GSAP `render(t)`) or plain HTML/CSS (`web-design`) | Official brand files verbatim; never redraw a logo. For hybrid cards/banners, generate the visual plate with `nb3`/`sunburst` and overlay typography + brand mark cleanly in code. |
| **Rigged 2D mascot animation & crafted vector props** | **HyperFrames SVG** obeying **`drawing-and-rigging.md`** | Catmull-Rom/Bezier curves, silhouette-first, 3-value shading, directional light, contact shadows, SVG part-rigging with limb length locked to `0.90-1.15x` rest, verified with `strip.py` + `loop_check.py`. |
| **Live tactile shaders, halftone/dither press, fluted glass, liquid metal, grain, interactive WebGL** | **`paper-shaders` + `three.js`** | Use proven fragment shaders (`halftone-dots`, `halftone-cmyk`, `dithering`, `image-dithering`, `fluted-glass`, `liquid-metal`, `grain-gradient`, `paper-texture`, `god-rays`, `water`) in both `web-design` and HyperFrames `studio` pieces. |
| **Modelled 3D (materials, lighting, OptiX bakes, product renders)** | **Blender Cycles OptiX** | Dedicated GPU host; state explicitly rather than faking Cycles in flat WebGL. |
| **Hand-painted watercolour / ink / picture books** | **`ClaudeAnimationBase`** (`p5.js` + `p5.brush`) | See `DEPENDENCIES.md`. |

---

## Section 3 — When a creative decision is open

**At dispatch, identify who owns the next decision.** The tier sets the finish. The brief determines how much is open. Apply this distinction before the production instructions in either skill.

- **Settled.** Implement the request directly, even on a flagship. Preserve its system and test the change where it lives. Skip exploration.
- **One open question.** Hold the rest constant. Compare just the uncertain part if there is a real choice. A headline test keeps the crop, a light test keeps the subject, a timing test plays the cut.
- **Open premise.** When the premise is open and alternatives are requested or the work is flagship, give at least one maker a chance to interpret the subject before the director supplies a solution. A single modest commission can start with one idea. Respect the requested number of outputs.

### Brief for independent exploration

> Here is the audience, desired outcome, actual material, required facts and credits, rights, delivery constraints and what is already approved. You decide what to emphasize and how. Show the smallest piece that lets someone experience your idea with real content. Include a later consequence if the idea unfolds over time.

Send this before proposed section maps, new design tokens, effect recipes, examples of previous winners or lists of stylistic tells. Keep genuine brand requirements, exclusions, accessibility and platform constraints from the start. If one is missing, use a labelled assumption where safe. Give implementation assignments the chosen direction and concrete constraints. Separate builders implementing one director's plans count as one creative source. Use independent sessions only when available and authorized. When working solo, describe the alternatives as your own.

Another interpretation can start with a reference, an unfamiliar material, a different audience perspective or a reversed assumption. Study references through their endings. Use a look draw for an open look, keep the seed and exploration slug, and record the pick. Recipes are available whenever a maker has a reason to use them. If studies converge, change one starting assumption in the weaker study before investing in full builds.

### Develop a selected idea

Test the relationship most likely to break. In a sequence, join an opening to one substantive example and a second, different beat. In a still, try the hardest real copy or crop at delivery size. If repeated embellishments miss a quality, explore it where it belongs most naturally, then carry back only what helped. Preserve a useful comparison point. Scale up once the premise carries the material.

**Examples across scopes.** Fix a contrast problem in a lavish production by changing and testing just the affected states. Compare two crops of the same photo for a custom cover. For an open film about precision, one maker might start with rhythm and another with an observed detail. Play the cut through the moment precision matters. A silent poster can establish the same quality through spacing alone.

**Feedback record.** Keep the artifact, the stated reason, what was approved and what stays open. Mark inferences separately. A compliment alone never locks a component. A rejected execution alone never bans a category.

---

## Section 4 — Judge the work in its medium

**Inspect each piece on its own first.** Look at composition, hierarchy, detail, rhythm and finish at actual use size. Would the intended audience want to stay with it? Novelty earns no automatic credit. Inspect reusable props, cutouts, characters and identity assets separately at 100% when their integrity matters. Judge embedded details in context. Retain required house checks.

**For new Tier 2 or 3 creative drafts, get one fresh read before presentation.** For scoped edits, check the changed behavior and affected states directly. Keep established series review cadence. Give a fresh reviewer the artifact and neutral access instructions first, withholding the interpretation, intended takeaway and interaction path. If working alone, label the self-review. Ask:

> What did you notice first? What do you think happened, who did what, and what made you infer it? What stayed with you? Where relevant, what would you try next? Try it.

Then reveal the job and compare the answer with it. For explanatory imagery try hiding labels. For typography keep the words. For motion play the passage, listen when sound matters, and inspect transitions. For interactive work observe the attempt before demonstrating the control. Protect attribution, preserve source identity and label reconstructions. Flag when an impressive image implies the wrong author or result.

**Only compare a set when alternatives were requested or developed.** A shared message is fine. Compare the experience at corresponding moments. If you could swap the treatments without changing anything important, reopen the common assumption unless that was the deliberate control. A palette study may differ only in color.

**Act on the evidence.** If the intended action or meaning is missed, test a change at the point of failure. If the premise itself failed, revisit it before polishing. Resolve a disagreement with an observable example or user judgment. Keep craft defects, communication and personal preference separate. Limit unattended refinement to one focused pass before showing a labelled draft. Technical checks remain required at their applicable stages and cannot establish taste.

---

## Section 5 - Compaction-Proof Series Rule (Zero Drift Across Long Runs)

Long multi-deliverable sessions inevitably lose prose house-layer rules across context compactions. Prevent drift mechanically:

1. **1 deliverable = 1 fresh lead session** for ongoing video/campaign series. Never run a single lead conversation across multiple weeks of episodes.
2. **Executable `CONTRACT.json` in every series folder** (< 30 lines): binds `tier`, `house_layer`, `allowed_palette_hex`, `max_hue_drift_pct`, `max_text_nodes`, `anchor_frames` (2 canonical approved frames), and `asset_sources`.
3. **Run `house_lint.py` before storyboard approval and before final render:**
   `python tools/qa/house_lint.py <project_dir> --frames <draft_dir> --out <report_dir>`
   It checks PNG hues, visible text where HTML is available and declared asset sources. Review up to four drafts beside two approved frames in `anchor-board.png`.

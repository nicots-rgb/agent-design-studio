---
name: studio
description: Brand-neutral visual and video router for AI coding agents - banners, covers, social cards, charts, animated loops, motion graphics, 3D, and videos. Selects the craft tier, media split, house layer, engine, and mode modules before any code or layout is written.
---

# Studio - Brand-Neutral Visual & Video Router (v2)

One entry point for visual work: stills, graphics, short loops, motion graphics, 3D, and video. Third-party tool packs live read-only outside auto-loading skill folders. Inside an existing project, that project's own files and house layer win for its specifics.

---

## Step 0 — Scope the work before choosing media

Read [the shared guide](references/tiers-and-media.md). Record finish, open decisions and proposed media in the brief.

**Before dispatch**, apply the shared guide §3. Execute settled work directly. For one open choice, vary only that choice. On an open flagship, protect an independent interpretation before supplying new layout, tokens or recipes. Keep the actual constraints. For a settled build, hand over the selected treatment and specific changes. Use the available authorized workflow. A single maker can implement directly.

- **Tier 1.** For calibrated or quick tasks, use the known system directly.
- **Tier 2.** For new work by default, develop a subject idea and select the medium deliberately.
- **Tier 3.** For ambitious work, apply the shared tier guide §3. Scope interpretation separately from finish, compare open alternatives in the actual medium and keep approval specific to the decision.

**Production choices** · See §2 for mixed scenes, including procedural Canvas, generated detail and interactive controls. Keep illustrated plates out of crude inline SVG.
- Illustrated/photoreal/non-rigged character plates & surgical edits -> **`gen_plate.py` (`gemini-nano-banana-3` default, or `gpt-image-2.6-sunburst`)** with official brand/character refs -> composite sharp logos & typography in code.
- Rigged 2D mascot animation & crafted vector props -> **HyperFrames SVG** obeying [`references/drawing-and-rigging.md`](references/drawing-and-rigging.md) (curves, 3-value shading, 0.90-1.15x limb caps).
- Live tactile shaders / WebGL -> `paper-shaders` + `three.js`.
- Modelled 3D / OptiX -> **Blender (GPU host only)**.

---

## 1. Mode & Machine Router (Load Only What This Piece Needs)

| Deliverable type | Load these modules |
|---|---|
| **Still, banner, cover, card, chart, table, poster, thumbnail, or silent loop** | `modes/stills.md` + `modes/qa-and-composition.md` |
| **Motion video** (explainer, UI tutorial, promo, character animation) | `modes/video.md` + `modes/qa-and-composition.md` |
| **Repair or extend an existing shot** | [Shot repair](modes/video.md#3-repairing-a-finished-shot) + `modes/qa-and-composition.md`. For optional motion guides see §4 of video mode. |
| **Modelled 3D / Blender / heavy CUDA** | Route to GPU host (`Blender Cycles OptiX`) + `modes/qa-and-composition.md` |
| **Web page or site** | Hand to `web-design` (`skills/web-design/SKILL.md`). Studio makes the visual assets on it. |

Check machine capabilities first: run 2D, `gen_plate.py`, WebGL/three.js, HyperFrames, and `p5.brush` on your primary workstation; route Blender Cycles OptiX / heavy CUDA renders to an RTX GPU machine rather than approximating Cycles in flat WebGL.

---

## 2. House Layers & Compaction-Proof Series Rule

Read the project's house layer before building. For ongoing series: **1 deliverable = 1 fresh lead session** and verify `CONTRACT.json` with `house_lint.py --contract-only` before storyboarding and the full check before final render. Both require `--out <report_dir>`. See `modes/qa-and-composition.md`.

| Use | House layer pattern |
|---|---|
| **Recurring video series** | `<project>/house-video-language.md` + `CONTRACT.json` (copy from `tools/qa/examples/contract-template.json`) |
| **Brand marketing visuals** | `<brand>/design/README.md`, measured tokens/kits, official master SVG/PNG logos & character sheets |
| **One-offs** | Start from the subject and choose techniques for the open decision. |

**Where fixes go:** Universal visual/tooling fault -> encode as an executable check in `tools/qa/` + 1 line in `modes/qa-and-composition.md`. Brand/series-specific -> that project's house layer.

---

## 3. Universal Non-Negotiables & Engines

- **Deterministic motion builds:** Every video/loop frame is a pure function of `t` (`render(t)`); zero wall-clock timers, unseeded randomness, or live network calls at render time.
- **Draft stage vs. ship stage:** Show the real playable medium early as a labelled draft (quick settings, eye check rules 1-8 + Tier 2/3 pre-reveal gates). Run the full QA gate **once** at approval/ship, or once per version shown to the reviewer on an established series (never on internal WIP renders).
- **Build to be changed & cheapest rung:** Modular parts, thin per-item config, one builder, `STATE.md` + `RULES.md` apart from history; never overwrite `-vN`. Route edits to the cheapest rung (1 config value -> 2 copy/behaviour -> 3 adjust part -> 4 new part -> 5 new layout studies).
- **Brand & visual integrity:** Real brand files verbatim (never redraw a logo); zero crude SVG stand-ins or capsule figures; supersample WebGL (`setPixelRatio(2)`/MSAA).
- **Direction.** Review the real medium at full size. Give implementation builders current decisions and a short delta. Keep one owner for integration. Review comparable work as a set only after judging each piece on its own (§4).
- **Windows browser launch rule (strict, every script):** Never launch installed Chrome/Edge on a blank profile from automated scripts (10 blank-profile launches in 10 min lock a signed-in Windows account via `BadPasswordAttempts`). Node: `tools/qa/chrome_launch.cjs`; Python: `tools/qa/chrome_profile.py`; audit new folders with `tools/qa/browser_launch_audit.py`.

| Need | Engine | Entry point |
|---|---|---|
| Illustrated / photoreal / character plates & surgical edits | **`gemini-nano-banana-3`** (default) / **`gpt-image-2.6-sunburst`** | `tools/image/gen_plate.py` |
| UI tutorials, explainers, stills, loops, rigged SVG, promos | **HyperFrames** | See `DEPENDENCIES.md` |
| Live tactile shaders / halftone / dither / glass / WebGL | **`paper-shaders` + `three.js`** | See `DEPENDENCIES.md` |
| Hand-painted characters, watercolour, picture books | **`ClaudeAnimationBase`** (`p5.js` + `p5.brush`) | See `DEPENDENCIES.md` |
| Named catalog look (avoiding director defaults) | Style draw -> HyperFrames / code | `tools/look/look_draw.py` |
| Modelled 3D (materials, lighting) | **Blender Cycles OptiX** | GPU host |

---

## 4. Module & Reference Index

- `references/tiers-and-media.md` covers craft level, scope of exploration, media choices, review and series consistency.
- `references/drawing-and-rigging.md` - Code-drawing craft standard (curves, silhouette, 3-value shading), SVG character rigging, and worked `plan.md` exemplar.
- `modes/stills.md` - Stills, banners, covers, hybrid plates, charts/tables, and silent loops.
- `modes/video.md` - Motion video, `look_draw.py`, context and asset checks, craft summary.
- `modes/qa-and-composition.md` - 8 composition rules, draft/ship stages, `house_lint.py`, `loop_check.py`, `strip.py`, `pacing_check.py`, `flicker_check.py`, browser launch rule.

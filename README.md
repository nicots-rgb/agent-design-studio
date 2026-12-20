# agent-design-studio

> **Personal software / reference repo.** This is the sanitized version of the dual-skill visual, video, and web design system (`studio` v2 + `web-design` v2) and custom QA tooling I built for my own Windows multi-agent workflow (Claude Code, Codex, and Antigravity). Shared as-is as a readable blueprint and toolkit: browse the architecture, steal the scripts, or adapt the skill files to your own agent harness. It is not packaged as a drop-in cross-platform product, and I am not taking feature requests.

## Why I Built This

When you ask coding agents to build banners, explainer videos, or landing pages, adding long lists of negative rules ("no purple gradients, no overlaps, keep it clean") fixes obvious 2025 AI slop and immediately hits a second ceiling: **clean, compliant, forgettable mediocrity**, or crude inline SVG polygons whenever a brief asks for bespoke illustration. Worse, on long multi-video series, prose style rules decay across context compactions until the model silently drifts off-palette and piles 30 labels onto a slide.

This repo captures the process gates and executable scripts that fixed both problems in practice:

1. **Step 0 Craft Tiering (shared across `studio` and `web-design`):**
   - **Tier 1 (Calibrated Floor):** Existing series kits and plain utility pages. Quiet restraint rules apply *only* here.
   - **Tier 2 (Signature, default for new work)** develops a subject-specific idea, chooses the right medium and applies relevant checks to the result.
   - **Tier 3 (Showpiece / Flagship)** calls for ambitious craft. If direction is open, compare independent interpretations through the middle and ending. Preserve the specific decisions that have been approved.

   **Choosing the scope of exploration** is separate from tier. A finished campaign might need only one interaction repaired. A small exploratory prototype might question the entire route. Try the [shared guide](skills/studio/references/tiers-and-media.md) and [web examples](skills/web-design/references/showpiece.md) for ways to brief alternatives without giving them all the same shape.
2. **Explicit Media Split:** Illustrated, photoreal, or non-rigged character plates route to `tools/image/gen_plate.py` (`gemini-nano-banana-3` or `gpt-image-2.6-sunburst` with official refs), while code handles razor-sharp typography, logos, live shaders, and deterministic `render(t)` animation. Vector props and rigged 2D mascots follow a strict Bezier/Catmull-Rom + 3-value shading + `0.90-1.15x` limb-length floor (`drawing-and-rigging.md`).
3. **Compaction-Proof Series Contracts (`house_lint.py`):** Encodes brand palette hues, text-node density limits, banned `raw_svg` checks, and automatic side-by-side canonical anchor boards in a 25-line `CONTRACT.json` checked by script rather than memory.
4. **Windows Headless Chrome Lockout Fix (`chrome_launch.cjs` + `chrome_profile.py` + `browser_launch_audit.py`):** On Windows, launching installed Chrome or Edge on a brand-new temporary profile triggers a blank-password check (`LogonUser`) that increments `BadPasswordAttempts`; 10 launches in 10 minutes lock the signed-in account. These twin Node/Python launchers lease clean profile slots seeded with the cached `Local State` answer so parallel QA workers cost zero sign-in attempts.

```text
                       Step 0: Declare Tier (1 / 2 / 3) + Media Split
                                             │
                 ┌───────────────────────────┴───────────────────────────┐
                 ▼                                                       ▼
       skills/studio/ (Assets & Video)                       skills/web-design/ (Pages)
   - tiers-and-media.md (shared spine)                  - Step 2 Visitor-Job Content Gate
   - drawing-and-rigging.md (SVG craft)                 - showpiece.md (Tier 3 direction)
   - stills.md / video.md / qa-and-composition.md       - tools/web/slop_check.cjs
                 │                                                       │
                 └───────────────────────────┬───────────────────────────┘
                                             ▼
                        Executable QA & Anti-Drift Tools (tools/)
     gen_plate.py | look_draw.py | house_lint.py | loop_check.py | strip.py
     pacing_check.py | flicker_check.py | slop_check.cjs | chrome_launch/profile
```

## Editing a finished shot

For a local correction, [Studio’s shot repair guide](skills/studio/modes/video.md#3-repairing-a-finished-shot) walks through tracking a surface, protecting other details and checking an edit with FFmpeg and frame strips. It also describes using a rough animation and a matching still as optional references for generated footage. Tracking and generation depend on your own tools.

## Custom Tools Included (`tools/`)

| Script | Language | What It Does |
|---|---|---|
| `tools/qa/house_lint.py` | Python (PIL) | Validates `CONTRACT.json`: catches out-of-palette hue drift on PNGs, HTML text-node bloat, banned `raw_svg` illustrations, and builds a side-by-side `anchor-board.png`. |
| `tools/web/slop_check.cjs` | Node.js | Headless Chrome detector for 16+ dated AI visual tells (`T1-T16`), 17 pack tells (`P1-P17`, incl. shape-assembled SVGs), 14 copy tells (`C1-C14`), and multi-page similarity `compare`. |
| `tools/look/look_draw.py` | Python | Seeded, novelty-weighted style draw (`draw`, `redraw`, `record`, `usage`, `fingerprint`) that stops agents collapsing to one default dark-navy look. |
| `tools/image/gen_plate.py` | Python | Multi-ref plate renderer for Google `gemini-nano-banana-3` (`nb3`) and OpenAI `gpt-image-2.6-sunburst` (`sunburst`) with optional crisp corner logo composite and never-overwrite safety. |
| `tools/qa/loop_check.py` | Python | Checks rendered loops for seam jumps (ratio <= 2.5), single-frame tile pops, long holds, and exact `frame 0 == frame T` PNG periodicity. |
| `tools/qa/strip.py` | Python | Extracts full-framerate cropped motion strips and 100% keyframe crops via `ffmpeg` for frame-by-frame animation review. |
| `tools/qa/pacing_check.py` | Python | Pixel-level dead-gap and flash/hard-cut detector for rendered videos. |
| `tools/qa/flicker_check.py` | Python | 9-frame `A B A B A B A B A` alternating-frame glitch detector for parallel headless render workers. |
| `tools/qa/chrome_launch.cjs` | Node.js | Lockout-safe Windows headless Chrome/Edge slot-leasing launcher for Puppeteer (`0` `BadPasswordAttempts`). |
| `tools/qa/chrome_profile.py` | Python | Python twin of `chrome_launch.cjs` for Playwright (`launch()`, `lease()`, `prepared_dir()`). |
| `tools/qa/browser_launch_audit.py` | Python | Static scanner (`--fix` supported) flagging unsafe blank-profile Chrome/Edge launches across JS/TS/Python/shell scripts. |

External engines orchestrated by the skills (HyperFrames, Three.js, Paper Shaders, GSAP, Blender, FFmpeg) are listed in [`DEPENDENCIES.md`](DEPENDENCIES.md).

## Checking a series

Copy [the template](tools/qa/examples/contract-template.json) to `project/CONTRACT.json`. Set `house_layer` to your style guide and `anchor_frames` to two distinct approved frames. Paths in the contract resolve from the project directory. Run these commands from the repository root.

```bash
python tools/qa/house_lint.py project --contract-only --out reports/plan
python tools/qa/house_lint.py project --frames project/frames --out reports/draft
```

The first command checks the declarations and reports `CONTRACT_ONLY`. The second checks PNG hues, counts visible text in supplied or discovered HTML and builds a comparison board for human review. It checks the asset sources you declare. You still need to verify their provenance.

Read `house-lint-report.json` for the current result. Missing evidence, including a single anchor, gives `INCOMPLETE` (exit 2). A rule violation gives `FAIL` (exit 1). For a first episode with no approved anchors, add `--first-episode`. If only the anchors are missing, the draft stays `INCOMPLETE` with exit 0 so you can review it manually.

## Briefing a maker

Start with the decision that is still open. A correction to an approved asset can go straight to the fix. To compare a single choice, hold the other variables steady. For a flagship with an open premise, let an independent interpretation form before prescribing layout and effects. Review real content in its intended medium. Compare the options after evaluating each on its own. The web comparison report warns when one detected section spans several screens.

## Saving image results

The default `nb3` command saves one final PNG. If more images arrive, the command reports a count mismatch instead of silently choosing one. To accept a specific set, choose an unused output directory and supply the expected count.

```sh
python tools/image/gen_plate.py nb3 --prompt-file brief.txt --expect-images 3 --out studies-v1
```

This validates a single response. It does not request extra generations or guarantee layer separation. The directory contains numbered PNGs and `manifest.json` with response order, candidate and part numbers, dimensions and alpha-channel presence. Alternatives from different candidates may be unrelated. Check alignment and transparency before compositing. Multi-image mode refuses `--logo`, `--overwrite` and existing targets. A failed validation may still incur provider charges.

## Running Offline Tests

```bash
pip install -r requirements.txt
python -m unittest discover -s tests -v
```

The test suite runs completely offline (zero API keys, zero network calls, zero browser launches).

## License

MIT (`LICENSE`).

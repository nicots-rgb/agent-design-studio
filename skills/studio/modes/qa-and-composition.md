# Studio Mode: Composition Rules & Verification Gate

Load for **every** deliverable - still, silent loop, or full video. Brand-neutral invariants across every tier, house layer, and engine. Numbers assume a `1080 px` wide frame; scale proportionally.

---

## 1. The 8 Base Composition Rules

1. **Clearance.** Separate elements never touch or cross. Minimum **24 px** between any two, measured from ink (descenders/ascenders count; glows/shadows do not). Between a key word and an object directly above/below: at least **25% of the key word's font size**.
2. **Containment.** Anything inside a panel, card, or outline sits fully inside with `>= 24 px` border margin, or fully outside with the clearance gap. Outlines never pass over or under text or pictures.
3. **Rhythm.** Stack gaps are equal or cleanly two-tiered: tight inside a group (label + figure), loose between groups (`>= 2x` tight). Spend spare room on wider inter-group gaps and larger visuals first; split leftover margin evenly.
4. **Centring and alignment (move at most once).** Centre each group in its area unless another element occupies space beside it *at that moment*. Move in one gesture tied to a newcomer's arrival. Stacked groups share an exact centre line or edge; a 4-40 px offset is a fault.
5. **Safe area discipline.** Keep safe areas centred and no tighter than target platforms require; never compose to a lopsided off-centre box.
6. **Judge at full size.** Review key frames at 100% resolution (never contact sheets alone).
7. **Measure, don't just eyeball.** Use automated layout/ink measurement alongside visual inspection; inspect every generated crop and fix real faults rather than weakening thresholds.
8. **Mask edges sit on whole pixels.** Fractional pixel mask edges print 1-px dashed slivers in headless browser video renders. Round mask rects and parent offsets to whole pixels and leave several px of margin beyond glyph ink.

---

## 2. Verification Stages: Draft, Ship & Pre-Reveal Taste Gates

### Two Distinct Kinds of Check
- **Mechanical checks** (`house_lint.py`, `loop_check.py`, `pacing_check.py`, `flicker_check.py`, `slop_check.cjs`, `browser_launch_audit.py`): catch breakage, palette drift, seams, dead gaps, flicker glitches, and unsafe browser launches.
- **Taste & comprehension gates** (`tiers-and-media.md` §4): **100% Object Sheet**, **Words-Off Test**, **Adversarial Critic Pass** (Tier 2-3 before v1 review), and **Fresh-Eyes Viewer Pass** (shipped videos). Mechanical checks passing NEVER proves a piece is distinct or good.

### Tool Commands
- **Compaction-proof house contract:** `python tools/qa/house_lint.py <project_dir> --frames <draft_dir> --out <report_dir>`
  Use `--contract-only` in place of `--frames <draft_dir>` before drafts exist. Supply two approved anchor files for visual review. A first episode without anchors can use `--first-episode` for manual review. Check the [result codes](../../../README.md#checking-a-series) and require `PASS` for a complete check.
- **Loop seam & 1-frame pop check:** `python tools/qa/loop_check.py <file.mp4>` (and `--png <frame0.png> <frameT.png>`)
- **Frame-by-frame motion strip:** `python tools/qa/strip.py <file.mp4> --from <t0> --to <t1> --crop x,y,w,h`
- **Pacing (dead gaps & flashes):** `python tools/qa/pacing_check.py <file.mp4> [--loop] [--max-gap 2] [--min-change 0.001]`
- **Alternating-frame worker flicker:** `python tools/qa/flicker_check.py <file.mp4>`
- **Windows headless browser launch audit:** `python tools/qa/browser_launch_audit.py <folder> [--fix]`

### Windows Browser Launch Rule (Every Script, Every Project)
Never start installed Chrome or Edge on a brand-new profile from an automated script on Windows. Each blank-profile launch calls `LogonUser` with an empty password, incrementing `BadPasswordAttempts`; 10 launches in 10 minutes lock the signed-in Windows account.
- **Node:** `const { launch } = require("./tools/qa/chrome_launch.cjs");`
- **Python:** `from chrome_profile import launch, lease`
- Playwright's bundled `chrome-headless-shell` costs 0 sign-in attempts. Audit any new folder with `browser_launch_audit.py`.

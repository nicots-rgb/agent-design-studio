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

## 3. Repairing a finished shot

Use this when the picture is already baked into footage. If the original text, material or camera is still editable, change it at source. For a wrong action, viewpoint or perspective, rework the shot. For a good take with one bad detail, preserve the take.

1. **Define the edit.** Keep the original. Mark the start and exclusive end frame, intended change, allowed area including any glow or shadow, and one nearby detail that must stay untouched. Preserve the source timing, framing, color handling and audio unless the brief changes them.
2. **Prove the hardest moment first.** Try the fastest move or an occlusion at delivery size. For a locked shot use a fixed mask. For motion, keyframe or track stable features on the surface. Fit four corners for a flat sign, use a mesh or separate patches for a curved surface. Split at cuts, mask foreground crossings and reacquire after occlusion. Save the track and masks by frame so revisions are repeatable.
3. **Composite only the change.** Use the existing compositor, FFmpeg or a small shot-specific script. Keep placement, color and timing adjustable. Match focus, grain, motion blur and lighting to the surrounding image. Inspect the mask by itself in motion.

| Problem | Treatment | Failure to check |
|---|---|---|
| Bad lettering or logo | Rebuild the clean surface under the old mark, then project approved artwork onto it. Preserve reflections and foreground objects. | Old letters peek through, edges slide or a passing hand vanishes. |
| Selective recolor | Limit the color selection to the tracked object. Preserve shading and explicitly protect similar colors nearby. | A warm window turns blue along with the painted panel. |
| Added effect | Anchor the effect to scene geometry. Give reflected light a separate, bounded mask. | The effect floats or lights an object behind an obstruction. |
| Short extension | If motion has settled, extend the last clean frame with restrained movement on separate depth layers. Plan the sound tail and new duration. | A moving camera, face or shadow freezes at the join. Use a new shot or cut earlier if motion must continue. |

**Check the repair.** Play through both boundaries at normal speed. Inspect the first and last edited frames, adjacent untouched frames and the hardest crossing at 100%. Compare the original and repair before lossy encoding, in the same color space on the same frame grid. Look for changes outside the allowed area and for flicker, drift or missing texture inside it. If tracking slips, split the repair or return to source.

For a quick difference view, use matched lossless SDR inputs of equal length and dimensions. Black means identical pixels after conversion. Bright traces show where to inspect. A difference inside the mask alone cannot establish that the edit looks right. Run from the repository root or supply the full path to `strip.py`.

```sh
ffmpeg -n -i original.mkv -i repaired.mkv -filter_complex "[0:v]format=gbrp,setpts=PTS-STARTPTS[a];[1:v]format=gbrp,setpts=PTS-STARTPTS[b];[a][b]blend=all_mode=difference" -an -c:v ffv1 difference.mkv
python tools/qa/strip.py difference.mkv --from 0.3 --to 0.8 --out difference.png
```

Adjust the example times to the edit. For compressed inputs compare with an unchanged export through the same pipeline to distinguish encoding noise. Check the final encode for sync and unintended changes in length.

## 4. Motion guides for generated shots

Optional reference for a project that already permits a video model with video and image inputs. Check permission to upload the references and the cost before making a request. Keep the approved take as a fixed input for editing.

- Build a cheap timed animation of the difficult beat with the intended crop, camera path, relative depth, action and holds. Use distinct colors to separate objects. Revise the motion while it is editable.
- Choose a frame where the subject and perspective are clear. Create a styled still from that exact view. Check its silhouette, horizon and contact points against the rough. Keep precise text, logos and factual UI as separate approved elements.
- When authorized, use the animation to guide movement and the still to guide appearance. Compare the returned clip alongside the rough at the start, key action and landing, then play the full transition. Treat timing and geometry as approximate. Repair local defects with §3. If the action drifts, revise the guide or keep deterministic motion for that shot.

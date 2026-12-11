# Drawing in Code, Character Rigging & Worked Plan Exemplar

Applies to **every** code-drawn prop, illustration, or rigged character in `studio` across all tiers.

> **Media Split check first (`tiers-and-media.md` §2):** If a scene needs photoreal art, painterly illustration, rich environments, or a non-rigged character still, generate the plate with `tools/image/gen_plate.py` (`gemini-nano-banana-3` or `gpt-image-2.6-sunburst` + official refs) and overlay crisp typography/logos in code. Use the code-drawing standard below when an asset genuinely needs vector crispness, programmatic geometry, or frame-by-frame rigged animation.

---

## 1. Drawing in Code: The Craft Standard

- **Curves, not shapes.** Draw organic or crafted objects as SVG paths with curves. Write small helpers once per project: a smooth closed path through points (Catmull-Rom or cubic Bezier), a rounded organic blob, a tapered tube along a curve (limbs, antlers, runners, ribbons), and a seeded PRNG. Rectangles, ellipses, and straight-sided polygons are construction blocks at most, never the finished object.
- **Silhouette first.** Every object must be recognisable from its filled silhouette alone, at thumbnail size, by someone who has never seen the brief.
- **Colour and directional light.** Give each crafted object at least a **3-value lighting stack**: base colour, one shade, and one highlight, with light coming from one consistent side across the whole scene (top-left default). Match the house/mascot line weight and finish; echo brand accents sparingly on props to unify the scene.
- **Details that make it read.** Never stop at an icon outline: a sleigh needs curled runners, trim, and a side panel; a gift needs a shaded face, ribbon, and bow; snow needs white with a cool blue shade and soft highlight.
- **Ground and depth.** Nothing floats unless it flies. Every standing prop sits on a surface with a soft contact shadow. Background layers sit slightly higher, smaller, cooler, and hazier; the hero sits in front, largest and crisply lit.
- **Staging (one hero, generous air).** Pick ONE hero subject. Group supporting cast logically and keep 50-70% clean negative space; never scatter props to fill empty room.
- **Particles (snow, sparks, confetti).** Place with a seeded PRNG across 2-3 depth layers (far: small/slow/dim; near: larger/softer), never on a regular grid. For loops, every drifting particle travels an integer number of wraps per loop, and one-off bursts clear before frame `T`.
- **Loose materials (snow heaps, sand, smoke, clouds).** Build as a cluster of irregular rounded lumps of varied sizes, never one rigid straight-edged polygon. In motion, lumps jostle, squash/stretch along the arc, and shed bits before breaking apart.
- **The bar:** professional flat/editorial illustration. If a drawn prop looks like clip art next to official brand assets, redo it or replace it with a generated plate.

---

## 2. Rigging Characters & Mascots

- **Official art only.** Start strictly from official brand SVG/PNG masters. Never redraw a mascot from memory or text description, and never edit the face geometry.
- **Still placement is the floor, not the ceiling.** When a loop or video calls for a character to act (scoop, wave, hop, point, cheer), rig the official SVG rather than pasting a static PNG and bobbing it.
- **SVG part-rigging:**
  1. Inspect the official SVG `<path>` elements and map every part by `id`, colour, and bounding box.
  2. Group the **head unit** (head, eyes, ears) to move, tilt, and scale as one locked piece; only ears, whiskers, or hat pompoms may swing subtly about their roots as secondary motion. A blink (lid in the head's own colour) is the only permitted face change.
  3. Pivot torso, arms, legs, and tail around true anatomical joints (neck, shoulders, hips, tail root). If rotating an original limb breaks its silhouette in an extreme pose, rebuild that limb in the exact stroke/fill/paw geometry with accent marks clipped to it.
- **Enforce anatomical proportions mechanically.** Keep shoulder-to-hand (and hip-to-foot) length within **`0.90x` to `1.15x`** of rest length on every single frame. Get extra reach from the body (lean, crouch, shoulder lift, hop). Log min/max limb lengths across all frames during build and fail if exceeded.
- **Core animation principles:**
  - Written beat sheet with exact timestamps before coding.
  - Anticipation before every major action; gentle squash and stretch; movement along curved arcs (never robotic straight lines); ease-in/out with subtle overshoot and settle.
  - **Deterministic damped springs** for lagging secondary motion (tail, ears, hat pompom): pre-simulate once at load with fixed timestep + 2 warm-up loops, store in a lookup table, and sample by `t` so `render(t)` stays 100% pure and seamless.
  - Log hand/paw `(x, y)` per frame across every action to verify zero unplanned jitter or mid-reach reversals.
- **Held objects & layer order:** a held object stays ONE continuous element from pickup through release, stays clear of the character's face/eyes, and follows explicit per-beat z-order (e.g., snowbank front lip masking paws while digging).
- **Mandatory motion checks:** run `tools/qa/loop_check.py <video.mp4>` (seam + 1-frame pops + holds) AND `tools/qa/strip.py <video.mp4> --from <t0> --to <t1> --crop x,y,w,h` across every action window to inspect frame by frame before review.

---

## 3. Worked Plan Exemplar (The Specificity Bar for `plan.md`)

Write a 1-page `plan.md` at this level of concreteness **before** opening code on any Tier 2-3 motion or illustrated build (example: an 8-second seasonal mascot loop):

- **Brief & Tier:** Tier 2 Signature, 8.0 s seamless loop (`1920x1080` + `1280x720`, 30 fps + silent export). Deep navy ground `#1E2142`. Official white logo top-left; locked headline typography on left; text stays still.
- **Media split:** Official logo + typography in HTML/CSS; rigged mascot from official vector master; sleigh, supporting props, snow drifts, and snowbank drawn via Bezier/Catmull-Rom SVG helpers with 3-value shading.
- **Cast & depth staging:** Scene grouped right (`x 1000-1880`), nothing clipped by frame edge. Hero: rigged mascot in foreground with seasonal hat. Supporting cast one step back (`scale 0.86`, cool haze): crafted sled with curled runners + scrollwork, harnessed companion prop (idle blink/ear flick, turns head toward burst at `3.42 s`), gifts in brand palette. Ground: 3 layered snow drifts + scoopable snowbank beside hero.
- **Rig constraints:** Head unit locked at neck pivot; chunky standing torso; tapered-tube arms with clipped accents capped at `0.90-1.13x` rest length; pre-simulated damped springs on tail, ears, and hat pompom.
- **Beat sheet:**
  - `0.00-1.20 s` Idle bounce, tail sway, blink at `0.72 s`.
  - `1.20-2.00 s` Anticipation: looks down at snowbank and crouches.
  - `2.04-2.34 s` Both hands dig into bank (bank front lip masks tips; snowbank dents).
  - `2.34-2.95 s` Lifts irregular multi-lump snow heap in front of torso, swings upward beside head (never crossing face).
  - `2.95-3.56 s` Release + small hop; heap arcs continuously upward shedding flakes.
  - `3.46-5.40 s` Burst into soft puff + ~170 mixed flakes + 9 gold glints drifting down; background companion turns to watch (`3.42 s`).
  - `3.98-5.95 s` Cheer + mini hop; settles back to exact idle pose by `7.00-8.00 s` (all thrown flakes cleared before `7.20 s`).
- **Ambient particles:** 3 depth layers (80 far, 44 mid, 9 near), seeded PRNG, exact integer wrap per 8.0 s.
- **Verification plan:** `loop_check.py` on MP4 and `snapshot --at 0,8`; `strip.py` frame strip `1.8-4.2 s` cropped on hero; 100% crops at key beats; limb-length log; side-by-side comparison against past series posts.

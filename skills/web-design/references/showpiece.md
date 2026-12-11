# Showpiece Sites (Tier 3): How a Concept Is Found, Shown, and Built

Canonical **Tier 3 (Showpiece)** protocol (paired with `skills/studio/references/tiers-and-media.md`). Use for any site or flagship visual that must make a stranger stop and look: portfolios, showcases, launch pages, hero loops, or anything meant to stand out. Plain utility pages follow Tier 1; standard new pages follow Tier 2 (Signature).

---

## 1. What a Showpiece Is

One made thing - an object, a process, or a world - built from the subject's own material, with one idea carried through the load, the first screen, the idle state, the pointer, the scroll, the work, every later section, and optional sound. Many coordinated mechanisms serve that one idea. All Tier 1 "one quiet effect" limits are lifted.

A look card from a style draw gives a **style**, never a **concept**. The measure for every draft: *would a stranger who lands on it stop, watch, and want to touch it? Does the thing on screen belong to this subject and nobody else? Can the work still be read?* "Passes the checks" and "does not look machine-made" are the floor, never the verdict.

---

## 2. The Competition Steps (Before Any Full Site Build)

The director does not pick the concept from habit, for the same reason the director does not pick the look:

1. **Content pack and rules first.** Approved words, real numbers, real work images, and the never-list live in files before any writer starts.
2. **Seeded facet x craft draw.** List 6+ true facets of the subject (what is true of this person or product and few others) and 6+ distinct physical/technical craft processes (halftone proof press, optical prism, architectural blueprint, mechanical split-flap, glass refraction, live oscilloscope). A seeded shuffle pairs them, one pair per writer, so concepts start far apart.
3. **Six isolated concept writers.** Each subagent sees only the writer brief and its single pair, writing a 450-word pitch to a fixed outline: name & idea, the made thing in the first screen, what it says about the subject, how the idea carries through each section, how the work stays readable, the look, the build & hardest part, and failure risks. Core test: *would this fit another person or company unchanged?*
4. **One blind judge.** An isolated agent scores all 6 pitches on *stop and look*, *uniquely theirs*, *conveys the work*, and *finishable in one session*, selecting 4 spread-apart finalists with 1 concrete risk and 1 builder instruction each.
5. **Four isolated builders.** Each builds a live prototype showing the load, first screen, idle, pointer/touch response, first scroll beat, and real content. Each films its own page with GPU rendering and inspects stills across 3 rounds before handing back.
6. **One director pass per demo.** Open every builder's stills as a stranger, send 1 concise fix list per demo (never spiral past 2 unattended passes).
7. **Show all four side by side.** Present one combined 4-up video, individual clips, and live links carrying `?motion=1` (for browser panes that default to reduced motion). Sameness and strength both show only side by side.

---

## 3. From the Picked Demo to the Full Site

- **Preserve what won:** Copy the picked demo into a new folder and keep its approved first screen untouched (compare frames against the original demo recording).
- **Carry the idea into every section:** A section that drops back to plain text on the demo's background has broken the spell. Name each section's manifestation of the idea - including a strong closing moment - in `BUILD-BRIEF.md`.
- **Two clarity rules learned on real builds:**
  - **A picture that carries information comes to rest clear.** A shader/halftone/ASCII treatment is how the picture arrives or answers the pointer; leaving real portfolio images permanently obscured trades clarity for style.
  - **Anything that opens says so.** A card that opens a case study or link needs a visible control, never just an underline on hover.
- **Visitor-Job Content Audit before review:** Audit every line as a cold visitor: (1) whose result is this number, (2) does visual weight match importance, (3) cut lines that narrate the page's own effect, (4) figure + sentence read cleanly aloud, (5) explain what each company does in one clause, (6) verify links live (YouTube videos via `oembed`, not HTTP 200), (7) confirm each section has one clear job with zero duplicate timelines.
- **Compose phone (`390x844`) and tablet (`820x1180`) on purpose:** Touch replaces hover; fixed overlays get dedicated phone layout space; reduced motion and no-WebGL render every section cleanly in its finished still state.

---

## 4. Faults to Catch in First Builds

- Faint timid scenes with flat default light, or the over-correction of noisy texture directly behind reading text (always keep a calm reading zone).
- Small timid object floating in an empty viewport - fill the composition with confidence.
- Materials that read as the wrong material (give builders the visual intent, never rigid micro-dimensions).
- First drag or click wiping out the strongest view of the piece.
- Reusable building blocks: combine proven GPU fragment shaders (`paper-shaders`: `halftone-dots`, `halftone-cmyk`, `dithering`, `image-dithering`, `fluted-glass`, `liquid-metal`, `grain-gradient`, `paper-texture`, `god-rays`, `water`) with pinned `three.js` and `GSAP` rather than inventing every effect from zero.

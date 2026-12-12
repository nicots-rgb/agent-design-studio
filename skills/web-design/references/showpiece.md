# Showpiece Sites (Tier 3): How a Concept Is Found, Shown, and Built

Canonical **Tier 3 (Showpiece)** protocol (paired with `skills/studio/references/tiers-and-media.md`). Use for any site or flagship visual that must make a stranger stop and look: portfolios, showcases, launch pages, hero loops, or anything meant to stand out. Plain utility pages follow Tier 1; standard new pages follow Tier 2 (Signature).

---

## 1. What holds a showpiece together

A visitor should discover something particular about this subject and still be able to do the job they came for. Coherence can come from writing, pace, atmosphere, navigation, a material, a world or something nobody has catalogued yet. A long pause, a familiar button and an extravagant scene can all be good decisions. No compulsory skeleton or motion quota.

## 2. From the brief to alternatives

Use the shared direction process in the studio tiers guide §3. For an open portfolio or launch, use the following checks.

- Give independent builders the content, rights, audience and explicit decisions. Leave structure, first action, scale and artistic premise open wherever the brief allows. Separate an approved information requirement from a suggested arrangement. Let a native approach form before looking up effects. Use the library to solve a particular craft problem.
- Build a real route from arrival through a substantial piece of evidence to a later beat. Test entry halfway down, going back, moving quickly, touch, keyboard and reduced motion. A prototype can sample content if the brief allows it. Real controls must work.
- Inspect the opening, a transition, middle and ending at desktop and phone widths. Record a representative sequence per direction when motion matters. Compare what the visitor actually experiences at the same point across drafts. If only the surface changes, reopen the shared assumption.
- Present the working routes side by side with direct links and a concrete tradeoff for each. Note the user's stated reason, scope and open questions in the feedback record. Keep earlier rounds intact.

## 3. From the Picked Demo to the Full Site

- **Scope approval.** Keep previous work intact. Preserve the choices explicitly approved in this branch. Record the reason for each response and what remains open.
- **Review beyond the opening.** Give each part a purpose. A quiet reading passage can be a deliberate choice.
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

# External Dependencies & Orchestrated Engines

`agent-design-studio` contains only my own skill routing architecture and custom QA/look/plate scripts. Third-party rendering engines, shader packs, and browser runtimes stay out of this repository so licensing stays clean and the repo stays small.

| Layer | External Tool / Library | Role in the Pipeline |
|---|---|---|
| Deterministic video & motion | **HyperFrames** + **GSAP** + **FFmpeg / ffprobe** | Pure `render(t)` HTML/SVG/WebGL video rendering, snapshots, and MP4/GIF export. |
| Live web shaders & 3D | **`three.js`**, **Paper Shaders** (`halftone-dots`, `dithering`, `fluted-glass`, `liquid-metal`, `grain-gradient`, `paper-texture`, etc.), **Lenis** | Tier 2 and Tier 3 live hero surfaces, halftone/dither press effects, and interactive WebGL objects. |
| Generative image plates | **Google `gemini-nano-banana-3`** & **OpenAI `gpt-image-2.6-sunburst`** | Called via `tools/image/gen_plate.py` (`GEMINI_API_KEY` / `OPENAI_API_KEY`) for photoreal, illustrated, or multi-ref character plates so agents stop hand-coding crude SVG illustrations. |
| Hand-painted animation | **ClaudeAnimationBase** (`p5.js` + `p5.brush`) | Watercolour, ink, and picture-book style animation. |
| Modelled 3D | **Blender (Cycles OptiX / NVENC)** | Optional RTX GPU host tier for physically based product/scene renders. |
| Headless browser checks | **Node.js 22+**, **`puppeteer-core`**, **Playwright** | Required for `tools/web/slop_check.cjs` and browser captures. On Windows, route installed Chrome/Edge launches through `tools/qa/chrome_launch.cjs` or `tools/qa/chrome_profile.py`. |

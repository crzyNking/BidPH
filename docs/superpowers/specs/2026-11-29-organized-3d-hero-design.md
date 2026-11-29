# Design: Clean Organized 3D Hero (all subjects, Three.js)

## Intent & why
Add tasteful 3D to BidPH's home hero without touching bidding, layout, or editorial identity. One organized scene reading as "good finds," fast and safe on all devices. User chose **all** subjects, arranged cleanly and organized.

## Goals
- One lazy-loaded Three.js scene in home hero, layered behind existing DOM text/buttons; DOM stays interactive.
- **All four subjects included**, arranged on a clean organized gallery-stage grid: **auction gavel**, **3D PHP peso coin** (embossed ₱), **market vitrine** (glass + good find), **custom Blender-generated model**.
- On-brand navy/blue, soft studio lighting, slow auto-rotation + gentle pointer parallax, gentle float, floating `LIVE` / `₱` / `ENDING SOON` chips.
- `prefers-reduced-motion` → static frame; silent fallback to current 2D `hero-art` if WebGL unavailable; mobile-safe; performance-capped.

## Non-goals / anti-goals
- Not a full immersive 3D marketplace; not per-listing 3D turntable; no change to auction logic/bidding/routing/CSS architecture; no required network asset for core rendering.

## Constraints
- React 19 + Vite 8 + TS strict; add `three` normal npm dep; `@appdeploy/client` untouched; don't break AppDeploy; no image-input visual self-check → verify via WebGL screenshot + DOM + build.
- Keep `z-index` scale; canvas `aria-hidden`, `pointer-events:none`; `ResizeObserver`; `visibilitychange` pause; `dispose()` on unmount; DPR cap; reduced poly on mobile.

## Approaches
1. **Organized multi-subject 3D hero (chosen).**
2. Per-listing 3D turntable — excluded.
3. Full immersive 3D marketplace — excluded.

## The how (calls)
- **Subjects & layout:** tidy 2×2 gallery stage on pedestal grid (single tidy shelf on mobile); gavel + coin + vitrine procedural; 4th slot custom model.
- **Custom model:** generate stylized "good find" via Blender MCP → `public/models/good-find.glb`; `GLTFLoader`; procedural placeholder fallback.
- **Component:** `src/components/Hero3D.tsx` + `hero3d-scene.ts` + `Hero3D.css`; `React.lazy`+`Suspense`; `ACESFilmicToneMapping`; `RoomEnvironment`; reduced-motion + fallback; `onError`.
- **Dependency:** `three`; lockfile; `APPDEPLOY_LOCAL_STUB=1` build verified.

## Left to builder
Exact procedural dimensions, easing, light intensities, Blender shape, reduced-motion frame.

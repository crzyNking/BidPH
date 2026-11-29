# Organized 3D Hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a clean, organized Three.js 3D hero scene to BidPH's home hero containing **all four** subjects (auction gavel, 3D PHP peso coin, market vitrine, custom Blender-generated model) on a tidy gallery stage, layered behind existing DOM content, fully safe on all devices.

**Architecture:** A single lazy-loaded `<Hero3D/>` React component renders a `THREE.WebGLRenderer` canvas into an absolutely-positioned `aria-hidden` layer inside `.hero-art`. Subjects are built procedurally (no required external assets) plus one optional `.glb`. Everything is isolated; existing 2D `.hero-art` remains as automatic fallback. No app logic changes.

**Tech Stack:** React 19, Vite 8, TypeScript strict, `three` (added npm dependency), `THREE.GLTFLoader`, Blender MCP for optional `.glb` generation.

**Spec:** `docs/superpowers/specs/2026-11-29-organized-3d-hero-design.md` (approved)

## Global Constraints

- React 19 + Vite 8 + TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`; `npx tsc --noEmit` must pass.
- `@appdeploy/client` untouched; not an npm dependency; production build uses `APPDEPLOY_LOCAL_STUB=1 npm run build` locally; AppDeploy injection unaffected.
- Canvas `aria-hidden`, `pointer-events:none`, behind content; never blocks DOM interaction; keeps `z-index` scale intact.
- `prefers-reduced-motion: reduce` â†’ render a single static frame, no animation.
- WebGL unavailable / context lost / any error â†’ render nothing extra (existing 2D `.hero-art` shows); never throw to React tree.
- `devicePixelRatio` capped; lower poly + smaller canvas on mobile; pause `requestAnimationFrame` on `visibilitychange`; `dispose()` all GPU resources on unmount; `ResizeObserver`.
- No image-input visual self-check available; verify via headless screenshot + DOM + zero console errors + typecheck + build.
- `three` types: use `@types/three` if `three` doesn't ship its own (it ships its own types).

## Review Focus

1. **No WebGL / headless / old device:** component must silently fall back to 2D hero; no console errors; app still renders.
2. **`prefers-reduced-motion`:** no continuous animation; static organized frame; motion listener updates live.
3. **Memory/GPU leaks on route change/unmount + HMR:** `dispose()` geometries, materials, textures, renderer, environment; cancel RAF; remove listeners/observers.
4. **Missing `.glb` asset:** custom-model slot must render procedural placeholder; page never breaks if `public/models/â€¦glb` 404s.
5. **Mobile + `devicePixelRatio` + tiny canvas:** no horizontal overflow; capped DPR; simplified scene; no perf catastrophe.

---


## File Structure

- Create `src/components/Hero3D.tsx` — isolated Three.js hero scene; procedural subjects + optional `.glb`; motion/fallback/dispose logic. One clear responsibility.
- Create `src/components/hero3d-scene.ts` — pure scene-building helpers (no React): `buildGavel`, `buildPesoCoin`, `buildVitrine`, `buildOrganizedStage`, `buildCustomSlot`, `disposeObject`. Keeps `Hero3D.tsx` small.
- Create `src/components/Hero3D.css` — `.hero-3d` layer styling + chip layout + fallback hide; imported by `Hero3D.tsx`.
- Modify `src/App.tsx` — render `<Hero3D/>` inside `.hero-art` (lazy + Suspense); keep existing 2D art as fallback; no other changes.
- Modify `package.json` / `package-lock.json` — add `three`.
- Create `public/models/good-find.glb` — optional custom model (Blender MCP); procedural fallback if absent. Create `public/models/.gitkeep`.
- No changes to `src/index.css` tokens, `AppDeploy`, backend, routing, or `tests/tests.json`.
- Verification artifacts (throwaway, outside repo): headless screenshot + console capture script.

## Tasks

### Task 1: Add Three.js dependency

**Files:** Modify `package.json`, `package-lock.json`
**Interfaces:** Produces: `three` resolvable module.
- [ ] `npm install three --no-audit --no-fund`
- [ ] Verify `node_modules/three` exists; `npx tsc --noEmit` still clean.

### Task 2: Procedural scene helpers (no React)

**Files:** Create `src/components/hero3d-scene.ts`
**Interfaces:**
- Consumes: `three`.
- Produces: `buildGavel(): THREE.Group`, `buildPesoCoin(): THREE.Group`, `buildVitrine(): THREE.Group`, `buildCustomSlot(placeholder: THREE.Object3D): THREE.Group`, `buildOrganizedStage(mobile: boolean): { stage: THREE.Group; slots: THREE.Object3D[] }`, `disposeObject(obj: THREE.Object3D): void`.
- Subjects use brand colors `#101d36`, `#2257ee`, `#e5e9f0`, metalness/roughness for premium look; organized grid spacing; `MeshStandardMaterial`; ? embossed coin via canvas texture.
- Canvas-generated texture for ? (no external image); `THREE.CanvasTexture`.
- [ ] Implement helpers.
- [ ] `npx tsc --noEmit` clean.

### Task 3: `<Hero3D/>` component

**Files:** Create `src/components/Hero3D.tsx`, `src/components/Hero3D.css`
**Interfaces:**
- Consumes: `hero3d-scene.ts`, `three`.
- Produces: `export default function Hero3D(): JSX.Element`.
- `useEffect` init: renderer (`antialias`, `alpha`, `powerPreference:'high-performance'`), `outputColorSpace=SRGBColorSpace`, `toneMapping=ACESFilmicToneMapping`, `RoomEnvironment`+`PMREMGenerator`, key/fill/ambient + `THREE.SpotLight`, soft shadows; `PerspectiveCamera`; organized stage; `ResizeObserver`.
- DPR cap `Math.min(devicePixelRatio, 2)`, mobile = `innerWidth < 768` ? simplified.
- RAF loop: slow auto-rotate each slot + subtle float + pointer parallax (lerped); `prefers-reduced-motion` check via `matchMedia`, live listener; if reduced ? render once, no RAF.
- `visibilitychange` pause/resume; `webglcontextlost`/`webglcontextrestored`; `try/catch` ? `setFailed(true)`; render `null` extra when failed; container `aria-hidden`, `pointer-events:none`.
- Optional `GLTFLoader.load('/models/good-find.glb', onLoad?place in 4th slot, onError?keep procedural)`.
- Floating chips are DOM/CSS (`LIVE`, `?`, `ENDING SOON`) — not in WebGL; organized.
- Cleanup: cancel RAF, remove listeners, `ResizeObserver.disconnect`, `disposeObject`, `renderer.dispose`, `PMREM.dispose`, `renderer.forceContextLoss`, remove canvas.
- [ ] Implement; `npx tsc --noEmit` clean.

### Task 4: Wire into home hero

**Files:** Modify `src/App.tsx`
**Interfaces:** Consumes `Hero3D`.
- `const Hero3D = lazy(() => import('./components/Hero3D'));`
- Inside `.hero-art`, render `<Suspense fallback={null}><Hero3D/></Suspense>` overlay; keep all existing 2D children + `hero-floating-note` + caption; existing `.hero-art-stamp`/`.hero-ticket` remain fallback.
- `.hero-art` gets `position:relative` (already) and canvas child `.hero-3d`.
- [ ] `npx tsc --noEmit` clean; app still renders 2D when 3D fails.

### Task 5: Optional custom Blender model

**Files:** Create `public/models/good-find.glb`
**Interfaces:** Consumes Blender MCP.
- Verify Blender MCP `get_addon_status`. Generate one clean stylized "good find" object, export GLB to `public/models/good-find.glb`. If Blender MCP unavailable ? skip; procedural slot covers slot 4.
- [ ] If generated, confirm `GLTFLoader` loads it; page renders with no console errors. If skipped, note fallback.

### Task 6: Verify (typecheck + build + headless QA + reduced motion + fallback)

**Files:** throwaway script in temp (not repo).
- [ ] `npx tsc --noEmit` ? clean.
- [ ] `APPDEPLOY_LOCAL_STUB=1 npm run build` ? success; no new warnings.
- [ ] Headless browser (Playwright/Chromium): `#/home`, wait `.hero-3d canvas`, **zero console errors**, **no page errors**, **no horizontal overflow** at 1280 + 390, screenshot to temp; canvas non-zero size.
- [ ] Reduced-motion run (`reducedMotion:'reduce'`): no RAF loop; static frame; zero errors.
- [ ] No-WebGL run (disable WebGL via `--disable-webgl` or route abort): 2D hero intact; zero errors.
- [ ] Confirm `tests/tests.json` unaffected; AppDeploy `@appdeploy/client` still not bundled.
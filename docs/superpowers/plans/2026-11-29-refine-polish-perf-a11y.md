# Refine + Polish + Performance + A11y Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native). Steps use checkbox syntax.

**Goal:** Targeted polish + perf + a11y pass; no logic rewrites; nothing breaks.
**Architecture:** CSS-only refinements in `src/index.css` + minimal `src/App.tsx` image attribute additions.
**Tech Stack:** React 19, Vite 8, TS strict, vitest.
**Spec:** `docs/superpowers/specs/2026-11-29-refine-polish-perf-a11y-design.md`

## Global Constraints
- `npx tsc --noEmit` clean; `npm test` green; `APPDEPLOY_LOCAL_STUB=1 npm run build` ok; no new deps; AppDeploy untouched; `prefers-reduced-motion`; keep tokens/z-index; no mojibake.

## Review Focus
- reduced-motion user: no smooth-scroll, no animation.
- keyboard/focus-only user: visible `:focus-visible`, disabled buttons not focusable-activated.
- image-less listings: placeholder stable, no CLS.
- no-JS/no-WebGL: content still rendered (CSS only).
- screen reader: alt preserved, aria intact.

---

### Task 1: Interaction + motion CSS
**Files:** Modify `src/index.css`
- smooth `scroll-behavior:smooth` on `html`, disabled under reduced-motion.
- `.button:active`, `.button:focus-visible`, `.button:disabled` (`cursor`, `opacity`, no transform), existing `:focus-visible`.
- `.icon-button`/`.watch-button` active states.
- [ ] `npx tsc --noEmit`; `npm test`; build.

### Task 2: Performance CSS
**Files:** Modify `src/index.css`
- `.auction-card { content-visibility:auto; contain-intrinsic-size: ... }`.
- stable `aspect-ratio` retained; `img { decoding }` n/a CSS.
- `will-change` minimal on hover transforms only.
- [ ] build + QA no-overflow.

### Task 3: Image attributes
**Files:** Modify `src/App.tsx`
- `ProductVisual` `<img ... loading="lazy" decoding="async">`.
- Detail main image `<img ... decoding="async">`; thumbnails `loading="lazy" decoding="async"`.
- alt preserved.
- [ ] `npx tsc --noEmit`; build.

### Task 4: Verify
- [ ] `npx tsc --noEmit`; `npm test`; build; headless home+explore+detail; reduced-motion; no overflow; no console errors; no U+FFFD.

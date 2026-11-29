# Design: Refine + Polish + Performance + Accessibility pass (Approach 1)

## Intent & why
Improve and refine design + working without breaking anything. Keep editorial identity + working marketplace. Smallest safe set, verifiable.

## Goals
- Consistent, smoother interaction; reduced layout shift; clearer states; better a11y; faster rendering.
- No logic rewrites; AppDeploy/backend untouched.

## Non-goals
- No redesign of structure; no new features; no new deps; no changing tests/backend.

## Constraints
- React19+Vite+TS strict; `prefers-reduced-motion`; `:focus-visible`; keep z-index; typecheck+tests+build+headless QA green.

## Approaches
1. **Targeted polish+perf+a11y (chosen).**
2. Design-system token refresh — excluded.
3. Feature-level working changes — excluded (separate scope).

## The how (my calls)
- CSS: smooth `scroll-behavior`; `.button` active/focus-visible/disabled; `content-visibility:auto` on `.auction-card`; stable `aspect-ratio`; `transition` timing tokens; reduced-motion respected; minor spacing/contrast.
- `ProductVisual` + detail image: `decoding="async"`, keep `loading="lazy"`, alt intact.
- No mojibake (verified via byte checks).

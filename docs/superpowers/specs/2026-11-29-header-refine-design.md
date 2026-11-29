# Design: Refine header (ui-ux-pro-max)

## Intent
Improve + refine UI; specifically header. Keep identity; no logic rewrites.

## Findings (ui-ux-pro-max, verified)
- Sticky nav must not obscure content/focus; add `scroll-padding-top`.
- Nav needs clear active state + `aria-current`; focus not obscured by sticky header.
- Icon buttons ≥44px touch target; stable press states; consistent icon style; labels.
- Compact label no wrap; `min-width:0`.
- Reduced-motion + visible `:focus-visible` + contrast already present; keep.

## Goals
- `scroll-padding-top` for sticky header.
- `aria-current="page"` on active nav.
- Notification label includes unread count.
- ≥44px targets on `.header-icon`, `.mobile-menu-button`, `.account-trigger`.
- `.header-search` no-wrap; stable active/hover/focus.
- `.site-header.is-scrolled` elevated state on scroll (tiny effect).
- No regression; typecheck+tests+build+headless QA.

## Approaches
1. Targeted header CSS + minor semantics + scroll state (chosen). 
2. Full header redesign — excluded.

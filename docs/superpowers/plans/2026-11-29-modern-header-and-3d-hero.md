# Modern Header and 3D Hero Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Modernize the BidPH header and home hero while preserving live auction data, 3D fallbacks, accessibility, and existing navigation behavior.

**Architecture:** Keep the work in `src/App.tsx`, `src/index.css`, and `src/components/Hero3D.css`. Replace decorative hero chrome with a cleaner live-lot showcase and normalize the header into one restrained left/center/right layout.

**Tech Stack:** React 19, TypeScript, Vite, Three.js hero component, existing Vitest tests.

**Spec:** `docs/superpowers/specs/2026-11-29-modern-header-and-3d-hero-design.md`

## Global Constraints

- Preserve the existing navy/blue identity and live auction data.
- No new dependencies or unrelated page redesign.
- Preserve 44px touch targets, keyboard focus, sticky behavior, and `aria-current`.
- Keep WebGL, custom-model, and reduced-motion fallbacks functional.
- No horizontal overflow at desktop, tablet, or 390px mobile width.
- Run `npx tsc --noEmit`, `npm test`, and `APPDEPLOY_LOCAL_STUB=1 npm run build`.

## Review Focus

- WebGL unavailable or custom GLB missing: live 2D auction card remains complete and usable.
- Reduced-motion user: no hero movement or floating animation; static composition remains readable.
- Mobile/narrow viewport: header controls fit and the hero stacks without clipped copy or card data.
- Live auction changes: title, image, bid, countdown, and link always come from `endingSoon[0]`.
- Missing live auction: empty state remains intentional and never fabricates an auction.

---

### Task 1: Header redesign

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/index.css`
- Test: `src/styles.test.ts`

**Interfaces:**
- Consumes: existing `path`, `user`, `session`, `notificationOpen`, `mobileMenu`, and route handlers.
- Produces: a quieter header DOM with preserved controls and the existing accessibility attributes.

- [ ] **Step 1:** Add failing tests asserting a header no longer relies on a floating segmented nav and that active navigation, notification, and mobile-menu semantics remain present.
- [ ] **Step 2:** Run `npm test src/styles.test.ts`; expected: the new tests fail.
- [ ] **Step 3:** Remove the floating nav-shell appearance by restyling `.main-nav`, `.main-nav a`, and `.nav-active` without changing route markup or behavior.
- [ ] **Step 4:** Normalize header spacing and utility controls while preserving brand, search, watchlist, notification, account, sign-in, and mobile-menu actions.
- [ ] **Step 5:** Add explicit mobile header constraints for 760px and below.
- [ ] **Step 6:** Run `npm test src/styles.test.ts` and `npx tsc --noEmit`; expected: pass.

### Task 2: Home hero composition

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/index.css`
- Test: `src/styles.test.ts`

**Interfaces:**
- Consumes: existing `endingSoon[0]`, `auctions`, `Countdown`, `Hero3D`, and `go`.
- Produces: a balanced hero with live lot metadata and one primary marketplace action.

- [ ] **Step 1:** Add failing tests asserting the hero uses real live-lot data, a primary explore action, and a single live status treatment.
- [ ] **Step 2:** Run `npm test src/styles.test.ts`; expected: the new tests fail.
- [ ] **Step 3:** Restructure `.hero-section` and `.hero-copy` into a clearer desktop/tablet/mobile hierarchy without changing routes or metrics.
- [ ] **Step 4:** Restyle `.hero-art` and `.hero-feature-card` as one showcase surface, keeping `Hero3D` behind the DOM card.
- [ ] **Step 5:** Remove competing status badges and decorative caption behavior from the default visual hierarchy while retaining the existing 2D card fallback.
- [ ] **Step 6:** Run `npm test src/styles.test.ts`, `npx tsc --noEmit`, and build; expected: pass.

### Task 3: 3D and responsive polish

**Files:**
- Modify: `src/components/Hero3D.css`
- Modify: `src/index.css`
- Test: `src/styles.test.ts`

**Interfaces:**
- Consumes: existing `Hero3D` mount, live card, reduced-motion state, and viewport breakpoints.
- Produces: a non-blocking hero scene and stable responsive layouts.

- [ ] **Step 1:** Add failing tests asserting the 3D layer is aria-hidden/non-interactive and reduced-motion rules disable hero motion.
- [ ] **Step 2:** Run `npm test src/styles.test.ts`; expected: the new tests fail.
- [ ] **Step 3:** Tighten `.hero-3d` and chip styling so the scene supports rather than competes with the live lot card.
- [ ] **Step 4:** Verify and adjust desktop, tablet, 760px, and 420px rules for hero and header.
- [ ] **Step 5:** Run the complete test suite, type-check, and local-stub production build.

### Task 4: Browser smoke verification

**Files:**
- No source file changes unless verification exposes a regression.

- [ ] **Step 1:** Start or reuse the local Vite server.
- [ ] **Step 2:** Open `#/home` at desktop and 390px widths and confirm no horizontal overflow or console errors.
- [ ] **Step 3:** Confirm the live lot card, header actions, mobile navigation, and empty/live states remain reachable.
- [ ] **Step 4:** Verify reduced-motion and WebGL fallback behavior remain intact.
- [ ] **Step 5:** Record final verification output.

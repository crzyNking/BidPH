# Authentication and How-It-Works Modals Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Adapt BidPH’s authentication popup to the supplied split-screen design and add an accurate, accessible “How bidding works” popup without removing the full guide page.

**Architecture:** Keep authentication state, forms, and provider calls in the existing React modal; change its presentation and populate its editorial panel from current BidPH auction state. Add a separate How modal in `App.tsx`, reusing the existing guide’s truthful steps and coordinating dialog focus, Escape handling, and body scroll locking with the auth modal.

**Tech Stack:** React, TypeScript, CSS, Vitest; existing BidPH auth/backend integrations.

**Spec:** `docs/superpowers/specs/2026-11-30-auth-and-how-it-works-modals-design.md`

## Global Constraints

- Preserve BidPH’s existing Google, password, email-link, and recovery flows, validation, feedback, and buyer/seller selection.
- Use live BidPH data and PHP; do not copy Lotclock demo values or claims.
- BidPH uses a 60-second anti-snipe window and does not hold payments or escrow.
- Keep the `/how-it-works` page and header route available.
- Do not add dependencies or replace working backend behavior.

## File Map

- `src/App.tsx` — existing authentication dialog, new How dialog state/markup, and the hero action.
- `src/index.css` — split-screen auth presentation, compact How dialog, and responsive dialog layouts.
- `src/styles.test.ts` — regression contracts for labels/content, interactions, accessibility hooks, and responsive styles.
- `docs/superpowers/specs/2026-11-30-auth-and-how-it-works-modals-design.md` — approved design.

## Review Focus

1. **No active featured auction:** the auth editorial panel must show a neutral fallback, never stale or fabricated lot details. Pin with an assertion for both the live-data and fallback branches in Task 1.
2. **Auth loading and errors:** the redesign must not disable validation, provider feedback, or the existing busy-state dismissal protection. Pin with auth-flow preservation assertions and browser verification in Task 1.
3. **How-to-register transition:** closing the guide and opening registration must not leave two dialogs open or unlock page scrolling. Pin with a transition assertion and browser verification in Task 2.
4. **Narrow mobile viewport:** the form and modal controls must remain reachable without horizontal overflow. Pin with responsive CSS assertions and a 375px browser check in Tasks 1 and 2.
5. **Keyboard/backdrop lifecycle:** Escape, backdrop close, focus trapping/restoration, and body scroll lock must work for either dialog. Pin with lifecycle contract assertions and browser verification in Task 2.

---

### Task 1: Adapt the Authentication Modal

**Files:**
- Modify: `src/App.tsx` — authentication modal markup around `signin-overlay`.
- Modify: `src/index.css` — `.signin-dialog` and new editorial/form panel styles.
- Test: `src/styles.test.ts`

**Interfaces:**
- Consumes: existing `featuredAuction`, `money`, `signInMode`, auth handlers, validation state, and modal lifecycle.
- Produces: `.signin-editorial-panel` and `.signin-form-panel` layout hooks; the existing form and auth interfaces remain unchanged.

- [x] **Step 1: Write failing auth-modal contract tests**

Add focused tests that assert:
- The auth dialog has separate editorial and form panels.
- The editorial panel renders real featured-auction data and a no-auction fallback.
- The rendered copy does not use Lotclock branding, USD demo prices, escrow, or a `$25,000` bidder paddle.
- Existing Google, password, email-link, recovery, validation, and busy-state affordances remain present.
- Mobile styles stack or hide the editorial panel so the form remains usable.

- [x] **Step 2: Run the targeted tests and confirm they fail**

Run: `npm test -- --run src/styles.test.ts`

Expected: the new split-panel and real-data layout assertions fail against the current single-column dialog.

- [x] **Step 3: Implement the split-screen presentation**

In `src/App.tsx`, divide the existing dialog into an editorial panel and a form panel. Populate the editorial panel only from `featuredAuction`, including its real title/current bid and available image/countdown data; render a neutral BidPH message when no active lot exists. Use accurate BidPH trust copy.

In `src/index.css`, widen the desktop dialog to an editorial/form grid inspired by the reference and keep the form in a scrollable panel. At mobile widths, hide or stack the editorial panel and preserve access to the full form and close control. Do not change auth handlers or form state transitions.

- [x] **Step 4: Run the targeted tests and confirm they pass**

Run: `npm test -- --run src/styles.test.ts`

Expected: all modal contract tests pass, including the no-live-auction branch and existing auth-flow assertions.

- [x] **Step 5: Verify the auth dialog in the browser**

Open sign-in and registration on desktop and a 375px viewport. Confirm the mode switch, password visibility, validation, close button, and loading behavior remain functional; confirm there is no horizontal overflow.

---

### Task 2: Add the How-Bidding-Works Popup

**Files:**
- Modify: `src/App.tsx` — modal state/refs, dialog lifecycle, hero action, and How dialog markup.
- Modify: `src/index.css` — `.how-modal-*` dialog and responsive styles.
- Test: `src/styles.test.ts`

**Interfaces:**
- Consumes: the four truthful steps in the existing `/how-it-works` page and the existing sign-up state (`setSignInMode('signup')`, `setSignInModalOpen(true)`).
- Produces: `howItWorksModalOpen`, `howItWorksDialogRef`, and `howItWorksTriggerRef`; the hero CTA opens the dialog, while the header link continues to navigate to `/how-it-works`.

- [x] **Step 1: Write failing How-dialog contract tests**

Add tests that assert:
- The hero “How BidPH works” action opens a dialog rather than navigating away.
- The `/how-it-works` route and header link remain available.
- The dialog has an accessible title, close control, and the same accurate Discover / Keep watch / Make a bid / Close fairly guidance as the page.
- Its registration CTA closes the guide and opens the existing create-account mode.
- The shared dialog lifecycle handles Escape, backdrop dismissal, focus management, and body scroll locking for both dialogs.
- Mobile dialog styles fit a 375px viewport without horizontal overflow.

- [x] **Step 2: Run the targeted tests and confirm they fail**

Run: `npm test -- --run src/styles.test.ts`

Expected: the new How-dialog markup, hero trigger, and registration transition assertions fail.

- [x] **Step 3: Implement the accessible How dialog and connect its entry points**

Add the How dialog state, refs, and markup in `src/App.tsx`. Reuse the four real guide steps; do not repeat Lotclock’s 30-second/escrow claims. Update the hero CTA to open the dialog and leave the header route unchanged. Its registration CTA must close the How dialog and open the existing auth dialog in sign-up mode.

Extend the existing dialog lifecycle to select the active dialog/ref and preserve one-at-a-time focus handling, Escape/backdrop dismissal, focus restoration, and body scroll lock during the How-to-register transition.

Add a compact dialog treatment and mobile layout in `src/index.css`.

- [x] **Step 4: Run the targeted tests and confirm they pass**

Run: `npm test -- --run src/styles.test.ts`

Expected: all How-dialog, route-preservation, registration-transition, lifecycle, and responsive assertions pass.

- [x] **Step 5: Verify dialog interactions in the browser**

At desktop and 375px widths, open the popup from the hero, close by button/backdrop/Escape, verify focus returns and background scrolling stays locked while open, and follow its registration CTA. Confirm the header still opens the full guide page and no modal overlap occurs.

---

### Final Verification

- [x] Run `npm test`; expected: all tests pass.
- [x] Run `npx tsc --noEmit`; expected: no type errors.
- [x] Run `npm run build`; expected: production build succeeds.
- [x] Review the final diff to confirm auth providers, backend calls, and guide-page route/content were not unintentionally changed.

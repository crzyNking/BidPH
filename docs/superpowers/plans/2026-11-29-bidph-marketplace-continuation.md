# BidPH Marketplace Continuation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native). Steps use checkbox syntax.

**Goal:** Complete the approved BidPH authentication, bidding, listing-card, detail-page, and shared-UI pass without replacing existing integrations.

**Architecture:** Extend the existing React AppDeploy/Supabase adapter and shared CSS in place. Keep all bid authority in the existing server/API or Supabase RPC, and add pure validation helpers plus focused tests before UI wiring.

**Tech Stack:** React 19, TypeScript, Vite 8, Supabase, AppDeploy SDK/stub, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-29-bidph-marketplace-ui-and-bidding-design.md`

## Global Constraints

- Preserve Google OAuth and existing email-link authentication.
- Password auth must use real Supabase methods through the AppDeploy adapter and local stub.
- Keep server-authoritative bid validation, anti-snipe behavior, duplicate request handling, and seller/auction guards.
- Use the existing navy/blue/Fraunces/DM Sans/DM Mono identity.
- Preserve existing API, realtime, notifications, and deployment integrations.
- No new UI framework or dependency.
- Responsive behavior must work on desktop, tablet, and mobile.
- Run `npx tsc --noEmit`, `npm test`, and `APPDEPLOY_LOCAL_STUB=1 npm run build`.

## Review Focus

- Short and narrow mobile viewports: dialog scroll stays inside; page scroll stays locked.
- Signed-in seller and already-leading bidder: one actionable state banner replaces the form where appropriate.
- Simultaneous bids: stale UI must reload and show the server minimum; duplicate request IDs must not create duplicate bids.
- Password sign-up: confirmation-email state and recovery state must remain clear.
- Missing card images, ended auctions, and first-bid listings: no broken layout or fabricated state.

---

### Task 1: Authentication validation and adapter contract

**Files:**
- Modify: `src/appdeploy-client.d.ts`
- Modify: `src/stubs/appdeploy-client.ts`
- Modify: `src/lib/supabase-backend.ts`
- Modify: `src/App.tsx`
- Test: `src/styles.test.ts`

- [ ] **Step 1:** Add failing tests for password methods and modal field contracts.
- [ ] **Step 2:** Run `npm test src/styles.test.ts` and confirm the new tests fail.
- [ ] **Step 3:** Extend auth declarations with password sign-in, password sign-up, reset email, and password update methods.
- [ ] **Step 4:** Implement the same methods in Supabase and local-stub auth adapters.
- [ ] **Step 5:** Replace the current email-only submit path with password/email-link sub-modes and field-level validation.
- [ ] **Step 6:** Add password visibility, Forgot Password, recovery success, confirmation-email state, and modal focus/scroll behavior.
- [ ] **Step 7:** Run `npm test src/styles.test.ts`, `npx tsc --noEmit`, and build.

### Task 2: Bidding interface and feedback

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/index.css`
- Modify: `src/styles.test.ts`

- [ ] **Step 1:** Add failing tests for the visible bid contract: minimum, leading/outbid/ended/own-listing states, numeric input, and live status.
- [ ] **Step 2:** Run `npm test src/styles.test.ts` and confirm the tests fail.
- [ ] **Step 3:** Refactor the detail bid panel to one explicit state banner and a prominent minimum-next-bid panel.
- [ ] **Step 4:** Change the custom bid field to numeric keypad semantics, field hinting, inline validation, and loading/disabled states.
- [ ] **Step 5:** Map server bid error codes to actionable feedback and reload stale detail state after conflicts.
- [ ] **Step 6:** Ensure realtime updates announce new highest bids and successful bids retain the server-returned state.
- [ ] **Step 7:** Run tests, type-check, and build.

### Task 3: Listing cards and detail hierarchy

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/index.css`
- Modify: `src/styles.test.ts`

- [ ] **Step 1:** Add failing tests for 4:3 card media, category eyebrow, h3 title, bid count outside status, and `Bid`/`View results` CTAs.
- [ ] **Step 2:** Run `npm test src/styles.test.ts` and confirm the tests fail.
- [ ] **Step 3:** Update `AuctionCard` to restore h3 semantics, category, status, bid count, minimum, seller, and clear CTA hierarchy.
- [ ] **Step 4:** Normalize card and detail image ratios/cropping while preserving lazy/loading behavior.
- [ ] **Step 5:** Improve detail price/timer panel, sticky desktop behavior, highest bidder state, and bid history masking.
- [ ] **Step 6:** Run tests, type-check, and build.

### Task 4: Listing condition and seller form

**Files:**
- Modify: `src/App.tsx`
- Modify: `backend/index.ts`
- Modify: `src/stubs/appdeploy-client.ts`
- Modify: `supabase/schema.sql`
- Modify: `src/index.css`
- Modify: `src/styles.test.ts`

- [ ] **Step 1:** Add failing tests for optional condition persistence and rendering without fabricating values for existing listings.
- [ ] **Step 2:** Run `npm test src/styles.test.ts` and confirm the tests fail.
- [ ] **Step 3:** Add an optional condition select to create/edit forms and pass it through API payloads.
- [ ] **Step 4:** Add backward-compatible optional condition fields in record types, backend routes, stub data, and SQL schema.
- [ ] **Step 5:** Render condition in detail/spec surfaces only when a real value exists.
- [ ] **Step 6:** Run tests, type-check, and build.

### Task 5: Final verification

**Files:**
- Modify only if the full-suite verification exposes a regression.

- [ ] **Step 1:** Run `npm test`.
- [ ] **Step 2:** Run `npx tsc --noEmit`.
- [ ] **Step 3:** Run `APPDEPLOY_LOCAL_STUB=1 npm run build`.
- [ ] **Step 4:** Review the complete diff for scope, responsiveness, auth states, bid guards, and broken controls.
- [ ] **Step 5:** Run a local browser smoke check for home, explore, detail, auth modal, and seller form.

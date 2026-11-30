# BidPH Header Functional Port Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the useful interactions and layout of the supplied Lotclock header into BidPH using real auction, category, search, account, and route data.

**Architecture:** Keep the existing React header and app state. Add a cycleable live-auction ticker and high-utility navigation actions, while reusing BidPH's search palette, watchlist, notification, auth, and account flows. Use a small pure closing-window helper so the 15-minute badge and Explore filter share exact boundary behavior.

**Tech Stack:** React, TypeScript, CSS, Vitest; existing BidPH routes and AppDeploy/Supabase data adapters.

**Spec:** `docs/superpowers/specs/2026-11-30-bidph-header-functional-port-design.md`

## Global Constraints

- Use live BidPH auctions and categories for all counts and navigation.
- Use an exact 15-minute closing window; do not relabel the existing 24-hour filter.
- Preserve BidPH authentication, notifications, watchlist, account, search, and route behavior.
- Do not add a Tailwind CDN, dependencies, backend contracts, fabricated data, or one-click bids.
- Keep currency fixed to PHP and do not claim a bidder limit or 30-second anti-snipe behavior.
- Preserve the existing hash-route/state conventions; do not add query parameters.

## Review Focus

1. **No live auctions:** the ticker displays an honest empty state and does not allow cycling or jumping. Pin in Task 1.
2. **Live-auction list changes:** a stale ticker index cannot select an undefined auction after refresh/filter changes. Pin in Task 1.
3. **15-minute boundary:** an auction ending exactly 15 minutes from now is included; an ended auction and one beyond 15 minutes are excluded. Pin in Task 2.
4. **Guest My Bids action:** it follows the existing account sign-in prompt and never exposes private bids. Pin in Task 2.
5. **Narrow/keyboard navigation:** ticker, department menu, and mobile navigation remain reachable and dismissible without horizontal overflow. Verify in Task 2.

---

### Task 1: Add a Cycleable Live-Auction Ticker

**Files:**
- Modify: `src/App.tsx` — ticker data, controls, and jump action.
- Modify: `src/index.css` — ticker control and narrow-screen layout.
- Test: `src/styles.test.ts`

**Interfaces:**
- Consumes: `liveAuctions`, `Countdown`, `go('/auction/' + auctionId)`.
- Produces: `tickerAuctions: Auction[]`, `tickerIndex: number`, and
  `selectedTickerAuction: Auction | null`.

- [ ] **Step 1: Write failing ticker contract tests**

Add focused tests that assert:
- Previous/Next controls have accessible names and wrap the selected ticker
  index.
- The displayed auction and countdown derive from the selected live auction.
- Jump navigates to the selected auction's actual detail route.
- An empty live-auction list renders an honest message and disables controls.

- [ ] **Step 2: Run the targeted tests and confirm they fail**

Run: `npm test -- --run src/styles.test.ts`

Expected: ticker cycling controls, selected-auction route, and empty-state
assertions fail because the current ticker only displays `endingSoon[0]`.

- [ ] **Step 3: Implement the live ticker**

Derive `tickerAuctions` from all currently loaded `liveAuctions`, sorted by
`endAt`. Add `tickerIndex` and safely derive `selectedTickerAuction` so a
shortened list cannot leave the selection out of range. Make Previous/Next
wrap at both ends; disable both and Jump when the list is empty. Keep the
countdown tied to the selected auction and route Jump to its actual detail
page.

- [ ] **Step 4: Run the ticker tests and confirm they pass**

Run: `npm test -- --run src/styles.test.ts`

Expected: all ticker assertions pass, including the empty and changed-list
cases.

- [ ] **Step 5: Verify ticker behavior in the browser**

At desktop and 375px widths, cycle in both directions, confirm the title and
countdown update, jump to the selected auction, and confirm the empty state
when no live lots are available.

---

### Task 2: Add High-Utility Navigation and Responsive Header

**Files:**
- Create: `src/lib/auction-filters.ts` — exact 15-minute closing predicate.
- Test: `src/lib/auction-filters.test.ts` — cutoff and ended-auction cases.
- Modify: `src/App.tsx` — Live/Closing actions, dynamic Departments menu, My Bids
  shortcut, wider search entry, and Explore quick-filter state.
- Modify: `src/index.css` — desktop header arrangement, menu states, and mobile
  layout.
- Test: `src/styles.test.ts` — header contract and responsive styles.

**Interfaces:**
- Consumes: Task 1's `tickerAuctions` and `selectedTickerAuction`, existing
  `categories`, `liveAuctions`, `categoryFilter`, `exploreQuickFilter`,
  `myBids`, `accountTab`, and `searchOpen`.
- Produces:
  `isClosingWithin15Minutes(endAt: number | null | undefined, now: number): boolean`;
  a `closing-15m` Explore quick-filter value; a dynamic Departments menu; and
  Live, Closing, and My Bids header actions with a unique-auction count.

- [ ] **Step 1: Write failing cutoff and header tests**

Add unit tests for `isClosingWithin15Minutes`:
- Includes an auction ending exactly 15 minutes from `now`.
- Excludes an auction ending one millisecond beyond the cutoff.
- Excludes an ended auction and null/undefined end times.

Add focused header contracts asserting:
- Live and Closing counts come from current live-auction data.
- Closing uses the 15-minute predicate in both its count and Explore results.
- Departments list loaded categories with live counts and select the matching
  category.
- My Bids shows the number of unique auction IDs in the signed-in user's bid
  history, opens `/account` on the bids tab, and guests see the existing
  sign-in prompt.
- The search entry opens the existing palette, and current auth/watchlist/
  notification controls remain present.
- The menu exposes `aria-expanded`, closes on Escape/outside interaction, and
  mobile styles fit a 375px viewport.

- [ ] **Step 2: Run the targeted tests and confirm they fail**

Run: `npm test -- --run src/styles.test.ts src/lib/auction-filters.test.ts`

Expected: the cutoff helper and the new navigation/menu contracts are missing.

- [ ] **Step 3: Implement the 15-minute predicate and Explore filter**

Implement `isClosingWithin15Minutes` in `src/lib/auction-filters.ts` with a
strict future-end check and an inclusive 15-minute upper bound. Reuse it for
the Closing count and Explore results. Add `closing-15m` to
`exploreQuickFilter`; keep search, price band, and sort when navigating, clear
the conflicting category filter for Closing, and clear the quick filter when
Live or a department is selected.

- [ ] **Step 4: Implement the high-utility header actions**

Build Live and Closing navigation with live counts; a Departments popover
from loaded categories and per-category live counts; and My Bids using
`setAccountTab('bids')` followed by the existing `/account` route. Count
unique auction IDs in `myBids`; keep the existing guest sign-in guard. Present
the existing search palette through a wider desktop search entry. Move Sell
and How it works to the ticker utility area while retaining their actual
BidPH destinations and add both links to the mobile menu. Keep notifications,
watchlist, auth, and account controls on their existing handlers.

- [ ] **Step 5: Add responsive and accessible header styling**

Use the existing stylesheet and mobile navigation state. Keep menu controls
keyboard reachable, expose expanded state, dismiss menus on Escape/outside
interaction, retain Sell/How it works access when ticker utilities are hidden,
and avoid horizontal overflow at 375px. Do not copy standalone Tailwind or
inline event handlers.

- [ ] **Step 6: Run the targeted tests and verify in the browser**

Run: `npm test -- --run src/styles.test.ts src/lib/auction-filters.test.ts`

Expected: all targeted tests pass. Verify the header at desktop and 375px:
Live/Closing/category counts, Closing and department filtering, My Bids guest
guard, search palette, Escape/outside dismissal, and preserved sign-in,
watchlist, and notifications.

---

### Final Verification

- [ ] Run `npm test`; expected: all tests pass.
- [ ] Run `npx tsc --noEmit`; expected: no type errors.
- [ ] Run `npm run build`; expected: production build succeeds.
- [ ] Review the final diff for accidental changes to auth, route, or auction
  business behavior.

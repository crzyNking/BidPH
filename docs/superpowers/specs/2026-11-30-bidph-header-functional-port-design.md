# BidPH Header Functional Port

**Status:** Approved by user

## Intent

Adapt more of the supplied Lotclock header implementation into BidPH so its
header carries the reference's useful auction-navigation and discovery
interactions, not only its visual styling. Keep it grounded in BidPH's real
auctions, categories, authentication, and routes.

## Current State

BidPH already has a live ticker, sticky header, Live/Explore/Sell/How links,
search palette, watchlist and notification controls, account/auth actions, and
a responsive navigation menu. The reference adds a cycling ticker with a
jump action, live and closing-soon counts, a department menu, a My Bids
shortcut, and a richer search/header arrangement. Several of those controls
overlap with existing BidPH features and should reuse them rather than create
parallel flows.

## Goals

- Carry over the reference's high-utility header structure and meaningful
  interactions.
- Use live counts and real BidPH auctions/categories.
- Make live-lot discovery, closing-soon filtering, category filtering, search,
  and My Bids reachable from the header.
- Preserve existing authentication, watchlist, notifications, routes, and
  mobile navigation behavior.
- Keep the header usable at narrow viewport widths and by keyboard.

## Non-goals and Anti-goals

- Do not copy the reference's demo lot data, fake counts or activity, USD/EUR/
  GBP/JPY conversion, $25,000 paddle limit, instant +$50 bid, or 30-second
  anti-snipe claim.
- Do not duplicate the search palette, notifications, watchlist, or account
  flows that BidPH already implements.
- Do not change backend contracts, authentication providers, or auction
  business rules.
- Do not add a Tailwind CDN or new dependencies to reproduce standalone HTML.

## Approaches

1. **Full functional port (selected):** Adapt the reference's ticker cycling,
   jump action, Live/Closing navigation counts, Departments menu, My Bids
   shortcut, and search placement to real BidPH data and existing routes.
   Reuse existing popovers and account/search flows. This best matches the
   request to use most of the supplied header code while avoiding demo-only
   behavior.
2. **Structure and styling only:** Rework the header layout but leave current
   interactions and navigation unchanged. This is lower risk but omits the
   reference's useful auction controls.
3. **Ticker and navigation only:** Add ticker cycling/jump and Live/Closing
   counts, leaving the rest of the header as it is. This is a narrower change
   but does not fulfill the requested broader port.

## Design and Behavior

- Keep the dark ticker and sticky warm-paper header as separate semantic
  regions. The ticker cycles through all currently loaded live auctions sorted
  by end time, updates its countdown from the selected auction, and offers a
  jump to that real auction's detail route. When no live auction exists, show
  a truthful empty state and disable cycling/jump controls.
- Add Live and Closing-within-15-minutes navigation actions with counts derived
  from active auctions. Live clears the category and quick filter; Closing
  clears the category and applies an exact 15-minute filter using each
  auction's end time. Both preserve the current search, price band, and sort.
- Add a Departments menu from loaded BidPH categories, showing current live
  counts and routing to Explore with the selected category filter. Selecting
  a department clears the quick filter while preserving search, price band,
  and sort.
- Add a My Bids shortcut using the existing account route and bid data. Guests
  follow the application's existing authentication guard. Show a count of
  unique auction IDs represented in the user's bid history.
- Present the existing search palette through a wider desktop search entry;
  preserve its current query, keyboard shortcuts, results, and auction
  navigation.
- Retain BidPH's real notification/watchlist popovers and authenticated
  account controls. Do not copy their static demo counterparts.
- Put Sell and How it works in the ticker's utility actions while preserving
  their actual BidPH destinations; retain both links in the mobile menu.
- Extend the existing responsive navigation rather than adding a second
  drawer implementation. Keep controls reachable on mobile, with no horizontal
  overflow at 375px.
- Use the project's React handlers and `src/index.css`; do not copy inline
  event handlers or standalone JavaScript.

## Validation

- Add focused tests for ticker cycling/jump, real Live/Closing/category counts,
  My Bids routing, and the existing search/account/popover entry points.
- Verify desktop and 375px layouts in the browser, including keyboard
  navigation, menu dismissal, ticker actions, category/closing filters, and
  preserved auth and account behavior.
- Run the project test suite, TypeScript check, and production build.

## Implementation Calls

- Keep existing BidPH route names and translate the reference's `setCatalogFilter`
  actions into the app's route and filter state.
- Use the actual 15-minute cutoff shown in the reference instead of relabeling
  BidPH's existing 24-hour quick filter.
- Cycle across all currently loaded active auctions, not only the hero's three
  featured tabs, and route the jump action to the selected auction's detail
  page.
- Keep filter state in existing React state rather than adding URL query
  parameters, matching the current Explore behavior.
- Keep locale fixed to PHP and omit the reference's simulated currency menu.

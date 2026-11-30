# BidPH Marketplace UI and Bidding Design

## Intent

Make BidPH feel like a real, established Philippine auction marketplace rather than a
student project. Raise the quality of the four surfaces that carry the product —
authentication, bidding, listing cards, and listing detail — and normalize the shared
primitives underneath them so the whole site reads as one system.

The goal is **interaction and information hierarchy**, not decoration. Every displayed
value must come from the existing authenticated API and the live Supabase project. No
mock data, no decorative controls, no new backend architecture.

## Goals

- Replace the email-only magic-link form as the primary email path with real
  Supabase email/password sign-in, registration, and password recovery, while keeping
  Google OAuth and the existing email-link route working.
- Make login, signup, recovery, and post-login profile completion clear, accessible,
  responsive, and safe against accidental backdrop interaction.
- Preserve and verify server-authoritative bid rules; improve the bid form, duplicate
  submit handling, live state, history, and feedback.
- Present seller listings consistently, with a clear hierarchy, and make detail pages
  give buyers everything they need before placing a bid.
- Add a structured listing condition that sellers set and buyers read, without
  fabricating condition values for existing listings.
- Keep existing Supabase, API, realtime, deployment, and Google-login integrations
  intact.

## Non-goals

- Replacing the backend with direct browser-to-database bidding or a new
  database/RPC architecture.
- Changing auction policy, payment/checkout, shipping, identity verification, or
  settlement behavior.
- Rebuilding the application, adding unrelated pages/features, or introducing
  decorative content and fake listings.
- Migrating existing listings to an assumed condition.
- Introducing a CSS framework (Tailwind) or component library (shadcn/Radix). The
  project is hand-written CSS with a token block; adding a framework would be a rewrite
  and would violate "do not rebuild everything unnecessarily".
- Adding a dark theme, new fonts, or a new palette.

## Anti-goals

- Frontend-only validation presented as authoritative bidding security.
- Removing working Google sign-in, email-link compatibility, notifications, realtime
  updates, or anti-snipe behavior.
- Replacing product images or live seller/bid data with placeholders.
- Broad visual restyling that loses BidPH's existing navy/blue editorial identity
  (Fraunces + DM Sans + DM Mono).
- "AI slop": excessive gradients, glassmorphism, glow, rounded-everything, oversized
  headings, repetitive card grids, decorative animation with no purpose.

## Scope decision

**Deep pass on the four named surfaces + normalize shared primitives.**

Redesigned in depth:

1. Sign in / sign up / password recovery modal
2. Bidding panel on the listing detail page
3. Seller listing card (the shared `AuctionCard`)
4. Listing detail page

Normalized so the rest of the app inherits consistency without being redesigned
page-by-page:

- CSS token block (add semantic spacing / type / radius / state tokens alongside the
  existing color tokens)
- Buttons, form fields, inputs, labels, focus rings, disabled states
- Status / badge / pill primitives
- Surfaces, dividers, empty states, loading skeletons, error notices
- Modal + overlay primitives

Home, Explore, Seller Studio, and the Account hub are **not** redesigned page-by-page.
They consume the normalized primitives and stay otherwise as they are.

## Current implementation (verified by reading the code and the live project)

### Authentication — `src/App.tsx:5986-6250`, `src/lib/supabase-backend.ts:713-753`

Exists:

- Sign in / Create account tablist (`:6030-6055`) with `role="tab"` /
  `aria-selected`.
- Google OAuth button with the real Google mark SVG (`:6057-6088`).
- Email form with `type="email"`, `required`, and derived display-name fallback
  (`:6094-6188`).
- `signInBusy` loading state on every action (`:625`).
- Escape-key close and backdrop `onMouseDown` close (`:1290-1296`, `:5992`).
- `role="dialog" aria-modal="true" aria-labelledby` on the overlay (`:5989-5991`).

Gaps:

- **No password field at all.** The email path is magic-link only
  (`signInWithOtp`, `supabase-backend.ts:721`).
- No show/hide password toggle, no Forgot Password, no reset-email request.
- No `autoComplete` on any field (`current-password`, `new-password`, `email`,
  `name`) — breaks password managers.
- Validation is one shared `signInError` string (`:6172`), not field-level. No error
  summary, no `role="alert"` / `aria-live` on the error or notice paragraphs
  (`:6172-6175`).
- No focus trap, no initial focus, no focus restore on close, no body scroll lock.
- `signInNotice` and `signInError` are not cleared when the modal is reopened.
- `src/appdeploy-client.d.ts:23-30` declares only `getUser`, `signInWithRedirect`,
  `signOut`, `onAuthStateChanged` — no password methods to call.
- The local stub `src/stubs/appdeploy-client.ts` must grow in lockstep.

### Bidding — `src/App.tsx:1462-1489`, `:2998-3165`, `src/lib/supabase-backend.ts:755-793`

Exists and is good — keep it:

- Server-authoritative `place_bid` RPC. Verified against production: `bid_too_low`,
  `already_leading_this_auction`, `sellers_cannot_bid_on_own_listings` all enforced
  server-side.
- Live countdown ticking at 1 s (`:221-265`) with `urgent` / `critical` thresholds.
- Realtime subscription to `bids` INSERT broadcasting `bid_placed`
  (`supabase-backend.ts:763-776`).
- Confirm-before-bid by default with a "1-click fast bid" opt-in (`:3129-3141`).
- Quick-bid chips de-duplicated by amount (`:3027-3031`).
- Conflict handling: on a stale minimum the API returns `minimumBid`, the UI reloads
  the detail and tells the user the new minimum (`:1446-1453`).
- Whole-peso and range validation on the custom input (`:3091-3095`, `:3106-3112`).

Gaps:

- No explicit **leading / outbid / ended / not-your-lot** state banner. The user has to
  infer it from a disabled button plus a toast.
- Server error codes are surfaced as raw-ish text via `getError(error).replaceAll('_',' ')`
  (`:1455`) rather than mapped to plain, actionable sentences.
- No error summary linking to the bid field; no `role="alert"` on the bid error.
- The bid input has no `inputMode="numeric"`, no currency affordance beyond the `₱`
  prefix, and no `aria-describedby` explaining the minimum.
- The minimum next bid is not visually prominent next to the current bid.
- No live-region announcement when someone else outbids you while you are on the page.

### Listing cards — `src/App.tsx:450-541`

Exists — one shared component, no duplication:

- `card-media-wrap` + `card-image-button` + `ProductVisual` (`:472-479`).
- Single status pill with `live-dot`, "Ending soon" / "Ended" / bid count (`:480-494`).
- Watch toggle with `aria-pressed`-style labelling (`:495-501`).
- Title, current/starting price, `card-next-min` "Next ₱X" (`:504-525`).
- Countdown cell (`:517-524`).
- Seller avatar + name, and a `card-bid-cta` (`:526-537`).
- Loading skeleton `AuctionCardSkeleton` (`:322-331`) and `EmptyState` (`:543-568`).

Gaps:

- **No category label.** The user asked for category in the card hierarchy; today the
  status pill carries the bid count instead.
- Title is a `<button className="card-title">` — no heading semantics, so the card
  list has no `h3` outline for screen readers.
- No explicit View Details vs Bid Now distinction — one CTA does both.
- Image aspect ratio / crop consistency is not guaranteed by the component (depends on
  `ProductVisual` + CSS); needs one enforced ratio across home, explore, and search.
- Status is duplicated in places: bid count in the pill, bid count again implied by
  the price block.
- Color is the only differentiator on the "ending soon" state.

### Listing detail — `src/App.tsx:~2880-3200`

Exists: image gallery + lightbox, title, description, seller block with rating,
current bid, starting price, minimum increment, live countdown, quick-bid chips,
custom bid input, bid form, bid history list, watchlist, share, report, marketplace
safety block, and the seller/self / already-leading states (`:3162-3165`).

Gaps:

- **No listing condition.** The `public.auctions` table has no `condition` column
  (verified against the live project), and seller descriptions currently ask sellers
  to mention condition in prose.
- Information hierarchy is flat — current bid, starting price, minimum next bid, and
  countdown are not presented as one scannable price panel.
- No sticky buy-panel on desktop, so a long description pushes the bid form off
  screen.

### Live Supabase constraints (read via `supabase config pull`)

- `auth.enable_signup = true` (auth and email) — password signup is permitted.
- `auth.email.enable_confirmations = true` — **a new password signup must click a
  confirmation email before it can sign in.**
- `auth.minimum_password_length = 6`, `auth.password_requirements = ""` — weak.
- `auth.rate_limit.email_sent = 2` per hour — **Forgot Password is effectively
  unusable in production today.**
- `auth.email.max_frequency = "1m0s"`.
- `auth.additional_redirect_urls` already includes the Vercel prod alias, the team
  alias, `https://*.vercel.app`, and both local dev URLs. Recovery links redirect to
  `window.location.origin`, so they land on whichever host the user came from.
- `auth.sms.twilio.enabled` is `true` remotely; the app's SMS path is separate.

### Design system — `src/index.css`

Existing token block (`:5-21`): `--navy`, `--navy-2`, `--blue`, `--blue-dark`,
`--blue-soft`, `--ink`, `--muted`, `--line`, `--paper`, `--ground`, `--green`,
`--danger`, `--mono`, `--serif`, `--shadow`. Fonts: Fraunces (display), DM Sans
(body), DM Mono (numerals/labels).

Missing: a spacing scale, a type scale, a radius scale, semantic state tokens
(success / warning / info / focus), and a named form-control primitive. Many component
rules hardcode hex values instead of referencing tokens.

## Approaches considered

### A. Extend the existing auth and API architecture — **selected**

Add password methods to the Supabase auth adapter, its local stub, and the ambient
type declaration; keep Google OAuth and email OTP as alternatives. Improve the
existing React components and shared CSS in place. Keep the existing API as the
authority for bids; add focused validation/concurrency coverage. Carry a new optional
`condition` field through seller create/edit → API persistence → cards → detail.

**Tradeoff:** the current API surface stays; email auth and the listing record shape
gain backward-compatible paths. Smallest safe change, and it follows the instruction
not to replace working integrations.

### B. Move auth and bidding to a new Supabase RPC/database design

Create or change database functions, policies, and client flows for credentials and
atomic bid placement, then migrate existing behavior.

**Tradeoff:** could centralize guarantees in the database, but requires schema/RLS
migrations and risks breaking the established API, realtime, auth hydration, and
deployment. Not justified for this task.

## Selected behavior and design

### 1. Authentication

**Auth adapter** — extend `src/lib/supabase-backend.ts`, `src/stubs/appdeploy-client.ts`,
and `src/appdeploy-client.d.ts` together:

- `signInWithPassword(email, password)`
- `signUpWithPassword(email, password, metadata)` → returns
  `{ needsEmailConfirmation: boolean }`
- `resetPasswordForEmail(email, redirectTo)`
- `updatePassword(password)` (for the post-recovery completion screen)

Each throws the underlying Supabase error so the UI can map it to a real message.
The ambient declaration is the contract; the stub mirrors it for local dev.

**Modal structure** — a single dialog, max-width 460 px, scrolling internally on short
viewports:

- Editorial header: brand lockup, one-line purpose statement that changes with the
  mode, close button.
- Mode switch: `Sign in` / `Create account` as a proper tablist. Switching modes
  clears field errors but keeps the email the user typed.
- Google OAuth remains the primary, first action.
- Divider, then the email path with **two sub-modes**: `Password` (default) and
  `Email link` (the existing magic-link route, preserved for existing users).
- `Password` mode: email field, password field with a show/hide toggle button
  (`aria-pressed`, `aria-label`), and a `Forgot password?` link that switches to a
  recovery view.
- `Create account` adds a full-name field and the existing buyer/seller role picker.
- Recovery view: email field → "Send reset link" → success state naming the email.
  Back link returns to sign-in.
- After successful password sign-up, because `enable_confirmations = true`, show a
  dedicated **"Check your email"** confirmation state with the address and a
  resend affordance, instead of a generic success toast.

**Validation and feedback**

- Field-level errors rendered under each field, `aria-invalid` on the input,
  `aria-describedby` pointing at the message.
- An error summary at the top of the form on failed submit, `role="alert"`,
  focusable, with each entry linking to its field. Focus moves to the summary once
  per failed submit, not on every blur.
- Submit states: idle → submitting (button disabled, label changes) → success or
  error. Errors are announced (`role="alert"` / `aria-live="polite"`).
- Email is validated for shape before the network call. Password is validated for
  length and, for sign-up, that the two entries match.

**Modal behaviour**

- Focus moves into the dialog on open (first field or the dialog itself) and returns
  to the trigger on close.
- Focus is trapped inside the dialog for Tab / Shift+Tab.
- Escape closes (unless a request is in flight).
- Body scroll is locked while open and restored on close.
- The backdrop closes only on a click that starts and ends on the backdrop itself.
- The dialog scrolls internally; the page behind does not.

**Profile completion** stays a separate, gated step as it is today. It keeps name,
phone, city, and role, gains the same field-level validation and error summary, and
its mobile layout must survive the on-screen keyboard.

### 2. Bidding

The server stays the authority for every rule. The UI changes to make state legible:

**Price panel** (right column on desktop, sticky; first block on mobile):

- Current bid, large, in the display face, with the bid count beside it.
- Minimum next bid, explicitly labelled, always visible.
- Starting price as secondary metadata.
- Countdown with a plain-language urgency treatment, and a per-state label
  ("Ends in", "Ending now", "Ended").
- Highest bidder: name when known, otherwise "No bids yet" — never a blank.

**Bid form**

- Quick-bid chips: `Min`, `+₱250`, `+₱500`, `+₱1,000`, de-duplicated, each showing
  its resulting peso amount.
- Custom amount input: `type="text"` with `inputMode="numeric"` (so mobile shows a
  numeric keypad without the spinner), a `₱` prefix, `aria-describedby` pointing at
  the minimum-bid hint, and an inline hint that states the minimum in words.
- Primary `Place bid` button, disabled while a request is in flight and while the
  amount is below the minimum.
- A single, explicit **state banner** above the form, one of:
  `You are the highest bidder` · `You have been outbid` · `This auction has ended` ·
  `This is your own listing` · `Sign in to bid`. Each replaces the others — never
  stacked.
- Keep the "1-click fast bid" opt-in and the confirm dialog, but confirm the
  confirm-dialog copy states the exact amount and the minimum.
- A `role="status"` live region announces `New highest bid ₱X` when realtime reports
  someone else's bid while the page is open.

**Feedback**

- Server error codes map to plain sentences, e.g. `bid_too_low` → "Someone bid while
  you were typing. The minimum is now ₱2,600."; `already_leading_this_auction` →
  "You are already the highest bidder."; `sellers_cannot_bid_on_own_listings` →
  "You cannot bid on your own listing."; `auction_is_not_live` → "This auction is no
  longer open for bidding."
- After a successful bid, the panel renders the auction state returned by the server,
  not the local guess.

**Bid history** — a real list, newest first, showing amount, bidder (masked when the
bidder is not the signed-in user), relative time, and a "Leading" marker on the top
entry. Empty state says the first accepted bid will appear here.

### 3. Listing cards

One shared `AuctionCard`, one hierarchy, used on home, explore, search, and watchlist:

1. **Image** — one enforced aspect ratio (4:3) across every grid, `object-fit: cover`,
   consistent cropping, `loading="lazy"`, and a neutral placeholder for a missing
   image.
2. **Status** — one treatment only. A single status pill carries either "Live" /
   "Ending soon" / "Ended" / "Awaiting approval"; the **bid count moves out of the
   pill** into the price block, so status is not doing two jobs.
3. **Category** — a quiet eyebrow above the title, not a second badge.
4. **Title** — an `h3` (heading semantics restored), two-line clamp, `min-height` so
   cards align.
5. **Price** — current bid (or starting price) prominent, with the minimum next bid
   as a small "Next ₱X" line.
6. **Countdown** — in a tabular-numeral cell so digits do not jitter each second.
7. **Bid count** — in the price block, as text.
8. **Seller** — avatar + name, small.
9. **Action** — one clear CTA: `Bid` for live lots, `View results` for ended ones.
   The whole title remains the link to the detail page.

Hover: image scales by ~1.03 inside a fixed frame (no layout shift), title underlines,
CTA darkens. Status is never conveyed by color alone — the pill always carries text,
and urgency adds an icon or label, not just a hue.

### 4. Listing detail

- **Gallery** — large primary image with a consistent 4:3 frame, thumbnails below,
  existing lightbox preserved. Images scale to the container.
- **Buy panel** — the price panel and bid form from section 2, sticky on desktop.
- **Meta grid** — category, condition, listed date, duration, seller link, condition
  chip. Condition reads `Not specified` when the record has none — never inferred.
- **Description** — full width, readable measure, no invented structure.
- **Seller block** — avatar, name, rating, member-since / listings count where the
  data exists, and the existing profile link.
- **Bid history** — as above.
- **Status** — one explicit status line near the title.

### 5. Shared primitives (normalized, not redesigned)

- Token block gains: `--space-1..8`, `--radius-sm/md/lg`, `--text-xs..3xl`,
  `--state-success/warning/info/danger`, `--focus-ring`, `--overlay-scrim`.
- Component rules reference tokens instead of raw hex.
- One `.field` treatment for every text input / select / textarea: height, padding,
  border, focus ring, disabled and error states, `font-size: 16px` on mobile so
  iOS does not zoom.
- One `.status-pill`, one `.eyebrow`, one `.btn` scale (sm / md / lg), one
  `.surface` treatment.
- Focus rings visible on every interactive element; never removed without a
  replacement.
- `prefers-reduced-motion` respected by every new transition.
- Touch targets ≥ 44 px for header and nav controls on mobile.

### 6. Listing condition

- New nullable column `public.auctions.condition` (text) with a CHECK constraint
  allowing exactly: `new`, `like_new`, `good`, `fair`, `parts`. `NULL` = not
  specified. Applied as a migration through the existing `supabase/schema.sql`
  path.
- Required in new and edited seller listings; optional in the stored record so
  existing rows stay valid.
- Persisted through the existing auction create/update API path.
- Displayed on the detail page as a chip, and on the card only where it fits
  without crowding.
- Never inferred from the free-text description.

## Validation

- Vitest coverage for: the new auth adapter methods and their outcomes (against the
  local stub), field-level validation rules, server error-code → message mapping,
  condition persistence and legacy rows without condition, and bid minimum/conflict
  handling.
- Extend `src/styles.test.ts` for the new token and primitive guarantees.
- Run the full existing Vitest suite, `npx tsc --noEmit`, and a production build.
- Drive the real app in headless Chromium at 375 px, 768 px, and 1440 px:
  sign in with a password, sign up, request a reset, place a bid, reject a
  too-low bid, view an auction card, and open a detail page. Assert zero console
  and page errors.
- Verify against the live Supabase project that a new password signup reaches the
  "check your email" state and that the bid panel reflects the server's new minimum
  after a conflict.
- Do not use real customer credentials. Demo accounts are acceptable for local and
  live verification and must be rotated afterwards.

## Calls left to the builder

- Use the existing Supabase SDK APIs and the current API/transaction primitives.
- Keep the new listing condition optional in the stored record for legacy
  compatibility, but required in new seller submissions.
- Reuse the current component patterns and test infrastructure; add no dependency.
- Map error codes to messages in one place rather than at each call site.
- Apply the already-staged mobile fixes (44 px header/nav touch targets, 16 px form
  font on mobile, notification popover anchored to the viewport edge) — they match
  the touch-target and input-zoom guidance and ship with this work.

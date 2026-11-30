# BidPH Authentication and How-It-Works Modals

## Intent

Adapt the supplied Lotclock split-screen sign-in/register modal for BidPH and add a compact “How bidding works” modal for visitors who want a quick explanation without leaving the home page.

## Goals

- Carry over the reference’s editorial split-screen composition, clear sign-in/register switch, and responsive presentation.
- Preserve BidPH’s existing React authentication behavior: Google, password, email link, recovery, validation, loading/error feedback, and buyer/seller selection.
- Use live BidPH auction data in any auth-side listing preview; show a neutral fallback when no active lot is available.
- Add an accessible “How bidding works” dialog with BidPH’s real four-step explanation. The hero CTA opens it; its registration CTA closes it and opens the existing register flow.
- Keep the `/how-it-works` page and header route available.

## Non-goals and constraints

- Do not copy the reference’s standalone HTML/JavaScript or demo auction data.
- Do not claim USD pricing, escrow, insured dispatch, or a $25,000 bidder paddle. BidPH uses PHP, a 60-second anti-snipe window, and does not hold payments or escrow.
- Do not change authentication providers, backend contracts, auction rules, or the full guide page’s existing content.
- Retain keyboard, backdrop, focus, scroll-lock, and small-screen behavior for dialogs.

## Approaches

- **Adapt the existing React modal (chosen):** use the reference’s split-screen hierarchy and styling while retaining BidPH’s form, state, and auth handlers; add a separate accurate explainer dialog. This best matches the reference without breaking real flows.
- **Style-only update:** preserve the existing modal composition and apply colors/spacing only. This is lower-risk but misses the requested split-screen design.
- Copying the standalone HTML/JavaScript was rejected because it duplicates auth logic and includes product claims and demo data that do not match BidPH.

## Acceptance criteria

- Sign-in and registration still call the existing auth handlers and retain all current validation and recovery behavior.
- The auth modal presents the split-screen design on wider viewports and a usable form-first layout on mobile.
- The hero’s “How BidPH works” action opens a dismissible, keyboard-accessible explainer; the guide remains reachable at `/how-it-works`.
- The explainer’s registration CTA opens the existing create-account state.
- No placeholder claims or fake auction values appear in either dialog.
- Relevant tests, type-check, and production build pass; desktop and mobile layouts are visually checked.

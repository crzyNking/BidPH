# Modern Header and 3D Hero Design

## Intent

Redesign only the BidPH header and home hero. The goal is a more modern,
marketplace-oriented first screen that feels editorial and immediate without
losing the existing navy/blue identity or live auction data.

## Approaches

### A. Organized 3D marketplace showcase - selected

Use the existing live auction card as the hero's focal object while the existing
Three.js scene provides depth behind it. Remove competing floating badges and
decorative captions. Present the live lot, current bid, countdown, and primary
action as one intentional composition.

Tradeoff: the hero remains visually rich and distinctive, but it requires
careful responsive cropping and a reliable 2D fallback.

### B. 2D live-auction panel

Keep the hero on CSS and product imagery only, with a larger live panel.

Rejected because it underuses the already-working 3D scene and would make this
feel more like a generic marketplace template.

## Header

- Keep the current sticky behavior, live search action, account controls, mobile
  menu, notification behavior, and route semantics.
- Replace the segmented floating-pill navigation treatment with a quieter
  underline/tab model.
- Reduce unnecessary outer surfaces and shadows.
- Give the brand, navigation, utilities, and account area clear left/center/right
  zones.
- Use a white/navy/blue restrained palette, with no new gradient or decoration.
- Preserve 44px touch targets, visible focus, `aria-current`, and the existing
  mobile navigation.

## Hero

- Convert the existing hero from a headline plus decorative art area into a
  balanced marketplace showcase:
  - left: clear heading, short marketplace description, primary/secondary actions;
  - right: a large but not oversized live auction surface.
- The live auction surface should use real `endingSoon[0]` data.
- Keep current bid, countdown, and lot title as the strongest metadata.
- Use a single status treatment: “Live now” plus a short closing countdown.
- Reduce the hero status badges and floating note to one compact, optional
  product-status row.
- Keep `Hero3D` behind the DOM content as an atmosphere layer, not as an
  independently distracting subject.
- Keep the existing 2D product card and placeholder fully usable when WebGL,
  reduced-motion, or the custom GLB is unavailable.

## Responsive Behavior

- Desktop: wide two-column composition with the hero copy and live auction panel
  visually aligned.
- Tablet: reduce spacing and 3D scale while preserving two columns above a
  narrower breakpoint.
- Mobile: stack copy above the live panel; compact header with search, account,
  and menu; no horizontal overflow.
- Prevent 3D pointer or animation changes from blocking navigation or buttons.

## Non-goals

- No redesign of auction cards, detail pages, auth, or seller/account pages.
- No new fonts, palette, routing, backend integration, or decorative copy.
- No replacement of the existing live auction data with mock values.
- No new dependencies.

## Success Criteria

- Header actions remain complete and accessible.
- Live lot title, image, bid, countdown, and link are visible and accurate.
- The 3D scene enhances rather than obscures the live auction.
- WebGL failure and reduced-motion use existing stable fallbacks.
- Desktop, tablet, and mobile layouts have no horizontal overflow.
- Existing tests, type-check, and build remain green.

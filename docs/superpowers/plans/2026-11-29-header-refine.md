# Header Refine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (Native). checkbox syntax.

**Goal:** Refine header (a11y, targets, active semantics, scroll elevation, no-wrap); no regression.
**Architecture:** CSS in `src/index.css` + minor semantic attributes + tiny scroll listener in `src/App.tsx`.
**Tech Stack:** React19/Vite/TS, vitest.
**Spec:** `docs/superpowers/specs/2026-11-29-header-refine-design.md`

## Global Constraints
- typecheck clean; tests green; build ok; `prefers-reduced-motion`; `:focus-visible`; ≥44px targets; no new deps; AppDeploy untouched.

## Review Focus
- keyboard user: focus not obscured by sticky header; visible focus; active nav announced.
- screen reader: `aria-current`, notification unread in label, `aria-expanded`/`aria-controls`.
- small screen mobile menu: targets ≥44, no wrap, no overflow.
- reduced-motion: scroll elevation no animation.
- no-JS: header still rendered (CSS).

---
### Task 1: header CSS
Modify `src/index.css`: `scroll-padding-top`; `.header-icon`/`.mobile-menu-button` min 44; `.account-trigger` min-height 44; `.header-search` nowrap + `min-width:0`; `.site-header.is-scrolled`. 
### Task 2: semantics + scroll state
Modify `src/App.tsx`: nav `aria-current`; notification label unread; `headerScrolled` state + `onScroll` effect; `is-scrolled` class. No logic change.
### Task 3: verify + TDD `src/styles.test.ts` additions.

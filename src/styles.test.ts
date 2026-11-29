import { describe, it, expect } from 'vitest';
// (hover + google tests appended below)
import { readFileSync } from 'node:fs';
// node:fs
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(resolve(here, 'index.css'), 'utf8');
const app = readFileSync(resolve(here, 'App.tsx'), 'utf8');

describe('refine + polish + perf + a11y', () => {
  it('smooth scrolling is enabled but disabled under reduced-motion', () => {
    expect(css).toMatch(/scroll-behavior:\s*smooth/);
    // reduced-motion block resets scroll behaviour
    const reduced = css.slice(css.indexOf('prefers-reduced-motion'));
    expect(reduced).toMatch(/scroll-behavior:\s*auto/);
  });

  it('buttons expose active, focus-visible and disabled states', () => {
    expect(css).toMatch(/\.button:focus-visible/);
    expect(css).toMatch(/\.button:active/);
    expect(css).toMatch(/\.button:disabled/);
  });

  it('auction cards use content-visibility for render perf', () => {
    const block = css.slice(css.indexOf('.auction-card'));
    expect(block).toMatch(/content-visibility:\s*auto/);
  });

  it('product images keep stable aspect-ratio', () => {
    expect(css).toMatch(/aspect-ratio:\s*1\.25\s*\/\s*1/);
  });

  it('images decode async and stay lazy; alt preserved', () => {
    expect(app).toMatch(/loading="lazy" decoding="async"/);
    expect(app).toMatch(/alt=\{auction\.title\}/);
  });
});

describe('header refine', () => {
  it('sticky header does not obscure focus/content (scroll-padding-top)', () => {
    expect(css).toMatch(/scroll-padding-top:\s*\d+px/);
  });
  it('header icon buttons meet 44px touch target', () => {
    expect(css).toMatch(/\.header-icon[^{]*\{[^}]*min-width:\s*44px/);
    expect(css).toMatch(/\.header-icon[^{]*\{[^}]*min-height:\s*44px/);
  });
  it('mobile menu button meets 44px target', () => {
    expect(css).toMatch(/\.mobile-menu-button[^{]*\{[^}]*min-(width|height):\s*44px/);
  });
  it('header search label does not wrap', () => {
    expect(css).toMatch(/\.header-search\s*\{[^}]*white-space:\s*nowrap/);
  });
  it('scrolled header elevation state exists', () => {
    expect(css).toMatch(/\.site-header\.is-scrolled/);
  });
  it('active nav is exposed to assistive tech', () => {
    expect(app).toMatch(/aria-current=\{[^}]*'page'/);
  });
  it('notification trigger announces unread count', () => {
    expect(app).toMatch(/unread/i);
    expect(app).toMatch(/aria-label=\{[^}]*unreadCount/);
  });
  it('scroll state toggles is-scrolled class', () => {
    expect(app).toMatch(/is-scrolled/);
  });
});

describe('profile hover + google sign-in', () => {
  it('account dropdown has no hover-breaking gap (bridge)', () => {
    expect(css).toMatch(/\.account-dropdown::before/);
  });
  it('account menu opens on hover and focus-within', () => {
    expect(css).toMatch(/\.account-menu:hover \.account-dropdown/);
    expect(css).toMatch(/\.account-menu:focus-within \.account-dropdown/);
  });
  it('explicit Google sign-in is present', () => {
    expect(app).toMatch(/Continue with Google/i);
    expect(app).toMatch(/signInWithGoogle/);
  });
});

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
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

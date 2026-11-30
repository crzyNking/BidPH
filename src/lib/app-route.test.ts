import { describe, expect, it } from 'vitest';
import { getAppRouteFromHash } from './app-route';

describe('app hash routes', () => {
  it('uses home for an auth callback hash', () => {
    expect(getAppRouteFromHash('#access_token=token&type=recovery')).toBe(
      '#/home'
    );
  });

  it('preserves a valid app route', () => {
    expect(getAppRouteFromHash('#/auction/auction-1')).toBe(
      '#/auction/auction-1'
    );
  });

  it('uses home when there is no hash', () => {
    expect(getAppRouteFromHash('')).toBe('#/home');
  });
});

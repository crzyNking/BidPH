import { describe, expect, it } from 'vitest';
import { isClosingWithin15Minutes } from './auction-filters';

const now = 1_700_000_000_000;
const fifteenMinutes = 15 * 60 * 1000;

describe('isClosingWithin15Minutes', () => {
  it('includes an auction ending exactly at the 15-minute cutoff', () => {
    expect(isClosingWithin15Minutes(now + fifteenMinutes, now)).toBe(true);
  });

  it('excludes an auction ending one millisecond beyond the cutoff', () => {
    expect(isClosingWithin15Minutes(now + fifteenMinutes + 1, now)).toBe(
      false
    );
  });

  it('excludes an auction that has already ended', () => {
    expect(isClosingWithin15Minutes(now - 1, now)).toBe(false);
  });

  it('excludes an auction without an end time', () => {
    expect(isClosingWithin15Minutes(null, now)).toBe(false);
    expect(isClosingWithin15Minutes(undefined, now)).toBe(false);
  });
});

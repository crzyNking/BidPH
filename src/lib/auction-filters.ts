export function isClosingWithin15Minutes(
  endAt: number | null | undefined,
  now: number
): boolean {
  const closingCutoff = now + 15 * 60 * 1000;
  return (
    typeof endAt === 'number' &&
    Number.isFinite(endAt) &&
    Number.isFinite(now) &&
    endAt > now &&
    endAt <= closingCutoff
  );
}

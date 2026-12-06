import { generateOrderNumber, ORDER_NUMBER_PATTERN } from './order-number.util';

describe('generateOrderNumber', () => {
  it('uses the MELO-YYMMDD-XXXXX format with the given date', () => {
    const value = generateOrderNumber(new Date(2026, 11, 6, 14, 30));
    expect(value.startsWith('MELO-261206-')).toBe(true);
    expect(value).toMatch(ORDER_NUMBER_PATTERN);
  });

  it('never uses look-alike characters in the suffix', () => {
    for (let i = 0; i < 500; i++) {
      const suffix = generateOrderNumber().split('-')[2];
      expect(suffix).not.toMatch(/[01OIL]/);
    }
  });

  it('does not repeat across many orders on the same day', () => {
    const day = new Date(2026, 11, 6);
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i++) seen.add(generateOrderNumber(day));
    // 5,000 draws from ~20.5M combinations: a repeat is possible but very unlikely (~0.06%).
    expect(seen.size).toBeGreaterThanOrEqual(4999);
  });
});

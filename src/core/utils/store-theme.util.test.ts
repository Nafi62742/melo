import { DEFAULT_STORE_THEME, storeThemeForCategory } from './store-theme.util';

describe('storeThemeForCategory', () => {
  it('keeps the current jewelry categories on the jewelry theme', () => {
    expect(storeThemeForCategory('earrings')).toBe('jewelry');
    expect(storeThemeForCategory('rings')).toBe('jewelry');
    expect(storeThemeForCategory('bracelets')).toBe('jewelry');
  });

  it('maps gadgets and toys, including new slugs that contain the keyword', () => {
    expect(storeThemeForCategory('gadgets')).toBe('gadgets');
    expect(storeThemeForCategory('smart-gadgets')).toBe('gadgets');
    expect(storeThemeForCategory('Toys')).toBe('toys');
    expect(storeThemeForCategory('plush-toys')).toBe('toys');
  });

  it('uses the jewelry palette when no category applies', () => {
    expect(DEFAULT_STORE_THEME).toBe('jewelry');
  });

  it('falls back to the default theme for "all", empty and unknown categories', () => {
    expect(storeThemeForCategory('all')).toBe(DEFAULT_STORE_THEME);
    expect(storeThemeForCategory('')).toBe(DEFAULT_STORE_THEME);
    expect(storeThemeForCategory(null)).toBe(DEFAULT_STORE_THEME);
    expect(storeThemeForCategory(undefined)).toBe(DEFAULT_STORE_THEME);
    expect(storeThemeForCategory('hair-clips')).toBe(DEFAULT_STORE_THEME);
  });
});

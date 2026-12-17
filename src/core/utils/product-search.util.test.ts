import { INITIAL_PRODUCTS } from '../data/products.data';
import { matchesSearch, normalizeSearchText, searchTermGroups } from './product-search.util';

const search = (query: string) => INITIAL_PRODUCTS.filter((p) => matchesSearch(p, query));
const inCategory = (category: string) => INITIAL_PRODUCTS.filter((p) => p.category === category);

describe('product search', () => {
  it('still finds English words and phrases', () => {
    expect(search('pearl').length).toBeGreaterThan(0);
    expect(search('Wreath Flowers').map((p) => p.slug)).toContain('earring-wreath-flowers');
    expect(search('')).toHaveLength(INITIAL_PRODUCTS.length);
  });

  it('matches every word in any order', () => {
    const results = search('silver ring');
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((p) => /silver/i.test(JSON.stringify(p)) && p.category === 'rings')).toBe(true);
    expect(search('ring silver')).toEqual(results);
  });

  it('finds a whole category from its Bangla name', () => {
    expect(search('আংটি')).toEqual(inCategory('rings'));
    expect(search('কানের দুল')).toEqual(inCategory('earrings'));
    expect(search('দুল')).toEqual(inCategory('earrings'));
    expect(search('ব্রেসলেট')).toEqual(inCategory('bracelets'));
  });

  it('understands Bangla word endings and mixed queries', () => {
    expect(search('আংটিগুলো')).toEqual(inCategory('rings'));
    const pearlEarrings = search('মুক্তার দুল');
    expect(pearlEarrings.length).toBeGreaterThan(0);
    expect(pearlEarrings.every((p) => p.category === 'earrings' && /pearl/i.test(p.name + p.tags))).toBe(true);
    expect(search('সিলভার ring')).toEqual(search('silver ring'));
  });

  it('understands Banglish and common English spellings', () => {
    expect(search('angti')).toEqual(inCategory('rings'));
    expect(search('earings')).toEqual(inCategory('earrings'));
    expect(search('jewellery')).toHaveLength(INITIAL_PRODUCTS.length);
  });

  it('reads Bengali digits', () => {
    expect(normalizeSearchText('৮mm')).toBe('8mm');
    expect(search('৮mm').map((p) => p.slug)).toContain('earring-8mm-pearl');
  });

  it('treats both spellings of য় the same', () => {
    const twoChars = 'ইয়াররিং'.normalize('NFD');
    expect(searchTermGroups(twoChars)).toEqual([['earring']]);
  });

  it('does not match a short Bangla word inside an unrelated word', () => {
    // "হার" (necklace) must not swallow "হার্ট" (heart).
    expect(searchTermGroups('হার্ট')).toEqual([['heart', 'love']]);
  });

  it('finds nothing for an unknown word', () => {
    expect(search('জাহাজ')).toHaveLength(0);
  });
});

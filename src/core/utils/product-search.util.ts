/**
 * Product search shared by the shop page and `productService.searchProducts`.
 *
 * Product data is written in English, so a search typed in Bangla (or Banglish, e.g. "angti")
 * is first mapped to the English words the catalogue uses. Each word of the query must match
 * the product somewhere (name, category, description or tags), in any order, so
 * "সোনালি আংটি" finds gold rings. Bengali digits are read as 0–9 ("৮mm" finds "8mm").
 */
import { Product } from '../models/product.model';
import { toAsciiDigits } from './customer-validation.util';

/**
 * Bangla and Banglish words → English words found in product data.
 * Longer phrases are matched first, so "কানের দুল" wins over "দুল".
 * Category slugs (earrings, rings, bracelets, gadgets, toys) are listed so a category word
 * matches every product in it.
 */
const WORDS: [string, string[]][] = [
  // Jewellery types
  ['কানের দুল', ['earring']],
  ['ইয়ার ক্লিপ', ['ear clip', 'clip']],
  ['ইয়ারক্লিপ', ['ear clip', 'clip']],
  ['ইয়াররিং', ['earring']],
  ['ঝুমকা', ['earring', 'tassel', 'drop']],
  ['দুল', ['earring']],
  ['ক্লিপ', ['clip']],
  ['আংটি', ['ring']],
  ['রিং', ['ring']],
  ['ব্রেসলেট', ['bracelet']],
  ['চুড়ি', ['bracelet', 'bangle']],
  ['বালা', ['bracelet', 'bangle']],
  ['নেকলেস', ['necklace']],
  ['হার', ['necklace']],
  ['মালা', ['necklace', 'garland']],
  ['চেইন', ['chain', 'necklace']],
  ['লকেট', ['pendant']],
  ['পেন্ডেন্ট', ['pendant']],
  ['গয়না', ['earrings', 'rings', 'bracelets', 'jewel']],
  ['গহনা', ['earrings', 'rings', 'bracelets', 'jewel']],
  ['অলংকার', ['earrings', 'rings', 'bracelets', 'jewel']],
  ['জুয়েলারি', ['earrings', 'rings', 'bracelets', 'jewel']],
  ['গ্যাজেট', ['gadget']],
  ['খেলনা', ['toy']],
  ['উপহার', ['gift']],
  ['গিফট', ['gift']],
  // Materials, colours and styles
  ['সোনালি', ['gold']],
  ['সোনা', ['gold']],
  ['গোল্ড', ['gold']],
  ['রুপালি', ['silver']],
  ['রুপা', ['silver']],
  ['সিলভার', ['silver']],
  ['মুক্তা', ['pearl']],
  ['পার্ল', ['pearl']],
  ['হীরা', ['diamond']],
  ['ডায়মন্ড', ['diamond']],
  ['ক্রিস্টাল', ['crystal']],
  ['পাথর', ['crystal', 'diamond', 'stone']],
  ['স্টিল', ['steel']],
  ['সিলিকন', ['silicone']],
  ['ফুল', ['flower', 'rose', 'camellia', 'bud']],
  ['গোলাপ', ['rose']],
  ['পাতা', ['leaf', 'clover']],
  ['হার্ট', ['heart', 'love']],
  ['ভালোবাসা', ['love', 'heart']],
  ['লাভ', ['love']],
  ['ফিতা', ['bow']],
  ['ক্রস', ['cross']],
  ['গাছ', ['tree']],
  ['চেরি', ['cherries', 'cherry']],
  ['কালো', ['black']],
  ['সাদা', ['white']],
  ['নীল', ['blue']],
  ['গোলাপি', ['pink']],
  ['লাল', ['red']],
  ['অ্যাডজাস্টেবল', ['adjustable']],
  ['ফ্রেঞ্চ', ['french']],
  ['কোরিয়ান', ['korean']],
  // Banglish
  ['kaner dul', ['earring']],
  ['jhumka', ['earring', 'tassel', 'drop']],
  ['dul', ['earring']],
  ['angti', ['ring']],
  ['anti', ['ring']],
  ['churi', ['bracelet', 'bangle']],
  ['bala', ['bracelet', 'bangle']],
  ['gohona', ['earrings', 'rings', 'bracelets', 'jewel']],
  ['goyna', ['earrings', 'rings', 'bracelets', 'jewel']],
  ['mukta', ['pearl']],
  ['shona', ['gold']],
  ['sona', ['gold']],
  ['rupa', ['silver']],
  ['khelna', ['toy']],
  // English words the data spells differently
  ['jewellery', ['earrings', 'rings', 'bracelets', 'jewel']],
  ['jewelry', ['earrings', 'rings', 'bracelets', 'jewel']],
  ['jewelery', ['earrings', 'rings', 'bracelets', 'jewel']],
  ['earing', ['earring']],
  ['bangle', ['bracelet', 'bangle']],
];

const SYNONYMS: [string, string[]][] = WORDS
  .map(([phrase, terms]) => [phrase.normalize('NFC'), terms] as [string, string[]])
  .sort((a, b) => b[0].length - a[0].length);

const BANGLA = /[ঀ-৿]/;

/**
 * Lowercases, turns Bengali digits into 0–9 and collapses spaces. NFC makes "য়" the same
 * whether a keyboard types it as one character or two.
 */
export function normalizeSearchText(value: string): string {
  return toAsciiDigits(value.normalize('NFC')).toLowerCase().replace(/\s+/g, ' ').trim();
}

/** One group per query word: the product matches the word if it contains any term in its group. */
export function searchTermGroups(query: string): string[][] {
  let rest = ` ${normalizeSearchText(query)} `;
  const groups: string[][] = [];
  // Known phrases and words, longest first. A Latin word must match whole (a plural "s" is
  // fine); a Bangla one may start a longer word ("আংটিটি", "দুলগুলো").
  for (const [phrase, terms] of SYNONYMS) {
    const pattern = BANGLA.test(phrase)
      ? new RegExp(`(?<![\\u0980-\\u09FF])${escapeRegExp(phrase)}[\\u0980-\\u09FF]*`, 'g')
      : new RegExp(`(?<=\\s)${escapeRegExp(phrase)}s?(?=\\s)`, 'g');
    if (pattern.test(rest)) {
      groups.push(terms);
      rest = rest.replace(pattern, ' ');
    }
  }
  for (const word of rest.split(' ').filter(Boolean)) {
    // A plural like "earrings" or "pearls" also matches the singular in the data.
    const singular = word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word;
    groups.push([singular]);
  }
  return groups;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function searchableText(product: Product): string {
  return normalizeSearchText(
    [product.name, product.categoryName, product.category, product.description, ...(product.tags ?? [])].join(' '),
  );
}

/**
 * True when `term` starts a word of `text`, so "ring" finds "rings" but not "earring", and
 * "pearl" finds "pearls".
 */
function startsWord(text: string, term: string): boolean {
  return new RegExp(`(?:^|[^a-z0-9\\u0980-\\u09FF])${escapeRegExp(term)}`).test(text);
}

/** True when the product matches the search query (an empty query matches everything). */
export function matchesSearch(product: Product, query: string): boolean {
  const q = normalizeSearchText(query);
  if (!q) return true;
  const text = searchableText(product);
  if (startsWord(text, q)) return true;
  return searchTermGroups(q).every((terms) => terms.some((term) => startsWord(text, term)));
}

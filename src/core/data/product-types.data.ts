/**
 * Offline seed product types (earrings, rings, bracelets) used before Supabase `product_types` or `localStorage` overrides load.
 */
import { ProductType } from '../models/product-type.model';

export const DEFAULT_PRODUCT_TYPES: ProductType[] = [
  {
    slug: 'earrings',
    name: 'Earrings',
    description: 'Hypoallergenic French-style ear clips and pearl earrings',
  },
  {
    slug: 'rings',
    name: 'Rings',
    description: 'Korean-style adjustable open rings and zircon bands',
  },
  {
    slug: 'bracelets',
    name: 'Bracelets',
    description: 'Light luxury crystal and four-leaf clover bracelets',
  },
];


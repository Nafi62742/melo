# MELO — Supabase Database Assets

```
supabase/
├── sql/              # Fresh-project setup scripts (run in numbered order)
│   ├── 01_schema.sql
│   ├── 02_customers_and_tracking.sql
│   ├── 03_store_content.sql
│   └── legacy/       # Patch scripts for older databases only
│       ├── product_types.sql
│       └── store_links.sql
└── csv/
    ├── imports/      # Ready-to-import Supabase Table Editor CSVs
    │   ├── supabase_product_types_import.csv
    │   └── supabase_products_import.csv
    └── source/       # Original raw inventory tracker spreadsheets
```

## Fresh Project Setup Order
Run each file in **Supabase → SQL Editor → New Query** in order:
1. `sql/01_schema.sql` — `admins`, `product_types`, `products`, base `orders`, `store_links`, RLS policies *(run once)*
2. `sql/02_customers_and_tracking.sql` — `customers` table, order tracking columns, indexes, demo customer
3. `sql/03_store_content.sql` — `store_content` table with default homepage hero

## Bulk CSV Import Order
If importing via **Table Editor → Import data** instead of clicking **Sync to DB** in `/admin`:
1. `csv/imports/supabase_product_types_import.csv` *(must go first — `products.category` references `product_types.slug`)*
2. `csv/imports/supabase_products_import.csv`

Full guide: [`docs/setup/infra/DATABASE_AND_CHAT_SETUP.md`](../docs/setup/infra/DATABASE_AND_CHAT_SETUP.md).

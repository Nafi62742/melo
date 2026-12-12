# MELO — Supabase Database Assets

```
supabase/
├── sql/              # Fresh-project setup scripts (run in numbered order)
│   ├── 01_schema.sql
│   ├── 02_customers_and_tracking.sql
│   ├── 03_store_content.sql
│   ├── 04_lock_admins.sql
│   ├── 05_delivery.sql
│   ├── 06_secure_orders.sql
│   ├── 07_private_customers.sql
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
4. `sql/04_lock_admins.sql` — removes public access to `admins` (only needed for databases created before it existed; run after the `/api/admin/login` deploy)
5. `sql/05_delivery.sql` — `orders."courierCost"`, the `delivery_settings` row (delivery prices and courier rates for admin → Delivery), and server-only writes to `store_content` (needs `SUPABASE_SERVICE_ROLE_KEY` on the server)
6. `sql/06_secure_orders.sql` — `order_items` and `stock_movements` tables, the `place_order()` function checkout uses, and read-only public access to products, product types and links; the public key can no longer insert orders
7. `sql/07_private_customers.sql` — removes all public access to `orders` and `customers`; the account page, order tracking and TrxID saving go through the server

## Bulk CSV Import Order
If importing via **Table Editor → Import data** instead of clicking **Sync to DB** in `/admin`:
1. `csv/imports/supabase_product_types_import.csv` *(must go first — `products.category` references `product_types.slug`)*
2. `csv/imports/supabase_products_import.csv`

Full guide: [`docs/setup/infra/DATABASE_AND_CHAT_SETUP.md`](../docs/setup/infra/DATABASE_AND_CHAT_SETUP.md).

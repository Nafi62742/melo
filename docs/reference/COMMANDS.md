# MELO — Useful Commands Cheat Sheet

Quick reference of essential terminal commands to run, test, and maintain the MELO store.

---

## 🚀 Running the Application

### Start Development Server
```bash
npm run dev
```
* **Storefront:** [http://localhost:3000](http://localhost:3000)
* **Admin Dashboard:** [http://localhost:3000/admin](http://localhost:3000/admin)
* **On a phone (same Wi-Fi):** open `http://<this computer's IP>:3000`. Find the IP with `ipconfig getifaddr en0`. `next.config.ts` allows `192.168.*.*` and `10.*.*.*` through `allowedDevOrigins`. Without that setting, the page loads but no buttons work (menu, chat, bag), because Next.js blocks its dev scripts for other addresses. After changing `next.config.ts`, the dev server restarts by itself.
* **Admin sign-in locally:** sessions use a built-in development secret, so no `SESSION_SECRET` is needed. `.env.local` must hold `SUPABASE_SERVICE_ROLE_KEY` once `04_lock_admins.sql` has been run; without it the server can no longer read the `admins` table and local admin sign-in fails.

### Second Copy With the Database Off (safe testing)
Runs a copy on port 3100 that never touches Supabase, next to a normal `npm run dev`. Every save stays in that browser. Sign in with the offline admin login in `src/core/server/admin-auth.ts` (it works only while no database is configured).
* **No internet / Supabase down while running `npm run dev`:** admin sign-in falls back to the same offline login, and customer sign-in falls back to the demo account or accounts saved in this browser. Supabase requests give up after 8 seconds. A production build (Vercel, `npm start`) never uses these fallbacks.
```powershell
$env:NEXT_PUBLIC_SUPABASE_URL=""; $env:NEXT_PUBLIC_SUPABASE_ANON_KEY=""; $env:SUPABASE_SERVICE_ROLE_KEY=""; $env:NEXT_DIST_DIR=".next-offline"; npx next dev -p 3100
```
Next.js may add `.next-offline/...` lines to `tsconfig.json` the first time; they can be removed.

### Production Build & Run
```bash
npm run build
npm run start
```

### Deploy to Vercel (Cloud Hosting)
```bash
npm run deploy         # Deploy preview branch
npm run deploy:prod    # Deploy to live production URL
```

### Publish Changes to Live Website (Vercel `live` branch)
Work happens on `dev` → merged into `main` → merged into `live` (only `live` deploys). See [`VERCEL_DEPLOYMENT.md`](../setup/infra/VERCEL_DEPLOYMENT.md).
```bash
git checkout live
git merge main
git push origin live
```

### First-Time Setup
```bash
npm install
cp .env.example .env.local   # then fill in the values you need (all optional for local dev)
```

---

## 🧪 Testing Commands

### Test a Single Feature / Service Only (Recommended)
```bash
npx jest src/core/services/product.service.test.ts
npx jest src/core/services/order.service.test.ts
npx jest src/core/utils/currency.util.test.ts
npx jest src/core/utils/slug.util.test.ts
```

### Run All Tests Once
```bash
npm test
```

### Interactive Test Watcher (Reruns on file save)
```bash
npm run test:watch
```

---

## 🧹 Code Quality & Linting

### Check Linter (Zero warnings policy)
```bash
npm run lint
```

### Type-Check Without Building
```bash
npx tsc --noEmit
```

---

## 🖼️ Image Conversion & Assets

### Convert Product Photos to WebP
```bash
npm run convert-images
```
*(Script source: [`scripts/convert-to-webp.mjs`](../../scripts/convert-to-webp.mjs))*

What it does:
* **Named photos** in `Products/Ear Rings`, `Products/Rings`, and `Products/Bracelets` → WebP (quality 85) in `public/products/earrings`, `rings`, and `bracelets`. Old `IMG_*` and `.jpg` files in those output folders are deleted first.
* **iPhone photos** (`IMG_*.HEIC`) → WebP in `public/slideshow/`. This step uses the macOS-only `sips` tool, so it only works on a Mac.

After adding a new photo, reference it from the product's `imageUrl` as `/products/<category>/<File%20Name>.webp` (spaces URL-encoded).

---

## 🛠️ Handy Utility Commands

### Kill Process if Port 3000 is Busy
```bash
lsof -ti :3000 | xargs kill -9
```

### Clear Next.js Build Cache
```bash
rm -rf .next
```

### Reset the Browser's Local Catalogue / Orders
The store caches products, orders, cart, and settings in `localStorage` (keys starting with `melo_`). To start fresh, run this in the browser DevTools console:
```js
Object.keys(localStorage).filter(k => k.startsWith('melo_')).forEach(k => localStorage.removeItem(k));
```

### View Uncommitted File Changes (Git Status)
```bash
git status
```


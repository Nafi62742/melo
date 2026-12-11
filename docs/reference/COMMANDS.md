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


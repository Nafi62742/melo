# MELO — WhatsApp Business Profile & Catalog

Everything to type into the **WhatsApp Business** app: the profile, automatic messages, quick replies and a 15-item starter catalog.

- **Checked against the live site on 2026-12-15.** Prices, stock and links came from the live store database on that date. If you have changed prices since, use the prices shown in `/admin`.
- For connecting WhatsApp to the website and taking manual orders, see [`SOCIAL_AND_WHATSAPP_SETUP.md`](./SOCIAL_AND_WHATSAPP_SETUP.md).

---

## 1. Before you start: is the site using the right number?

The website only sends customers to your WhatsApp with ordinary `wa.me` links. There is no API, webhook or Meta app to set up.

- **Number on the live site:** `01522111036` (`https://wa.me/8801522111036`). It is switched on.
- **Where it is set:** `/admin` → **Storefront** → **Chat & URLs** → `whatsapp`. You can type `017XXXXXXXX`; the site adds the `88` itself.
- **Make sure your WhatsApp Business account is registered on this same number.**

### If you ever change the number
`/admin` does not cover every place it appears. Update all of these:

1. **`/admin` → Chat & URLs → `whatsapp`.** This updates the floating chat button and "Order via WhatsApp" on product pages.
2. **`NEXT_PUBLIC_WHATSAPP_NUMBER` in Vercel.** This is the fallback used when nothing is saved in `/admin`.
3. **[`src/core/emails/invoice-template.ts`](../../../src/core/emails/invoice-template.ts).** The invoice email's "WhatsApp Support" link has the number written into the code.
4. **[`src/features/product-detail/product-detail.feature.tsx`](../../../src/features/product-detail/product-detail.feature.tsx).** The last fallback in `handleWhatsAppOrder`.
5. **Outside the code:** the bios on Facebook and Instagram, and [`FACEBOOK_AND_INSTAGRAM_SELLING_PLAYBOOK.md`](../../FACEBOOK_AND_INSTAGRAM_SELLING_PLAYBOOK.md).

> [!WARNING]
> On 2026-12-15 the live **Facebook** and **Messenger** links in `/admin` → Chat & URLs were `facebook.com/melobangladesh` and `m.me/melobangladesh`. The code treats "melobangladesh" as an old placeholder; its default page is `https://www.facebook.com/profile.php?id=61596527274952`. If melobangladesh is not your real page, fix both links in `/admin`.

---

## 2. What customers send you from the website

| Where on the site | The message that arrives |
| :--- | :--- |
| Floating chat button (every page except `/admin`) | "Hello MELO! I have a question about your collection." |
| Product page → **Order via WhatsApp** | "Hello MELO! I would like to order:" + product name, price, quantity, product link, then "Please confirm availability and Cash on Delivery details." |
| Invoice email → **WhatsApp Support** | "Hi MELO! Inquiry regarding Order MELO-XXXXXX" |
| Product page → **Share** icon | Nothing comes to you. It opens WhatsApp so the customer can share the product with a friend. |

---

## 3. Business profile

**Settings → Business tools → Business profile**

| Field | What to put |
| :--- | :--- |
| Name | `MELO` |
| Category | `Shopping & Retail` |
| About | `Jewelry • Gadgets • Curated Finds ✨ Cash on Delivery all over Bangladesh` |
| Website 1 | Your store web address. Until you have your own domain: `https://melo-bd.vercel.app` |
| Website 2 | Your real Facebook page (see the warning in section 1) |
| Email | Your store email |
| Address | Your pickup address, or leave it blank if you only sell online |
| Hours | Your hours, e.g. every day 10 AM – 10 PM |
| Profile photo | [`public/melo_icon_1024x1024.png`](../../../public/melo_icon_1024x1024.png) |

**Description:**
```
MELO — Jewelry • Gadgets • Curated Finds. Shop on our website or order right here on WhatsApp. Pay by Cash on Delivery or bKash. Delivery all over Bangladesh: Inside Dhaka ৳60 (1–2 days), Outside Dhaka ৳120 (3–4 days), free on orders over ৳1,500. Track your order any time on our website.
```

---

## 4. Automatic messages

**Greeting message** (Business tools → Greeting message):
```
Hi! Welcome to MELO ✨ Tell us which product you like (a link or a screenshot is fine) and we'll help you order. Cash on Delivery or bKash, delivery all over Bangladesh.
```

**Away message** (Business tools → Away message → "Outside of business hours"):
```
Thanks for messaging MELO! We're away right now and will reply as soon as we're back. You can also order any time on our website: https://melo-bd.vercel.app
```

---

## 5. Quick replies

**Business tools → Quick replies.** Type the shortcut in a chat to send the message.

**`/order`**
```
To confirm your order, please send: 1) Product name or link, and quantity 2) Full name 3) Phone number 4) Full delivery address 5) Payment: Cash on Delivery or bKash. Delivery: Inside Dhaka ৳60, Outside Dhaka ৳120, free over ৳1,500. Cash on Delivery adds ৳10.
```

**`/bkash`**: replace the brackets with the bKash number shown on the website checkout.
```
Please send the payment by bKash to [your bKash number] and reply with the Transaction ID (TrxID). We'll confirm your order as soon as we've checked it.
```

**`/confirm`**: send it after entering the order in `/admin` → **Manual Order (WA/FB)**, which gives you the order number.
```
Your MELO order is confirmed ✨ Order number: MELO-______. Total: ৳______. Inside Dhaka arrives in 1–2 days, outside Dhaka in 3–4 days.
```

**`/track`**
```
Track your order any time at https://melo-bd.vercel.app/account. Enter your phone number or your order number (MELO-XXXXXX).
```

> These fees are the site's defaults (৳60 / ৳120, free from ৳1,500, ৳10 COD). If you change delivery settings in `/admin`, update `/order` and the profile description to match.

**Optional chat labels:** `New order` · `Waiting bKash` · `Confirmed` · `Shipped` · `Delivered`

---

## 6. Catalog: 15 starter items

**Business tools → Catalog → Add new item.**

How the picks were made:
- On 2026-12-15 the store had 54 products, all jewellery and all in stock: 27 earrings, 25 rings and 2 bracelets.
- These 15 are mostly products marked **Featured**, with prices spread from ৳100 to ৳250.

How each field is filled:
- **Price** is the crossed-out "was" price on the site. **Sale price** is what the customer pays.
- **Item code** is the product's slug, so you can find it quickly when entering a manual order in `/admin`.
- **Country of origin** is **China**, because product costs are recorded in Chinese yuan (CNY). Change it for any product that came from elsewhere.
- **Image** files are in [`public/products/`](../../../public/products/) in this project, and the site shows the same picture.

> [!NOTE]
> The images are `.webp` files. If WhatsApp won't accept them, convert them to JPG first. On a Mac: open the file in Preview → **File → Export** → JPEG.

### Collection: Ear Clips

**1. Wreath Flowers Ear Clip**
- Price: `290`, Sale price: `240`
- Description: `French-style light luxury ear clip, no piercing needed. Hypoallergenic, with a soft clear silicone cushion for all-day comfort. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/earring-wreath-flowers`
- Item code: `earring-wreath-flowers`
- Country of origin: `China`
- Image: `public/products/earrings/Wreath Flowers.webp`

**2. Pearl Tassel Ear Clip**
- Price: `250`, Sale price: `195`
- Description: `Elegant pearl tassel ear clip, no piercing needed. Hypoallergenic, with a soft clear silicone cushion for all-day comfort. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/earring-pearl-tassel`
- Item code: `earring-pearl-tassel`
- Country of origin: `China`
- Image: `public/products/earrings/Pearl Tassel.webp`

**3. Asymmetric Flowers Ear Clip**
- Price: `240`, Sale price: `185`
- Description: `Mismatched flower ear clips, French-style light luxury, no piercing needed. Hypoallergenic, with a soft clear silicone cushion. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/earring-asymmetric-flowers`
- Item code: `earring-asymmetric-flowers`
- Country of origin: `China`
- Image: `public/products/earrings/Asymmetric Flowers.webp`

**4. Bow Diamond Ear Clip**
- Price: `240`, Sale price: `180`
- Description: `Sparkling bow ear clip, no piercing needed. Hypoallergenic, with a soft clear silicone cushion for all-day comfort. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/earring-bow-diamond`
- Item code: `earring-bow-diamond`
- Country of origin: `China`
- Image: `public/products/earrings/Bow Diamond.webp`

**5. Flowers Ear Clip**
- Price: `220`, Sale price: `175`
- Description: `French-style flower ear clip, no piercing needed. Hypoallergenic, with a soft clear silicone cushion for all-day comfort. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/earring-flowers`
- Item code: `earring-flowers`
- Country of origin: `China`
- Image: `public/products/earrings/Flowers.webp`

**6. Love Cross-Link Ear Clip**
- Price: `220`, Sale price: `175`
- Description: `Heart cross-link ear clip, no piercing needed. Hypoallergenic, with a soft clear silicone cushion for all-day comfort. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/earring-love-cross-link-all-with-transparent-silicone-cushion`
- Item code: `earring-love-cross-link` (shortened; the link above still uses the full slug)
- Country of origin: `China`
- Image: `public/products/earrings/Love Cross-Link all with transparent silicone cushion.webp`

**7. Golden Flowers Ear Clip**
- Price: `175`, Sale price: `140`
- Description: `Golden flower ear clip, no piercing needed. Hypoallergenic, with a soft clear silicone cushion for all-day comfort. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/earring-golden-flowers`
- Item code: `earring-golden-flowers`
- Country of origin: `China`
- Image: `public/products/earrings/Golden Flowers.webp`

### Collection: Rings

**8. J008 Gold Ring**
- Price: `250`, Sale price: `195`
- Description: `Korean-style gold open ring that adjusts to fit any finger. Tarnish-resistant finish for everyday wear. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/ring-j008-gold`
- Item code: `ring-j008-gold`
- Country of origin: `China`
- Image: `public/products/rings/J008 gold.webp`

**9. J119 Gold Ring**
- Price: `255`, Sale price: `195`
- Description: `Korean-style gold open ring that adjusts to fit any finger. Tarnish-resistant finish for everyday wear. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/ring-j119-gold`
- Item code: `ring-j119-gold`
- Country of origin: `China`
- Image: `public/products/rings/J119 gold.webp`

**10. J928 Micro Inlay Ring**
- Price: `255`, Sale price: `195`
- Description: `Korean-style open ring with tiny inlaid stones that adjusts to fit any finger. Tarnish-resistant finish. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/ring-j928-micro-inlay`
- Item code: `ring-j928-micro-inlay`
- Country of origin: `China`
- Image: `public/products/rings/J928 micro inlay.webp`

**11. J845 Silver Ring**
- Price: `245`, Sale price: `190`
- Description: `Korean-style silver open ring that adjusts to fit any finger. Tarnish-resistant finish for everyday wear. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/ring-j845-silver`
- Item code: `ring-j845-silver`
- Country of origin: `China`
- Image: `public/products/rings/J845 silver.webp`

**12. J997 Silver Ring**
- Price: `170`, Sale price: `130`
- Description: `Korean-style silver open ring that adjusts to fit any finger. Tarnish-resistant finish for everyday wear. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/ring-j997-silver`
- Item code: `ring-j997-silver`
- Country of origin: `China`
- Image: `public/products/rings/J997 silver.webp`

**13. J604 Gold Ring**
- Price: `130`, Sale price: `100`
- Description: `Korean-style gold open ring that adjusts to fit any finger. Tarnish-resistant finish for everyday wear. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/ring-j604-gold`
- Item code: `ring-j604-gold`
- Country of origin: `China`
- Image: `public/products/rings/J604 gold.webp`

### Collection: Bracelets

**14. Four-Leaf Clover Bracelet – Blue**
- Price: `330`, Sale price: `250`
- Description: `Four-leaf clover light luxury bracelet with sparkling blue crystal accents. Gift ready. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/bracelet-blue-diamond`
- Item code: `bracelet-blue-diamond`
- Country of origin: `China`
- Image: `public/products/bracelets/blue diamond.webp`

**15. Four-Leaf Clover Bracelet – White**
- Price: `315`, Sale price: `240`
- Description: `Four-leaf clover light luxury bracelet with sparkling white crystal accents. Gift ready. Cash on Delivery all over Bangladesh.`
- Link: `https://melo-bd.vercel.app/product/bracelet-white-drill`
- Item code: `bracelet-white-drill`
- Country of origin: `China`
- Image: `public/products/bracelets/white drill.webp`

### Group the items into collections
**Catalog → Add new collection**, then create these three and add the items:

| Collection | Items |
| :--- | :--- |
| Ear Clips | 1–7 |
| Rings | 8–13 |
| Bracelets | 14–15 |

---

## 7. Keeping it up to date

- **Stock is low:** each item had only 2–5 pieces. When one sells out on the site, tick **Hide item** in WhatsApp so nobody orders what you can't send.
- **Price changes:** if you change a price in `/admin`, change it in the WhatsApp catalog too. The catalog does not update by itself.
- **Custom domain:** when you move off `melo-bd.vercel.app`, update Website 1, the away message, `/track` and every catalog link.
- **Gadgets:** when you add gadget products on the site, add a **Gadgets** collection here too.

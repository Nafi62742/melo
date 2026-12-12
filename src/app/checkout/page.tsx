/** Storefront checkout route (`/checkout`), thin wrapper mounting `CheckoutFeature`. */

import { CheckoutFeature } from '@/features/checkout/checkout.feature';

export const metadata = {
  title: 'Secure Checkout | MELO Bangladesh',
  description: 'Fast, secure checkout with bKash or Cash on Delivery.',
};

/** Renders the checkout flow. */
export default function CheckoutPage() {
  return <CheckoutFeature />;
}


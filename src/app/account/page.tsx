/** Customer account and order-tracking route (`/account`), mounting `AccountFeature` in Suspense. */

import { Suspense } from 'react';
import { AccountFeature } from '@/features/account/account.feature';

export const metadata = {
  title: 'My Account & Order Tracking | MELO Bangladesh',
  description: 'Sign in to track your MELO jewellery orders and manage your bKash TrxID payments.',
};

/** Renders customer sign-in/registration and order tracking inside a Suspense boundary. */
export default function AccountPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-20 text-center text-xs text-ink-muted">
          Loading customer account &amp; tracking...
        </div>
      }
    >
      <AccountFeature />
    </Suspense>
  );
}


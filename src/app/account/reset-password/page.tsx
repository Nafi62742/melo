/** Password-reset route (`/account/reset-password?token=…`), opened from the reset email. */

import { Suspense } from 'react';
import { ResetPasswordFeature } from '@/features/account/reset-password.feature';

export const metadata = {
  title: 'Reset your password | MELO Bangladesh',
  robots: { index: false, follow: false },
};

/** Renders the new-password form inside a Suspense boundary (it reads `?token=`). */
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-20" />}>
      <ResetPasswordFeature />
    </Suspense>
  );
}

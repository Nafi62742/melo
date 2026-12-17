/** Storefront homepage route (`/`), thin wrapper mounting `HomeFeature`. */

import { HomeFeature } from '@/features/home/home.feature';

export const metadata = {
  alternates: { canonical: '/' },
};

/** Renders the storefront homepage. */
export default function HomePage() {
  return <HomeFeature />;
}

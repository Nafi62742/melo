/** Storefront homepage route (`/`), thin wrapper mounting `HomeFeature`. */

import { HomeFeature } from '@/features/home/home.feature';

/** Renders the storefront homepage. */
export default function HomePage() {
  return <HomeFeature />;
}

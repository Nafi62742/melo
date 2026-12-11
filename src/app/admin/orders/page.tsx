/** Admin orders route (`/admin/orders`), opening directly on the Orders & bKash section. */

import { AdminClient } from '../admin-client';

export const metadata = {
  title: 'Orders & bKash Fulfillment | MELO Admin',
  description: 'Manage customer orders, bKash verification, and courier tracking.',
};

/** Mounts the client-only admin workspace focused on the `orders` section. */
export default function AdminOrdersPage() {
  return (
    <div className="admin-theme min-h-screen bg-slate-50 text-slate-900">
      <AdminClient initialSection="orders" />
    </div>
  );
}

/** Admin route layout (`/admin/*`): applies the neutral slate `.admin-theme` wrapper. */

import React from 'react';

/** Wraps admin pages in the `.admin-theme` slate container. */
export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="admin-theme min-h-screen w-full bg-slate-50 text-slate-900">
      {children}
    </div>
  );
}

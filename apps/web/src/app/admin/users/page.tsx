import { Suspense } from "react";

import { AdminUsersPage } from "@/features/admin/admin-overview";
import { AdminOverviewSkeleton } from "@/features/admin/admin-skeletons";

// The verification filter is read from the URL in the browser, so the page itself is prerendered
// and the skeleton streams in first.
export default function AdminManageUsersPage() {
  return (
    <Suspense fallback={<AdminOverviewSkeleton mode="users" />}>
      <AdminUsersPage />
    </Suspense>
  );
}

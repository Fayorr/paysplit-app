import { AdminOverviewPage } from "@/features/admin/admin-overview";

export default async function AdminUsersPage({ searchParams }: {
  searchParams: Promise<{ verification?: string | string[] }>;
}) {
  const { verification } = await searchParams;
  const filter = verification === "verified" ? "Verified" : verification === "unverified" ? "Unverified" : "All";
  return <AdminOverviewPage key={filter} mode="users" initialFilter={filter} />;
}

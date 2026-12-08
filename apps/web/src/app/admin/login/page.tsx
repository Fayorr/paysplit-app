import { AdminLogin } from "@/features/admin/admin-login";

export default async function AdminLoginPage({ searchParams }: {
  searchParams: Promise<{ session?: string | string[] }>;
}) {
  const { session } = await searchParams;
  return <AdminLogin sessionUnavailable={session === "unavailable"} />;
}

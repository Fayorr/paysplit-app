import { AdminUserPage } from "@/features/admin/admin-user";

export default async function AdminManageUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AdminUserPage key={id} id={id} />;
}

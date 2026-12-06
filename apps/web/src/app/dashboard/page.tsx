import { Dashboard } from "@/features/dashboard/dashboard";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ setup?: string | string[] }> }) {
  const { setup } = await searchParams;
  return <Dashboard key={setup === "1" ? "setup" : "overview"} startChecklist={setup === "1"} />;
}

import { Dashboard } from "@/features/dashboard/dashboard";

// Static on purpose: the dashboard shell and its skeletons are prerendered and stream data in on the client.
// `?setup=1` (open the setup checklist) is read in the browser.
export default function DashboardPage() {
  return <Dashboard />;
}

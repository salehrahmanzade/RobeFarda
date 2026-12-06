import { requireWebAccount } from "@/app/_lib/account";
import { PlannerWorkspace } from "@/components/features/planner/planner-workspace";
import { formatLocalIsoDate } from "@/shared/date-time";

export default async function PlannerPage() {
  const account = await requireWebAccount();
  return <PlannerWorkspace initialDate={formatLocalIsoDate(new Date(), account.timezone)} timezone={account.timezone} />;
}

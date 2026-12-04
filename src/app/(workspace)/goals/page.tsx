import { GoalsWorkspace } from "@/components/features/goals/goals-workspace";
import { requireWebAccount } from "@/app/_lib/account";

export default async function GoalsPage() {
  await requireWebAccount();
  return <GoalsWorkspace />;
}

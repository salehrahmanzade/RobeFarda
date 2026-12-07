import { GoalsWorkspace } from "@/components/features/goals/goals-workspace";
import { requireWebAccount } from "@/app/_lib/account";
import { uuidSchema } from "@/shared/contracts";

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ goalId?: string }> }) {
  await requireWebAccount();
  const goalId = uuidSchema.safeParse((await searchParams).goalId).data;
  return <GoalsWorkspace key={goalId} initialGoalId={goalId} />;
}

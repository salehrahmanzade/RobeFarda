import { requireWebAccount } from "@/app/_lib/account";
import { KnowledgeWorkspace } from "@/components/features/knowledge/knowledge-workspace";
import { uuidSchema } from "@/shared/contracts";

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ goalId?: string; node?: string }>;
}) {
  const account = await requireWebAccount();
  const params = await searchParams;
  const goalId = uuidSchema.safeParse(params.goalId).data;
  const node = typeof params.node === "string" ? params.node.slice(0, 60) : undefined;
  return (
    <KnowledgeWorkspace
      key={goalId ?? node}
      initialGoal={goalId}
      initialNode={node}
      timeZone={account.timezone}
    />
  );
}

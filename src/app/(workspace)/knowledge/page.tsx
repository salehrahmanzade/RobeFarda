import { requireWebAccount } from "@/app/_lib/account";
import { KnowledgeWorkspace } from "@/components/features/knowledge/knowledge-workspace";
import { uuidSchema } from "@/shared/contracts";

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ goalId?: string }>;
}) {
  await requireWebAccount();
  return (
    <KnowledgeWorkspace
      initialGoal={uuidSchema.safeParse((await searchParams).goalId).data}
    />
  );
}

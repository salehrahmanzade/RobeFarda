import { requireWebAccount } from "@/app/_lib/account";
import { FocusWorkspace } from "@/components/features/focus/focus-workspace";
import { uuidSchema } from "@/shared/contracts";

export default async function FocusPage({ searchParams }: {
  readonly searchParams: Promise<{ activityId?: string }>;
}) {
  const account = await requireWebAccount();
  const { activityId } = await searchParams;
  return <FocusWorkspace timezone={account.timezone} initialActivityId={uuidSchema.safeParse(activityId).data} />;
}

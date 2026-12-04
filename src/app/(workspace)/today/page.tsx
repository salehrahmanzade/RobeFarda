import { TodayWorkspace } from "@/components/features/today/today-workspace";
import { requireWebAccount } from "@/app/_lib/account";

export default async function TodayPage() {
  const account = await requireWebAccount();
  return <TodayWorkspace timezone={account.timezone} />;
}

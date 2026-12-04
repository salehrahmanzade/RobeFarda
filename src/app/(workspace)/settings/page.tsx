import { SettingsWorkspace } from "@/components/features/settings/settings-workspace";
import { requireWebAccount } from "@/app/_lib/account";

export default async function SettingsPage() {
  await requireWebAccount();
  return <SettingsWorkspace />;
}

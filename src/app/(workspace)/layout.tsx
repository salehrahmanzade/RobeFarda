import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { requireWebAccount } from "@/app/_lib/account";

export default async function WorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const account = await requireWebAccount();
  return <WorkspaceShell displayName={account.displayName} timezone={account.timezone} calendarPreference={account.calendarPreference}>{children}</WorkspaceShell>;
}

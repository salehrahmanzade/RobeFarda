import { AccountForm } from "@/components/features/account/account-form";
import { requireWebAccount } from "@/app/_lib/account";

export default async function ProfilePage() {
  return <AccountForm profile={await requireWebAccount()} />;
}

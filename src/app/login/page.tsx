import { redirect } from "next/navigation";
import { AccountForm } from "@/components/features/account/account-form";
import { currentWebAccount } from "../_lib/account";

export default async function LoginPage() {
  if (await currentWebAccount()) redirect("/today");
  return <main className="grid min-h-screen place-items-center p-4"><AccountForm /></main>;
}

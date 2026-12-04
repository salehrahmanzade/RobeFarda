import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { accountForSession } from "@/infrastructure/auth/accounts";
import { SESSION_COOKIE } from "@/infrastructure/auth/session";

export const currentWebAccount = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? accountForSession(token) : null;
});

export async function requireWebAccount() {
  const account = await currentWebAccount();
  if (!account) redirect("/login");
  return account;
}

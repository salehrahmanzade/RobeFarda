import { credentialsSchema } from "@/shared/contracts/accounts";
import { closeDbPool, loadEnvIfPresent } from "../db";
import { DEFAULT_PERSONAL_USER_ID } from "../db/seed";
import { adoptLegacyAccount } from "./accounts";

loadEnvIfPresent();
try {
  const input = credentialsSchema.safeParse({
    email: process.env.LIFEOS_OWNER_EMAIL,
    password: process.env.LIFEOS_OWNER_PASSWORD,
  });
  if (!input.success) throw new Error("Set LIFEOS_OWNER_EMAIL and LIFEOS_OWNER_PASSWORD.");
  if (!(await adoptLegacyAccount(DEFAULT_PERSONAL_USER_ID, input.data.email, input.data.password))) {
    throw new Error("The legacy account is absent or already claimed.");
  }
  console.info("Legacy LifeOS account is ready to sign in.");
} catch (error) {
  console.error(error instanceof Error && !("cause" in error) ? error.message : "Account setup failed.");
  process.exitCode = 1;
} finally {
  await closeDbPool();
}

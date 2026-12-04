import type { AccountProfile } from "../shared/contracts/accounts";
import { credentialsSchema, profileSchema, registrationSchema } from "../shared/contracts/accounts";
import { ConflictError, UnauthorizedError } from "../domain/errors";

export interface AccountStore {
  create(input: { email: string; displayName: string; passwordHash: string }): Promise<AccountSession | undefined>;
  findCredentials(email: string): Promise<{ id: string; passwordHash: string | null } | undefined>;
  createSession(userId: string): Promise<AccountSession>;
  revokeSession(token: string): Promise<void>;
  updateProfile(userId: string, input: ReturnType<typeof profileSchema.parse>): Promise<AccountProfile>;
  limitAttempts(key: string): Promise<void>;
}

export interface AccountSession {
  readonly token: string;
  readonly expiresAt: Date;
}

export interface AccountPasswords {
  hash(password: string): Promise<string>;
  matches(password: string, hash: string | null): Promise<boolean>;
}

export async function registerAccount(store: AccountStore, passwords: AccountPasswords, body: unknown) {
  const input = registrationSchema.parse(body);
  await store.limitAttempts("registration");
  const session = await store.create({
    email: input.email,
    displayName: input.displayName,
    passwordHash: await passwords.hash(input.password),
  });
  if (!session) {
    throw new ConflictError("Account could not be registered");
  }
  return session;
}

export async function loginAccount(store: AccountStore, passwords: AccountPasswords, body: unknown) {
  const input = credentialsSchema.parse(body);
  await store.limitAttempts("login");
  await store.limitAttempts(`login:${input.email}`);
  const account = await store.findCredentials(input.email);
  const matches = await passwords.matches(input.password, account?.passwordHash ?? null);
  if (!account || !matches) {
    throw new UnauthorizedError("Invalid credentials");
  }
  return store.createSession(account.id);
}

export function updateAccountProfile(store: AccountStore, userId: string, body: unknown) {
  return store.updateProfile(userId, profileSchema.parse(body));
}

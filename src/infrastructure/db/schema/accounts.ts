import { index, integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { appUsers } from "./core";

export const accountSessions = pgTable("account_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => appUsers.id, { onDelete: "restrict" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [index("ix_account_sessions_expiry").on(table.expiresAt)]);

export const accountAttempts = pgTable("account_attempts", {
  key: text("key").primaryKey(),
  attempts: integer("attempts").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [index("ix_account_attempts_expiry").on(table.expiresAt)]);

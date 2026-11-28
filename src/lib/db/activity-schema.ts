import { sql } from "drizzle-orm";
import { check, index, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { user } from "@/lib/db/auth-schema";

/**
 * The activity log (owner only, see Admin → Activity). Entries hold ids only, never names, email addresses or IP
 * addresses: names are looked up when shown, so deleting an account leaves no trace of it here (actor_id is cleared).
 * Editing the same patch or synth is collected in one entry (see recordEditActivity): `count` changes between
 * `started_at` and `last_at`, `details` the last state of each changed element.
 */
export const activityLog = pgTable(
  "activity_log",
  {
    id: text("id").primaryKey(),
    category: text("category").$type<"content" | "admin" | "security">().notNull(),
    action: text("action").notNull(),
    actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
    targetType: text("target_type"),
    targetId: text("target_id"),
    startedAt: timestamp("started_at").notNull().defaultNow(),
    lastAt: timestamp("last_at").notNull().defaultNow(),
    count: integer("count").notNull().default(1),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default({}),
  },
  (table) => [
    check("activity_log_category_check", sql`${table.category} in ('content', 'admin', 'security')`),
    index("activity_log_started_idx").on(table.startedAt),
    index("activity_log_actor_idx").on(table.actorId, table.lastAt),
    index("activity_log_open_edit_idx").on(table.actorId, table.action, table.targetId, table.lastAt),
  ],
);

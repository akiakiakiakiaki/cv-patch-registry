import { randomUUID } from "node:crypto";
import { aliasedTable, and, desc, eq, gt, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { ACTIVITY_ACTIONS, type ActivityAction, type ActivityCategory } from "@/lib/activity/activity-actions";
import { mergeChanges, type Changes } from "@/lib/activity/activity-changes";
import type { Database } from "@/lib/db/client";
import { activityLog, patches, synths, user, verification } from "@/lib/db/schema";

/** An editing entry is closed after this long without a change; the next change starts a new one. */
export const EDIT_GAP_MS = 30 * 60 * 1000;
/** And after this long in all, so a whole day of work does not end up in one entry. */
export const EDIT_MAX_SPAN_MS = 2 * 60 * 60 * 1000;
/** And after this many changes. */
export const EDIT_MAX_CHANGES = 500;
/** Elements listed with their last state per entry; further ones are only counted (`_more`), so entries stay small. */
export const DETAIL_KEY_LIMIT = 200;

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long entries are kept: content in detail, then as one summary per account and day; admin and security longer. */
export const RETENTION_DAYS = { contentDetail: 30, contentSummary: 90, admin: 180, security: 180 } as const;
/** Cleaning up runs at most this often, on the next write or view after it is due. */
const MAINTENANCE_INTERVAL_MS = 6 * 60 * 60 * 1000;
const MAINTENANCE_ROW = "activity-log-maintenance";

export type ActivityTarget = { type: "patch" | "synth" | "user"; id: string };

export interface ActivityInput {
  action: ActivityAction;
  /** Who did it; null when unknown (e.g. a failed sign-in with an unknown address). */
  actorId: string | null;
  target?: ActivityTarget;
  /** Ids, counts and states only; never names, email addresses or IP addresses. */
  details?: Changes;
}

function categoryOf(action: ActivityAction): ActivityCategory {
  return ACTIVITY_ACTIONS[action];
}

/** Records one event. Never throws: logging must not stop what it logs. */
export async function recordActivity(db: Database, input: ActivityInput, now = new Date()): Promise<void> {
  try {
    await db.insert(activityLog).values({
      id: randomUUID(),
      category: categoryOf(input.action),
      action: input.action,
      actorId: input.actorId,
      targetType: input.target?.type ?? null,
      targetId: input.target?.id ?? null,
      startedAt: now,
      lastAt: now,
      details: input.details ?? {},
    });
  } catch (error) {
    console.error(`[activity] ${input.action} not recorded`, error);
  }
}

/** Collected changes plus new ones, with at most DETAIL_KEY_LIMIT elements listed; the rest is counted in `_more`. */
export function capChanges(collected: Changes, next: Changes): Changes {
  const merged = mergeChanges(collected, next);
  const keys = Object.keys(merged).filter((key) => key !== "_more");
  if (keys.length <= DETAIL_KEY_LIMIT) return merged;
  const capped: Changes = {};
  let more = Number(collected._more ?? 0);
  for (const key of keys) {
    // Elements already listed keep being updated; new ones beyond the limit are only counted.
    if (key in collected || Object.keys(capped).length < DETAIL_KEY_LIMIT) capped[key] = merged[key]!;
    else more += 1;
  }
  capped._more = more;
  return capped;
}

/**
 * Records editing (or repeated events like failed sign-ins) into one entry per account and target: the open entry is
 * extended while changes keep coming (see EDIT_GAP_MS, EDIT_MAX_SPAN_MS, EDIT_MAX_CHANGES), otherwise a new one is
 * started. `countsAsChange: false` only opens the entry, e.g. when the synth editor is opened. Never throws.
 */
export async function recordEditActivity(
  db: Database,
  input: ActivityInput & { countsAsChange?: boolean },
  now = new Date(),
): Promise<void> {
  const changes = input.details ?? {};
  const increment = input.countsAsChange === false ? 0 : 1;
  try {
    await db.transaction(async (tx) => {
      const [open] = await tx
        .select({ id: activityLog.id, details: activityLog.details })
        .from(activityLog)
        .where(
          and(
            eq(activityLog.action, input.action),
            input.actorId ? eq(activityLog.actorId, input.actorId) : isNull(activityLog.actorId),
            input.target ? eq(activityLog.targetId, input.target.id) : isNull(activityLog.targetId),
            gt(activityLog.lastAt, new Date(now.getTime() - EDIT_GAP_MS)),
            gt(activityLog.startedAt, new Date(now.getTime() - EDIT_MAX_SPAN_MS)),
            lt(activityLog.count, EDIT_MAX_CHANGES),
          ),
        )
        .orderBy(desc(activityLog.lastAt))
        .limit(1)
        .for("update");
      if (open) {
        await tx
          .update(activityLog)
          .set({ details: capChanges(open.details as Changes, changes), count: sql`${activityLog.count} + ${increment}`, lastAt: now })
          .where(eq(activityLog.id, open.id));
        return;
      }
      await tx.insert(activityLog).values({
        id: randomUUID(),
        category: categoryOf(input.action),
        action: input.action,
        actorId: input.actorId,
        targetType: input.target?.type ?? null,
        targetId: input.target?.id ?? null,
        startedAt: now,
        lastAt: now,
        count: increment,
        details: capChanges({}, changes),
      });
    });
  } catch (error) {
    console.error(`[activity] ${input.action} not recorded`, error);
  }
}

/**
 * Keeps the log small: content entries older than RETENTION_DAYS.contentDetail become one summary per account and
 * day (how often each action happened), summaries and admin and security entries go after their time. Runs at most
 * every MAINTENANCE_INTERVAL_MS (the due time lives in the verification table, so it holds across instances).
 */
export async function maintainActivityLog(db: Database, now = new Date()): Promise<void> {
  try {
    const [due] = await db
      .select({ expiresAt: verification.expiresAt })
      .from(verification)
      .where(eq(verification.id, MAINTENANCE_ROW))
      .limit(1);
    if (due && due.expiresAt > now) return;
    const next = new Date(now.getTime() + MAINTENANCE_INTERVAL_MS);
    await db
      .insert(verification)
      .values({ id: MAINTENANCE_ROW, identifier: MAINTENANCE_ROW, value: "", expiresAt: next })
      .onConflictDoUpdate({ target: verification.id, set: { expiresAt: next, updatedAt: now } });

    // Whole days only, so a day is never split over two summaries.
    const detailCutoff = startOfDay(new Date(now.getTime() - RETENTION_DAYS.contentDetail * DAY_MS));
    await db.transaction(async (tx) => {
      const old = and(eq(activityLog.category, "content"), sql`${activityLog.action} <> 'summary.day'`, lt(activityLog.startedAt, detailCutoff));
      await tx.execute(sql`
        insert into ${activityLog} (id, category, action, actor_id, started_at, last_at, count, details)
        select gen_random_uuid()::text, 'content', 'summary.day', actor_id, day, last, total, actions
        from (
          select actor_id, day, max(last) as last, sum(n)::int as total, jsonb_object_agg(action, n) as actions
          from (
            select ${activityLog.actorId} as actor_id, date_trunc('day', ${activityLog.startedAt}) as day, ${activityLog.action} as action,
                   max(${activityLog.lastAt}) as last, sum(${activityLog.count})::int as n
            from ${activityLog} where ${old}
            group by 1, 2, 3
          ) per_action
          group by actor_id, day
        ) per_day`);
      await tx.delete(activityLog).where(old!);
    });
    const before = (days: number) => new Date(now.getTime() - days * DAY_MS);
    await db.delete(activityLog).where(and(eq(activityLog.action, "summary.day"), lt(activityLog.startedAt, before(RETENTION_DAYS.contentSummary))));
    await db.delete(activityLog).where(and(eq(activityLog.category, "admin"), lt(activityLog.lastAt, before(RETENTION_DAYS.admin))));
    await db.delete(activityLog).where(and(eq(activityLog.category, "security"), lt(activityLog.lastAt, before(RETENTION_DAYS.security))));
  } catch (error) {
    console.error("[activity] maintenance failed", error);
  }
}

function startOfDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** An entry as the owner's list shows it: names looked up now, so deleted accounts and items show as such. */
export interface ActivityItem {
  id: string;
  category: ActivityCategory;
  action: ActivityAction;
  actor: { id: string; name: string; image: string | null; deleted: boolean } | null;
  target: { type: string; id: string; name: string | null } | null;
  startedAt: string;
  lastAt: string;
  count: number;
  details: Changes;
}

export const ACTIVITY_PAGE_SIZE = 50;

/**
 * The newest entries first, optionally of one category or account. `before` (with `beforeId`) loads more: entries
 * after the last one shown, in the same order; the id settles entries from the same moment, so none is skipped.
 */
export async function listActivity(
  db: Database,
  filter: { category?: ActivityCategory; actorId?: string; before?: Date; beforeId?: string; limit?: number } = {},
): Promise<ActivityItem[]> {
  const targetUser = aliasedTable(user, "target_user");
  const conditions: SQL[] = [];
  if (filter.category) conditions.push(eq(activityLog.category, filter.category));
  if (filter.actorId) conditions.push(eq(activityLog.actorId, filter.actorId));
  if (filter.before) {
    conditions.push(
      filter.beforeId
        ? or(lt(activityLog.lastAt, filter.before), and(eq(activityLog.lastAt, filter.before), lt(activityLog.id, filter.beforeId)))!
        : lt(activityLog.lastAt, filter.before),
    );
  }
  const rows = await db
    .select({
      entry: activityLog,
      actorName: user.name,
      actorImage: user.image,
      actorDeletedAt: user.deletedAt,
      patchName: patches.name,
      synthName: synths.displayName,
      targetUserName: targetUser.name,
      targetUserDeletedAt: targetUser.deletedAt,
    })
    .from(activityLog)
    .leftJoin(user, eq(user.id, activityLog.actorId))
    .leftJoin(patches, and(eq(activityLog.targetType, "patch"), eq(patches.id, activityLog.targetId)))
    .leftJoin(synths, and(eq(activityLog.targetType, "synth"), eq(synths.id, activityLog.targetId)))
    .leftJoin(targetUser, and(eq(activityLog.targetType, "user"), eq(targetUser.id, activityLog.targetId)))
    .where(conditions.length ? and(...conditions) : undefined)
    // The id settles entries from the same moment, so the order does not change between requests.
    .orderBy(desc(activityLog.lastAt), desc(activityLog.id))
    .limit(filter.limit ?? ACTIVITY_PAGE_SIZE);
  return rows.map(({ entry, ...row }) => ({
    id: entry.id,
    category: entry.category,
    action: entry.action as ActivityAction,
    actor: entry.actorId
      ? { id: entry.actorId, name: row.actorName ?? "", image: row.actorDeletedAt ? null : (row.actorImage ?? null), deleted: row.actorName === null || row.actorDeletedAt !== null }
      : null,
    target:
      entry.targetType && entry.targetId
        ? {
            type: entry.targetType,
            id: entry.targetId,
            name: entry.targetType === "user" ? (row.targetUserDeletedAt ? null : row.targetUserName) : (row.patchName ?? row.synthName ?? null),
          }
        : null,
    startedAt: entry.startedAt.toISOString(),
    lastAt: entry.lastAt.toISOString(),
    count: entry.count,
    details: entry.details as Changes,
  }));
}

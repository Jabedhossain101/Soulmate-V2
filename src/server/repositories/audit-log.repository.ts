import "server-only";
import { count, desc } from "drizzle-orm";
import { getDb } from "@/lib/database/client";
import { buildPaginationMeta } from "@/lib/database/query-utils";
import type { DbExecutor } from "@/lib/database/transactions";
import { redactSensitiveData } from "@/lib/security/logger";
import { parseUuid } from "@/lib/security/validation";
import { auditLogs, type AuditLogRow } from "@/server/db/schema/audit-logs";
import type { UserRole } from "@/types/common";
import type { PaginatedResult } from "@/types/database-contracts";

export interface AppendAuditLogInput {
  actorUserId?: string | null;
  actorRole: UserRole | "system";
  action: string;
  resourceType: string;
  resourceId: string;
  requestId?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export const auditLogRepository = {
  async append(input: AppendAuditLogInput, executor?: DbExecutor): Promise<AuditLogRow> {
    const db = executor ?? getDb();
    const [created] = await db
      .insert(auditLogs)
      .values({
        actorUserId: input.actorUserId ? parseUuid(input.actorUserId, "actorUserId") : null,
        actorRole: input.actorRole,
        action: input.action,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        requestId: input.requestId ?? null,
        before: input.before
          ? (redactSensitiveData(input.before) as Record<string, unknown>)
          : null,
        after: input.after
          ? (redactSensitiveData(input.after) as Record<string, unknown>)
          : null,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      })
      .returning();

    if (!created) {
      throw new Error("Audit log insert returned empty result");
    }
    return created;
  },

  async listRecent(
    page = 1,
    limit = 25,
    executor?: DbExecutor
  ): Promise<PaginatedResult<AuditLogRow>> {
    const db = executor ?? getDb();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const offset = (safePage - 1) * safeLimit;

    const [items, totalRows] = await Promise.all([
      db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(safeLimit)
        .offset(offset),
      db.select({ total: count() }).from(auditLogs),
    ]);

    return {
      items,
      meta: buildPaginationMeta(safePage, safeLimit, totalRows[0]?.total ?? 0),
    };
  },
};

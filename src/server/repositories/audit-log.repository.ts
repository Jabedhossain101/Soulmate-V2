import "server-only";
import { Types } from "mongoose";
import { connectToDatabase } from "@/lib/database/mongoose";
import { buildPaginationMeta } from "@/lib/database/query-utils";
import { redactSensitiveData } from "@/lib/security/logger";
import { parseObjectId } from "@/lib/security/validation";
import { AuditLogModel, type IAuditLog } from "@/server/models/audit-log.model";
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
  async append(input: AppendAuditLogInput): Promise<IAuditLog> {
    await connectToDatabase();
    const [created] = await AuditLogModel.create([
      {
        actorUserId: input.actorUserId
          ? new Types.ObjectId(parseObjectId(input.actorUserId, "actorUserId"))
          : null,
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
      },
    ]);
    if (!created) {
      throw new Error("Audit log creation returned empty result");
    }
    return created.toObject() as IAuditLog;
  },

  async listRecent(page = 1, limit = 25): Promise<PaginatedResult<IAuditLog>> {
    await connectToDatabase();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const skip = (safePage - 1) * safeLimit;

    const [items, total] = await Promise.all([
      AuditLogModel.find({})
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean<IAuditLog[]>(),
      AuditLogModel.countDocuments({}),
    ]);

    return {
      items,
      meta: buildPaginationMeta(safePage, safeLimit, total),
    };
  },
};

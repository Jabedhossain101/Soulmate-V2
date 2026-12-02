import "server-only";
import { Schema, type Types } from "mongoose";
import { USER_ROLES, type UserRole } from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IAuditLog {
  _id: Types.ObjectId;
  actorUserId: Types.ObjectId | null;
  actorRole: UserRole | "system";
  action: string;
  resourceType: string;
  resourceId: string;
  requestId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    actorRole: {
      type: String,
      enum: [...USER_ROLES, "system"],
      required: true,
    },
    action: { type: String, required: true, trim: true, maxlength: 120 },
    resourceType: { type: String, required: true, trim: true, maxlength: 80 },
    resourceId: { type: String, required: true, trim: true, maxlength: 120 },
    requestId: { type: String, trim: true, maxlength: 128, default: null },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
    ipAddress: { type: String, trim: true, maxlength: 64, default: null },
    userAgent: { type: String, trim: true, maxlength: 300, default: null },
  },
  {
    collection: "auditLogs",
    timestamps: { createdAt: true, updatedAt: false },
    autoIndex: false,
    versionKey: false,
  }
);

auditLogSchema.index({ createdAt: -1 }, { name: "idx_audit_recent" });
auditLogSchema.index({ actorUserId: 1, createdAt: -1 }, { name: "idx_audit_actor_recent" });
auditLogSchema.index(
  { resourceType: 1, resourceId: 1, createdAt: -1 },
  { name: "idx_audit_resource_history" }
);

export const AuditLogModel = getOrCreateModel<IAuditLog>("AuditLog", auditLogSchema);

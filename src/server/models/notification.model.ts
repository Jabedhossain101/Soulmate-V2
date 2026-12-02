import "server-only";
import { Schema, type Types } from "mongoose";
import { NOTIFICATION_TYPES, type NotificationType } from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface INotification {
  _id: Types.ObjectId;
  recipientUserId: Types.ObjectId;
  actorUserId: Types.ObjectId | null;
  type: NotificationType;
  title: string;
  body: string;
  resourceType: string | null;
  resourceId: string | null;
  isRead: boolean;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    body: { type: String, required: true, trim: true, maxlength: 500 },
    resourceType: { type: String, trim: true, maxlength: 60, default: null },
    resourceId: { type: String, trim: true, maxlength: 120, default: null },
    isRead: { type: Boolean, required: true, default: false },
    readAt: { type: Date, default: null },
  },
  {
    collection: "notifications",
    timestamps: true,
    autoIndex: false,
    toJSON: {
      transform: (_doc, ret: Record<string, unknown>) => {
        delete ret.__v;
        return ret;
      },
    },
  }
);

notificationSchema.index(
  { recipientUserId: 1, isRead: 1, createdAt: -1 },
  { name: "idx_notification_recipient_unread" }
);

export const NotificationModel = getOrCreateModel<INotification>(
  "Notification",
  notificationSchema
);

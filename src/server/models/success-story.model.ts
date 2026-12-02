import "server-only";
import { Schema, type Types } from "mongoose";
import { STORY_MODERATION_STATUSES, type StoryModerationStatus } from "@/types/common";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface ISuccessStory {
  _id: Types.ObjectId;
  submittedByUserId: Types.ObjectId | null;
  selfBiodataId: string;
  partnerBiodataId: string;
  coupleImageUrl: string;
  review: string;
  marriageDate: Date | null;
  rating: number;
  moderationStatus: StoryModerationStatus;
  isFeatured: boolean;
  reviewedByUserId: Types.ObjectId | null;
  reviewedAt: Date | null;
  legacyMigrated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const successStorySchema = new Schema<ISuccessStory>(
  {
    submittedByUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    selfBiodataId: { type: String, required: true, trim: true, maxlength: 64 },
    partnerBiodataId: { type: String, required: true, trim: true, maxlength: 64 },
    coupleImageUrl: { type: String, required: true, trim: true, maxlength: 500 },
    review: { type: String, required: true, trim: true, maxlength: 3000 },
    marriageDate: { type: Date, default: null },
    rating: { type: Number, required: true, min: 1, max: 5, default: 5 },
    moderationStatus: {
      type: String,
      enum: STORY_MODERATION_STATUSES,
      required: true,
      default: "pending",
    },
    isFeatured: { type: Boolean, required: true, default: false },
    reviewedByUserId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    legacyMigrated: { type: Boolean, required: true, default: false },
  },
  {
    collection: "successStories",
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

successStorySchema.index(
  { moderationStatus: 1, isFeatured: -1, createdAt: -1 },
  { name: "idx_story_public_feed" }
);

export const SuccessStoryModel = getOrCreateModel<ISuccessStory>(
  "SuccessStory",
  successStorySchema
);

import "server-only";
import { Schema, type Types } from "mongoose";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IProfileView {
  _id: Types.ObjectId;
  viewerUserId: Types.ObjectId;
  targetBiodataId: Types.ObjectId;
  targetUserId: Types.ObjectId;
  viewedAt: Date;
}

const profileViewSchema = new Schema<IProfileView>(
  {
    viewerUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetBiodataId: { type: Schema.Types.ObjectId, ref: "Biodata", required: true },
    targetUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    viewedAt: { type: Date, required: true, default: () => new Date() },
  },
  {
    collection: "profileViews",
    autoIndex: false,
    versionKey: false,
  }
);

profileViewSchema.index(
  { targetBiodataId: 1, viewedAt: -1 },
  { name: "idx_profile_views_target_recent" }
);
profileViewSchema.index(
  { viewerUserId: 1, targetBiodataId: 1, viewedAt: -1 },
  { name: "idx_profile_views_dedup" }
);

export const ProfileViewModel = getOrCreateModel<IProfileView>(
  "ProfileView",
  profileViewSchema
);

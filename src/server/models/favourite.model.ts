import "server-only";
import { Schema, type Types } from "mongoose";
import { getOrCreateModel } from "@/server/models/model-registry";

export interface IFavourite {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  targetBiodataId: Types.ObjectId;
  targetUserId: Types.ObjectId;
  legacyMigrated: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const favouriteSchema = new Schema<IFavourite>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    targetBiodataId: { type: Schema.Types.ObjectId, ref: "Biodata", required: true },
    targetUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    legacyMigrated: { type: Boolean, required: true, default: false },
  },
  {
    collection: "favourites",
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

favouriteSchema.pre("validate", async function () {
  if (this.userId && this.targetUserId && this.userId.equals(this.targetUserId)) {
    throw new Error("Users cannot add their own biodata to favourites.");
  }
});

favouriteSchema.index(
  { userId: 1, targetBiodataId: 1 },
  { unique: true, name: "uniq_favourite_user_biodata" }
);
favouriteSchema.index({ userId: 1, createdAt: -1 }, { name: "idx_favourite_user_recent" });

export const FavouriteModel = getOrCreateModel<IFavourite>("Favourite", favouriteSchema);

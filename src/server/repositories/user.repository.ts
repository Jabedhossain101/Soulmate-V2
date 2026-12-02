import "server-only";
import type { ClientSession } from "mongoose";
import { connectToDatabase, mapDatabaseError } from "@/lib/database/mongoose";
import { parseObjectId } from "@/lib/security/validation";
import { UserModel, type IUser } from "@/server/models/user.model";
import type { CreateUserRecordInput, UpdateUserProfileInput } from "@/schemas/user.schema";

export const userRepository = {
  async findById(userId: string): Promise<IUser | null> {
    await connectToDatabase();
    const validId = parseObjectId(userId, "userId");
    return UserModel.findOne({ _id: validId, deletedAt: null }).lean<IUser>();
  },

  async findByEmail(email: string): Promise<IUser | null> {
    await connectToDatabase();
    return UserModel.findOne({
      email: email.trim().toLowerCase(),
      deletedAt: null,
    }).lean<IUser>();
  },

  async findByFirebaseUid(firebaseUid: string): Promise<IUser | null> {
    await connectToDatabase();
    return UserModel.findOne({
      firebaseUid: firebaseUid.trim(),
      deletedAt: null,
    }).lean<IUser>();
  },

  async createUser(input: CreateUserRecordInput, session?: ClientSession): Promise<IUser> {
    await connectToDatabase();
    try {
      const [created] = await UserModel.create(
        [
          {
            firebaseUid: input.firebaseUid,
            email: input.email.trim().toLowerCase(),
            displayName: input.displayName.trim(),
            photoUrl: input.photoUrl ?? null,
            emailVerified: input.emailVerified,
            role: "user",
            accountStatus: "active",
            membershipTier: "free",
          },
        ],
        session ? { session } : undefined
      );
      if (!created) {
        throw new Error("User creation returned empty result");
      }
      return created.toObject() as IUser;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async updateOwnProfile(
    userId: string,
    input: UpdateUserProfileInput
  ): Promise<IUser | null> {
    await connectToDatabase();
    const validId = parseObjectId(userId, "userId");
    const updateSet: Partial<Pick<IUser, "displayName" | "photoUrl">> = {};

    if (input.displayName !== undefined) {
      updateSet.displayName = input.displayName.trim();
    }
    if (input.photoUrl !== undefined) {
      updateSet.photoUrl = input.photoUrl;
    }

    return UserModel.findOneAndUpdate(
      { _id: validId, deletedAt: null, accountStatus: "active" },
      { $set: updateSet },
      { returnDocument: "after", runValidators: true }
    ).lean<IUser>();
  },
};

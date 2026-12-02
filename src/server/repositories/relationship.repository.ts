import "server-only";
import { Types, type ClientSession } from "mongoose";
import { connectToDatabase, mapDatabaseError } from "@/lib/database/mongoose";
import { buildCanonicalPairKey } from "@/lib/database/query-utils";
import { NotFoundError } from "@/lib/security/errors";
import { parseObjectId } from "@/lib/security/validation";
import { BlockModel, type IBlock } from "@/server/models/block.model";
import { ContactRequestModel, type IContactRequest } from "@/server/models/contact-request.model";
import { FavouriteModel, type IFavourite } from "@/server/models/favourite.model";
import { InterestModel, type IInterest } from "@/server/models/interest.model";
import { MatchModel, type IMatch } from "@/server/models/match.model";
import {
  assertContactRequestTransition,
  assertInterestTransition,
} from "@/server/services/relationship-transitions";
import type { ContactRequestStatus, InterestStatus } from "@/types/common";

export const relationshipRepository = {
  async addFavourite(params: {
    userId: string;
    targetBiodataId: string;
    targetUserId: string;
  }): Promise<IFavourite> {
    await connectToDatabase();
    const userObjId = new Types.ObjectId(parseObjectId(params.userId, "userId"));
    const biodataObjId = new Types.ObjectId(
      parseObjectId(params.targetBiodataId, "targetBiodataId")
    );
    const targetUserObjId = new Types.ObjectId(parseObjectId(params.targetUserId, "targetUserId"));

    try {
      const [created] = await FavouriteModel.create([
        {
          userId: userObjId,
          targetBiodataId: biodataObjId,
          targetUserId: targetUserObjId,
        },
      ]);
      if (!created) {
        throw new Error("Favourite creation returned empty result");
      }
      return created.toObject() as IFavourite;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async removeFavourite(userId: string, favouriteId: string): Promise<boolean> {
    await connectToDatabase();
    const validUserId = parseObjectId(userId, "userId");
    const validFavId = parseObjectId(favouriteId, "favouriteId");
    const deleted = await FavouriteModel.findOneAndDelete({
      _id: validFavId,
      userId: validUserId,
    }).lean();
    return Boolean(deleted);
  },

  async createInterest(params: {
    senderUserId: string;
    receiverUserId: string;
    senderBiodataId: string;
    receiverBiodataId: string;
    message?: string;
  }): Promise<IInterest> {
    await connectToDatabase();
    try {
      const [created] = await InterestModel.create([
        {
          senderUserId: new Types.ObjectId(parseObjectId(params.senderUserId, "senderUserId")),
          receiverUserId: new Types.ObjectId(
            parseObjectId(params.receiverUserId, "receiverUserId")
          ),
          senderBiodataId: new Types.ObjectId(
            parseObjectId(params.senderBiodataId, "senderBiodataId")
          ),
          receiverBiodataId: new Types.ObjectId(
            parseObjectId(params.receiverBiodataId, "receiverBiodataId")
          ),
          message: params.message ?? null,
          status: "pending",
        },
      ]);
      if (!created) {
        throw new Error("Interest creation returned empty result");
      }
      return created.toObject() as IInterest;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async transitionInterestStatus(params: {
    interestId: string;
    nextStatus: Exclude<InterestStatus, "pending">;
    session?: ClientSession;
  }): Promise<IInterest> {
    await connectToDatabase();
    const validId = parseObjectId(params.interestId, "interestId");
    const existing = await InterestModel.findById(validId, null, {
      session: params.session,
    });
    if (!existing) {
      throw new NotFoundError("Interest request not found");
    }

    assertInterestTransition(existing.status, params.nextStatus);
    existing.status = params.nextStatus;
    existing.respondedAt = new Date();
    await existing.save({ session: params.session });
    return existing.toObject() as IInterest;
  },

  async createOrGetMutualMatch(params: {
    userAId: string;
    userBId: string;
    interestId: string;
    session?: ClientSession;
  }): Promise<IMatch> {
    await connectToDatabase();
    const pairKey = buildCanonicalPairKey(params.userAId, params.userBId);
    const [sortedA, sortedB] = pairKey.split(":");

    const updated = await MatchModel.findOneAndUpdate(
      { pairKey },
      {
        $setOnInsert: {
          pairKey,
          userIds: [new Types.ObjectId(sortedA), new Types.ObjectId(sortedB)],
          interestId: new Types.ObjectId(parseObjectId(params.interestId, "interestId")),
          status: "active",
          matchedAt: new Date(),
        },
      },
      {
        upsert: true,
        returnDocument: "after",
        setDefaultsOnInsert: true,
        ...(params.session ? { session: params.session } : {}),
      }
    ).lean<IMatch>();

    if (!updated) {
      throw new Error("Match upsert returned empty result");
    }
    return updated;
  },

  async blockUser(blockerUserId: string, blockedUserId: string, reason?: string): Promise<IBlock> {
    await connectToDatabase();
    try {
      const [created] = await BlockModel.create([
        {
          blockerUserId: new Types.ObjectId(parseObjectId(blockerUserId, "blockerUserId")),
          blockedUserId: new Types.ObjectId(parseObjectId(blockedUserId, "blockedUserId")),
          reason: reason ?? null,
        },
      ]);
      if (!created) {
        throw new Error("Block creation returned empty result");
      }
      return created.toObject() as IBlock;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async isBlockedBetween(userAId: string, userBId: string): Promise<boolean> {
    await connectToDatabase();
    const a = parseObjectId(userAId, "userAId");
    const b = parseObjectId(userBId, "userBId");
    const existing = await BlockModel.exists({
      $or: [
        { blockerUserId: a, blockedUserId: b },
        { blockerUserId: b, blockedUserId: a },
      ],
    });
    return Boolean(existing);
  },

  async listBlockedPeerIds(userId: string): Promise<string[]> {
    await connectToDatabase();
    const validId = parseObjectId(userId, "userId");
    const docs = await BlockModel.find({
      $or: [{ blockerUserId: validId }, { blockedUserId: validId }],
    }).lean<IBlock[]>();

    const peerIds = new Set<string>();
    for (const doc of docs) {
      const blocker = doc.blockerUserId.toString();
      const blocked = doc.blockedUserId.toString();
      peerIds.add(blocker === validId ? blocked : blocker);
    }
    return Array.from(peerIds);
  },

  async transitionContactRequestStatus(params: {
    requestId: string;
    nextStatus: Exclude<ContactRequestStatus, "pending">;
    reviewerUserId?: string;
    reviewNote?: string;
  }): Promise<IContactRequest> {
    await connectToDatabase();
    const validId = parseObjectId(params.requestId, "requestId");
    const existing = await ContactRequestModel.findById(validId);
    if (!existing) {
      throw new NotFoundError("Contact request not found");
    }

    assertContactRequestTransition(existing.status, params.nextStatus);
    existing.status = params.nextStatus;
    existing.reviewedAt = new Date();
    if (params.reviewerUserId) {
      existing.reviewedByUserId = new Types.ObjectId(
        parseObjectId(params.reviewerUserId, "reviewerUserId")
      );
    }
    if (params.reviewNote !== undefined) {
      existing.reviewNote = params.reviewNote;
    }

    await existing.save();
    return existing.toObject() as IContactRequest;
  },
};

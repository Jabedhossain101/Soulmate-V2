import "server-only";
import { Types, type ClientSession } from "mongoose";
import { connectToDatabase, mapDatabaseError } from "@/lib/database/mongoose";
import {
  assertNoMongoOperators,
  buildPaginationMeta,
  escapeRegex,
  parseSortSpec,
} from "@/lib/database/query-utils";
import { parseObjectId } from "@/lib/security/validation";
import { BiodataModel, type IBiodata } from "@/server/models/biodata.model";
import { getNextSequence } from "@/server/services/counter.service";
import {
  calculateAgeFromDob,
  type BiodataDirectoryQuery,
  type CreateBiodataInput,
  type UpdateBiodataInput,
} from "@/schemas/biodata.schema";
import type { PaginatedResult } from "@/types/database-contracts";

const PUBLIC_SORT_FIELDS = ["createdAt", "age", "viewsCount"] as const;

export const PUBLIC_BIODATA_EXCLUSION = "-privateContact -internalModerationNote -__v";

export interface DirectoryFilterOptions {
  excludedUserIds?: string[];
}

export const biodataRepository = {
  async findPublicDirectory(
    query: BiodataDirectoryQuery,
    options: DirectoryFilterOptions = {}
  ): Promise<PaginatedResult<IBiodata>> {
    await connectToDatabase();
    assertNoMongoOperators(query, "biodataQuery");

    const filter: Record<string, unknown> = {
      publicationStatus: "published",
      deletedAt: null,
      age: { $gte: 18 },
    };

    if (query.biodataType) {
      filter.biodataType = query.biodataType;
    }

    if (query.minAge !== undefined || query.maxAge !== undefined) {
      const ageFilter: Record<string, number> = {
        $gte: Math.max(18, query.minAge ?? 18),
      };
      if (query.maxAge !== undefined) {
        ageFilter.$lte = Math.min(100, query.maxAge);
      }
      filter.age = ageFilter;
    }

    if (query.division) {
      filter.permanentDivision = query.division;
    }

    if (query.maritalStatus) {
      filter.maritalStatus = query.maritalStatus;
    }

    if (query.sect) {
      filter.sect = new RegExp(`^${escapeRegex(query.sect)}$`, "i");
    }

    if (query.search) {
      const safePattern = new RegExp(escapeRegex(query.search), "i");
      filter.$or = [{ fullName: safePattern }, { occupation: safePattern }];
    }

    if (options.excludedUserIds && options.excludedUserIds.length > 0) {
      const validExcluded = options.excludedUserIds.map(
        (id) => new Types.ObjectId(parseObjectId(id, "excludedUserId"))
      );
      filter.userId = { $nin: validExcluded };
    }

    const skip = (query.page - 1) * query.limit;
    const sort = parseSortSpec(
      query.sortBy,
      PUBLIC_SORT_FIELDS,
      "createdAt",
      query.sortOrder
    );

    const [items, total] = await Promise.all([
      BiodataModel.find(filter)
        .select(PUBLIC_BIODATA_EXCLUSION)
        .sort(sort)
        .skip(skip)
        .limit(query.limit)
        .lean<IBiodata[]>(),
      BiodataModel.countDocuments(filter),
    ]);

    return {
      items,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  },

  async findByIdPublic(biodataObjectId: string): Promise<IBiodata | null> {
    await connectToDatabase();
    const validId = parseObjectId(biodataObjectId, "biodataId");
    return BiodataModel.findOne({ _id: validId, deletedAt: null })
      .select(PUBLIC_BIODATA_EXCLUSION)
      .lean<IBiodata>();
  },

  async findByIdWithPrivateContact(biodataObjectId: string): Promise<IBiodata | null> {
    await connectToDatabase();
    const validId = parseObjectId(biodataObjectId, "biodataId");
    return BiodataModel.findOne({ _id: validId, deletedAt: null })
      .select(
        "+privateContact +privateContact.contactEmail +privateContact.mobileNumber +privateContact.residentialAddress +privateContact.guardianContact"
      )
      .lean<IBiodata>();
  },

  async findByUserId(userId: string): Promise<IBiodata | null> {
    await connectToDatabase();
    const validUserId = parseObjectId(userId, "userId");
    return BiodataModel.findOne({ userId: validUserId, deletedAt: null })
      .select(
        "+privateContact +privateContact.contactEmail +privateContact.mobileNumber +privateContact.residentialAddress +privateContact.guardianContact"
      )
      .lean<IBiodata>();
  },

  async createBiodata(
    userId: string,
    input: CreateBiodataInput,
    session?: ClientSession
  ): Promise<IBiodata> {
    await connectToDatabase();
    assertNoMongoOperators(input, "createBiodata");
    const validUserId = parseObjectId(userId, "userId");

    try {
      const nextBiodataId = await getNextSequence("biodataId", session);
      const age = calculateAgeFromDob(input.dob);

      const [created] = await BiodataModel.create(
        [
          {
            ...input,
            biodataId: nextBiodataId,
            userId: new Types.ObjectId(validUserId),
            age,
            isPremium: false,
            verificationStatus: "unverified",
            viewsCount: 0,
            completionScore: 80,
          },
        ],
        session ? { session } : undefined
      );

      if (!created) {
        throw new Error("Biodata creation returned empty result");
      }
      return created.toObject() as IBiodata;
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },

  async updateOwnBiodata(userId: string, input: UpdateBiodataInput): Promise<IBiodata | null> {
    await connectToDatabase();
    assertNoMongoOperators(input, "updateBiodata");
    const validUserId = parseObjectId(userId, "userId");

    const updatePayload: Record<string, unknown> = { ...input };
    if (input.dob) {
      updatePayload.age = calculateAgeFromDob(input.dob);
    }

    try {
      return await BiodataModel.findOneAndUpdate(
        { userId: validUserId, deletedAt: null },
        { $set: updatePayload },
        {
          returnDocument: "after",
          runValidators: true,
        }
      )
        .select(PUBLIC_BIODATA_EXCLUSION)
        .lean<IBiodata>();
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },
};

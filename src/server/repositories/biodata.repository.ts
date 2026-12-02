import "server-only";
import { and, asc, count, desc, eq, gte, ilike, isNull, lte, notInArray, or } from "drizzle-orm";
import { getDb, type AppDatabase } from "@/lib/database/client";
import { mapDatabaseError } from "@/lib/database/errors";
import {
  assertSafeFilterInput,
  buildPaginationMeta,
  escapeLikePattern,
} from "@/lib/database/query-utils";
import { withTransaction, type DbExecutor } from "@/lib/database/transactions";
import { parseUuid } from "@/lib/security/validation";
import {
  biodataPrivateContacts,
  biodatas,
  type BiodataPrivateContactRow,
  type BiodataRow,
} from "@/server/db/schema/biodatas";
import {
  calculateAgeFromDob,
  type BiodataDirectoryQuery,
  type CreateBiodataInput,
  type UpdateBiodataInput,
} from "@/schemas/biodata.schema";
import type { PaginatedResult } from "@/types/database-contracts";

export interface DirectoryFilterOptions {
  excludedUserIds?: string[];
  executor?: DbExecutor;
}

export interface BiodataWithPrivateContact {
  biodata: BiodataRow;
  privateContact: BiodataPrivateContactRow | null;
}

export const biodataRepository = {
  async findPublicDirectory(
    query: BiodataDirectoryQuery,
    options: DirectoryFilterOptions = {}
  ): Promise<PaginatedResult<BiodataRow>> {
    const db = options.executor ?? getDb();
    assertSafeFilterInput(query, "biodataQuery");

    const conditions = [
      eq(biodatas.publicationStatus, "published"),
      isNull(biodatas.deletedAt),
      gte(biodatas.age, Math.max(18, query.minAge ?? 18)),
    ];

    if (query.maxAge !== undefined) {
      conditions.push(lte(biodatas.age, Math.min(100, query.maxAge)));
    }
    if (query.biodataType) {
      conditions.push(eq(biodatas.biodataType, query.biodataType));
    }
    if (query.division) {
      conditions.push(eq(biodatas.permanentDivision, query.division));
    }
    if (query.maritalStatus) {
      conditions.push(eq(biodatas.maritalStatus, query.maritalStatus));
    }
    if (query.sect) {
      conditions.push(ilike(biodatas.sect, escapeLikePattern(query.sect)));
    }
    if (query.search) {
      const pattern = `%${escapeLikePattern(query.search)}%`;
      const searchCond = or(
        ilike(biodatas.fullName, pattern),
        ilike(biodatas.occupation, pattern)
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }
    if (options.excludedUserIds && options.excludedUserIds.length > 0) {
      const validIds = options.excludedUserIds.map((id) => parseUuid(id, "excludedUserId"));
      conditions.push(notInArray(biodatas.userId, validIds));
    }

    const whereClause = and(...conditions);
    const offset = (query.page - 1) * query.limit;

    const dirFn = query.sortOrder === "asc" ? asc : desc;
    const primarySort =
      query.sortBy === "age"
        ? dirFn(biodatas.age)
        : query.sortBy === "viewsCount"
          ? dirFn(biodatas.viewsCount)
          : dirFn(biodatas.createdAt);

    // Explicitly queries ONLY `biodatas` table — `biodata_private_contacts` is never joined here.
    const [items, totalRows] = await Promise.all([
      db
        .select()
        .from(biodatas)
        .where(whereClause)
        .orderBy(primarySort, dirFn(biodatas.id))
        .limit(query.limit)
        .offset(offset),
      db.select({ total: count() }).from(biodatas).where(whereClause),
    ]);

    const total = totalRows[0]?.total ?? 0;

    return {
      items,
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  },

  async findByIdPublic(biodataId: string, executor?: DbExecutor): Promise<BiodataRow | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(biodataId, "biodataId");
    const [row] = await db
      .select()
      .from(biodatas)
      .where(and(eq(biodatas.id, validId), isNull(biodatas.deletedAt)))
      .limit(1);
    return row ?? null;
  },

  async findByIdWithPrivateContact(
    biodataId: string,
    executor?: DbExecutor
  ): Promise<BiodataWithPrivateContact | null> {
    const db = executor ?? getDb();
    const validId = parseUuid(biodataId, "biodataId");
    const [joined] = await db
      .select({
        biodata: biodatas,
        privateContact: biodataPrivateContacts,
      })
      .from(biodatas)
      .leftJoin(biodataPrivateContacts, eq(biodatas.id, biodataPrivateContacts.biodataId))
      .where(and(eq(biodatas.id, validId), isNull(biodatas.deletedAt)))
      .limit(1);

    if (!joined) return null;
    return {
      biodata: joined.biodata,
      privateContact: joined.privateContact,
    };
  },

  async findByUserId(
    userId: string,
    executor?: DbExecutor
  ): Promise<BiodataWithPrivateContact | null> {
    const db = executor ?? getDb();
    const validUserId = parseUuid(userId, "userId");
    const [joined] = await db
      .select({
        biodata: biodatas,
        privateContact: biodataPrivateContacts,
      })
      .from(biodatas)
      .leftJoin(biodataPrivateContacts, eq(biodatas.id, biodataPrivateContacts.biodataId))
      .where(and(eq(biodatas.userId, validUserId), isNull(biodatas.deletedAt)))
      .limit(1);

    if (!joined) return null;
    return {
      biodata: joined.biodata,
      privateContact: joined.privateContact,
    };
  },

  async createBiodata(
    userId: string,
    input: CreateBiodataInput,
    dbOverride?: AppDatabase
  ): Promise<BiodataWithPrivateContact> {
    assertSafeFilterInput(input, "createBiodata");
    const validUserId = parseUuid(userId, "userId");
    const age = calculateAgeFromDob(input.dob);

    return withTransaction(
      async (tx) => {
        const [createdBiodata] = await tx
          .insert(biodatas)
          .values({
            userId: validUserId,
            biodataType: input.biodataType,
            fullName: input.fullName,
            dob: input.dob,
            age,
            heightCm: input.heightCm ?? null,
            heightDisplay: input.heightDisplay ?? null,
            weightKg: input.weightKg ?? null,
            weightDisplay: input.weightDisplay ?? null,
            maritalStatus: input.maritalStatus,
            religion: input.religion ?? null,
            sect: input.sect ?? null,
            practiceLevel: input.practiceLevel ?? null,
            educationLevel: input.educationLevel,
            occupation: input.occupation,
            incomeRange: input.incomeRange ?? null,
            fathersName: input.fathersName,
            mothersName: input.mothersName,
            familyType: input.familyType ?? null,
            familyValues: input.familyValues ?? null,
            permanentDivision: input.permanentDivision,
            presentDivision: input.presentDivision,
            complexion: input.complexion ?? null,
            diet: input.diet ?? null,
            aboutMe: input.aboutMe ?? null,
            profileImageUrl: input.profileImageUrl ?? null,
            galleryImageUrls: input.galleryImageUrls ?? [],
            expectedPartnerAgeMin: input.expectedPartnerAgeMin,
            expectedPartnerAgeMax: input.expectedPartnerAgeMax,
            expectedPartnerHeight: input.expectedPartnerHeight ?? null,
            expectedPartnerWeight: input.expectedPartnerWeight ?? null,
            privacySetting: input.privacySetting,
            publicationStatus: input.publicationStatus,
            verificationStatus: "unverified",
            isPremium: false,
            completionScore: 80,
            viewsCount: 0,
          })
          .returning();

        if (!createdBiodata) {
          throw new Error("Biodata insert returned empty result");
        }

        const [createdContact] = await tx
          .insert(biodataPrivateContacts)
          .values({
            biodataId: createdBiodata.id,
            contactEmail: input.privateContact.contactEmail,
            mobileNumber: input.privateContact.mobileNumber,
            residentialAddress: input.privateContact.residentialAddress ?? null,
            guardianContact: input.privateContact.guardianContact ?? null,
          })
          .returning();

        return {
          biodata: createdBiodata,
          privateContact: createdContact ?? null,
        };
      },
      { db: dbOverride }
    );
  },

  async updateOwnBiodata(
    userId: string,
    input: UpdateBiodataInput,
    dbOverride?: AppDatabase
  ): Promise<BiodataRow | null> {
    assertSafeFilterInput(input, "updateBiodata");
    const validUserId = parseUuid(userId, "userId");

    try {
      return await withTransaction(
        async (tx) => {
          const { privateContact, ...publicFields } = input;
          const updateSet: Record<string, unknown> = {
            ...publicFields,
            updatedAt: new Date(),
          };
          if (input.dob) {
            updateSet.age = calculateAgeFromDob(input.dob);
          }

          const [updated] = await tx
            .update(biodatas)
            .set(updateSet)
            .where(and(eq(biodatas.userId, validUserId), isNull(biodatas.deletedAt)))
            .returning();

          if (!updated) return null;

          if (privateContact) {
            await tx
              .update(biodataPrivateContacts)
              .set({
                contactEmail: privateContact.contactEmail,
                mobileNumber: privateContact.mobileNumber,
                residentialAddress: privateContact.residentialAddress ?? null,
                guardianContact: privateContact.guardianContact ?? null,
                updatedAt: new Date(),
              })
              .where(eq(biodataPrivateContacts.biodataId, updated.id));
          }

          return updated;
        },
        { db: dbOverride }
      );
    } catch (error: unknown) {
      mapDatabaseError(error);
    }
  },
};

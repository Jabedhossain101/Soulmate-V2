# Soulmate 2.0 — Database Schema Reference

All implemented models reside in `src/server/models/` with `import "server-only"`, `autoIndex: false`, and strict TypeScript interfaces.

---

## 1. Identity & Profile Models (Implemented)

### `users` (`UserModel` — `src/server/models/user.model.ts`)
- `_id`: `ObjectId`
- `firebaseUid`: `String` (optional, trimmed; partial unique index when string)
- `email`: `String` (required, unique, lowercase, trimmed, max 254)
- `displayName`: `String` (required, trimmed, max 100)
- `photoUrl`: `String | null`
- `role`: `"user" | "moderator" | "admin"` (default `"user"`)
- `accountStatus`: `"active" | "suspended" | "banned"` (default `"active"`)
- `emailVerified`: `Boolean` (default `false`)
- `verificationStatus`: `"unverified" | "pending" | "verified" | "rejected"` (default `"unverified"`)
- `membershipTier`: `"free" | "premium" | "gold"` (default `"free"`)
- `membershipExpiresAt`: `Date | null`
- `lastSeenAt`, `deletedAt`: `Date | null`
- `legacyMigrated`: `Boolean` (default `false`)
- `createdAt`, `updatedAt`: `Date`

### `biodatas` (`BiodataModel` — `src/server/models/biodata.model.ts`)
- `_id`: `ObjectId`
- `biodataId`: `Number` (required, unique, >= 1, allocated via `CounterModel`)
- `userId`: `ObjectId` ref `User` (required, unique)
- `biodataType`: `"male" | "female"` (required)
- `fullName`: `String` (required, max 120)
- `dob`: `Date` (required; validated age 18–100 in `pre("validate")`)
- `age`: `Number` (required, 18–100, derived from `dob`)
- `heightCm`, `heightDisplay`, `weightKg`, `weightDisplay`
- `maritalStatus`: `"single" | "divorced" | "widowed" | null`
- `religion`, `sect`, `practiceLevel`, `educationLevel`, `occupation`, `incomeRange`
- `fathersName`, `mothersName`, `familyType`, `familyValues`
- `permanentDivision`, `presentDivision`: `Division` enum (required)
- `complexion`, `diet`, `aboutMe`, `profileImageUrl`, `galleryImageUrls`
- `expectedPartnerAgeMin`, `expectedPartnerAgeMax` (min 18, max 100), `expectedPartnerHeight`, `expectedPartnerWeight`
- `privacySetting`: `"public" | "accepted_only" | "blurred"` (default `"public"`)
- `publicationStatus`: `"draft" | "published" | "hidden" | "rejected"` (default `"published"`)
- `verificationStatus`: `VerificationStatus` (default `"unverified"`)
- `isPremium`: `Boolean` (default `false`), `completionScore`: `Number` (0–100), `viewsCount`: `Number` (>= 0)
- `deletedAt`: `Date | null`
- `privateContact`: `{ contactEmail, mobileNumber, residentialAddress, guardianContact }` (**all `select: false`** + stripped in `toJSON`)
- `internalModerationNote`: `String | null` (**`select: false`** + stripped in `toJSON`)
- `legacyMigrated`: `Boolean`

### `partnerPreferences` (`PartnerPreferenceModel` — `src/server/models/partner-preference.model.ts`)
- `userId` (unique ref `User`), `preferredBiodataType`, `ageMin` (>= 18), `ageMax` (>= `ageMin`), `preferredDivisions`, `preferredMaritalStatuses`, `preferredReligions`, `preferredSects`, `preferredPracticeLevels`, `preferredFamilyValues`, `minHeightCm`, `maxHeightCm`, `preferredEducationLevels`, `preferredOccupations`.

### `counters` (`CounterModel` — `src/server/models/counter.model.ts`)
- `_id`: `String` (e.g. `"biodataId"`), `seq`: `Number` (>= 0).

---

## 2. Matchmaking & Relationship Models (Implemented)

- **`favourites` (`FavouriteModel`):** `userId`, `targetBiodataId`, `targetUserId`, `legacyMigrated`. Rejects self-reference; unique `(userId, targetBiodataId)`.
- **`interests` (`InterestModel`):** `senderUserId`, `receiverUserId`, `senderBiodataId`, `receiverBiodataId`, `message`, `status` (`pending | accepted | declined | cancelled`), `respondedAt`. Rejects self-interest; partial unique pending pair.
- **`matches` (`MatchModel`):** `pairKey` (canonical sorted `idA:idB`, unique), `userIds` (2 distinct ObjectIds), `interestId`, `status` (`active | unmatched`), `matchedAt`, `unmatchedAt`, `unmatchedByUserId`.
- **`contactRequests` (`ContactRequestModel`):** `requesterUserId`, `targetBiodataId`, `targetUserId`, `paymentId`, `amountMinor` (integer minor units), `currency` (ISO 4217), `status` (`pending | approved | rejected | cancelled`), `reviewedByUserId`, `reviewedAt`, `reviewNote`, `legacyMigrated`, `legacyRequesterEmail`. Rejects self-request.
- **`blocks` (`BlockModel`):** `blockerUserId`, `blockedUserId`, `reason`. Rejects self-block; unique `(blockerUserId, blockedUserId)`.
- **`profileViews` (`ProfileViewModel`):** `viewerUserId`, `targetBiodataId`, `targetUserId`, `viewedAt`.

---

## 3. Communication Models (Implemented)

- **`conversations` (`ConversationModel`):** `pairKey` (unique), `participants` (2 distinct ObjectIds), `matchId`, `type` (`"direct"`), `status` (`active | archived | blocked`), `lastMessageId`, `lastMessagePreview`, `lastMessageSenderId`, `lastActivityAt`.
- **`messages` (`MessageModel`):** `conversationId`, `senderUserId`, `content`, `messageType` (`text | system`), `idempotencyKey` (partial unique per conversation), `deliveredAt`, `readAt`, `deletedForUserIds`. Supports cursor pagination via `_id`.
- **`notifications` (`NotificationModel`):** `recipientUserId`, `actorUserId`, `type`, `title`, `body`, `resourceType`, `resourceId`, `isRead`, `readAt`.

---

## 4. Payments, Stories & Governance Models (Implemented)

- **`payments` (`PaymentModel`):** `userId`, `purpose` (`contact_request | membership`), `planCode`, `targetBiodataId`, `provider` (`stripe | legacy`), `providerPaymentIntentId`, `providerCheckoutSessionId`, `providerEventId`, `amountMinor` (integer >= 0), `currency` (3-letter uppercase), `status` (`pending | succeeded | failed | refunded | cancelled`), `refundedAmountMinor`, `refundedAt`, `cancelledAt`, `legacyPaymentMethodId`. Never stores card numbers or CVV.
- **`premiumRequests` (`PremiumRequestModel`):** `userId`, `biodataId`, `requestedTier` (`premium | gold`), `paymentId`, `status` (`pending | approved | rejected`), `reviewedByUserId`, `reviewedAt`, `reviewNote`, `legacyMigrated`, `legacyApplicantEmail`.
- **`successStories` (`SuccessStoryModel`):** `submittedByUserId`, `selfBiodataId`, `partnerBiodataId`, `coupleImageUrl`, `review`, `marriageDate`, `rating` (1–5), `moderationStatus` (`pending | approved | rejected`), `isFeatured`, `reviewedByUserId`, `reviewedAt`, `legacyMigrated`.
- **`auditLogs` (`AuditLogModel`):** `actorUserId`, `actorRole`, `action`, `resourceType`, `resourceId`, `requestId`, `before`, `after`, `ipAddress`, `userAgent`, `createdAt` (no `updatedAt`).

---

## 5. Planned Future Schemas (Contracts Only — Phases 7–10)

Defined in `src/types/database-contracts.ts`: `ProfileVerificationContract`, `ReportContract`, `MembershipPlanContract`, `SubscriptionContract`, `PlatformSettingsContract`, `OutboxEventContract`.

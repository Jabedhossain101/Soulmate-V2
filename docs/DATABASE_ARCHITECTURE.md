# Soulmate 2.0 — Database Architecture

---

## 1. Overview & Consolidation Strategy

Soulmate 2.0 transitions from the legacy 6-collection unindexed MongoDB database (`metrimonyDB`) to a strictly isolated, indexed, privacy-segregated MongoDB Atlas architecture (`soulmate_v2_dev` for development/staging, `soulmate_v2_prod` for future production).

We evaluated all 22 proposed collections from the architectural blueprint and **implemented 17 cohesive production Mongoose models** in Phase 3 while **documenting 5 planned contracts** (`ProfileVerifications`, `Reports`, `MembershipPlans`, `Subscriptions`, `PlatformSettings`, plus `OutboxEvents` for reliable async publishing) for their respective feature phases (Phases 7–10).

### Key Consolidation & Architectural Decisions
- **Merged `InterestRequests` / `Connections` -> `interests` + `matches`:** Legacy UI referenced `connections` without any backend. Modeling `interests` (request workflow with pending partial uniqueness) separately from `matches` (canonical `pairKey` mutual match) avoids overloaded status enums and enforces bidirectional mutual uniqueness.
- **Separated `biodatas` public attributes from `privateContact`:** Legacy stored `contactEmail` and `mobileNumber` flatly in `biodatas` and leaked them on public `GET /biodatas`. Moving `contactEmail`, `mobileNumber`, `residentialAddress`, and `guardianContact` into a `select: false` subdocument—coupled with policy-driven serializers—prevents accidental PII exposure at the database and DTO layers.
- **Atomic `counters` collection:** Replaces legacy's race-prone `.sort({ biodataId: -1 }).limit(1)` auto-increment with atomic `$inc` sequence generation.
- **Append-oriented `auditLogs`:** Records administrative and security-critical state changes with redacted payloads and no `updatedAt` field.
- **Outbox & Subscription Contracts:** `OutboxEventContract` (for reliable post-write Ably/notification delivery) and `MembershipPlanContract` / `SubscriptionContract` (for Stripe billing) are formally specified in `src/types/database-contracts.ts` and will be backed by Mongoose models when Phases 8 and 9 are implemented.

---

## 2. Implemented Models vs. Planned Future Collections

### Implemented in Phase 3 (`src/server/models/` — 17 Collections)
1. **Identity & Profile:** `CounterModel` (`counters`), `UserModel` (`users`), `BiodataModel` (`biodatas`), `PartnerPreferenceModel` (`partnerPreferences`)
2. **Matchmaking & Relationships:** `FavouriteModel` (`favourites`), `InterestModel` (`interests`), `MatchModel` (`matches`), `ContactRequestModel` (`contactRequests`), `BlockModel` (`blocks`), `ProfileViewModel` (`profileViews`)
3. **Communication:** `ConversationModel` (`conversations`), `MessageModel` (`messages`), `NotificationModel` (`notifications`)
4. **Payments & Membership:** `PaymentModel` (`payments`), `PremiumRequestModel` (`premiumRequests`)
5. **Platform & Governance:** `SuccessStoryModel` (`successStories`), `AuditLogModel` (`auditLogs`)

### Planned for Phases 7–10 (Contracts Documented in `src/types/database-contracts.ts`)
- `ProfileVerificationContract` (`profileVerifications` — Phase 7)
- `ReportContract` (`reports` — Phase 7 / Phase 10)
- `OutboxEventContract` (`outboxEvents` — Phase 8 transactional outbox for reliable Ably/email dispatch)
- `MembershipPlanContract` & `SubscriptionContract` (`membershipPlans`, `subscriptions` — Phase 9)
- `PlatformSettingsContract` (`platformSettings` — Phase 10)

---

## 3. Transactional Outbox Pattern (Phase 8 Readiness)

To ensure MongoDB remains the authoritative source of truth without losing real-time Ably events or notifications if a network call fails:
1. Domain writes (e.g., accepting an interest, creating a match, sending a message) execute inside `withTransaction()` and write both the domain state and an `OutboxEvent` (`deliveryStatus: "pending"`).
2. A background/post-write dispatcher publishes the sanitized event (never raw PII) to Ably, increments `retryCount` with exponential backoff (`nextRetryAt`) on transient failure, and marks `deliveryStatus: "delivered"` upon acknowledgement.

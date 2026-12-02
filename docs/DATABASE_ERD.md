# Soulmate 2.0 — Database Entity-Relationship Diagram (ERD)

This ERD covers all **17 implemented Mongoose collections** (Phase 3) and clearly separates **planned collections** (Phases 7–10).

```mermaid
erDiagram
  USERS {
    ObjectId _id PK
    string firebaseUid "Partial Unique"
    string email UK
    string role
    string accountStatus
    string membershipTier
  }

  BIODATAS {
    ObjectId _id PK
    number biodataId UK
    ObjectId userId UK,FK
    string biodataType
    number age "18-100 derived"
    string permanentDivision
    string privacySetting
    string publicationStatus
    object privateContact "select:false"
  }

  PARTNER_PREFERENCES {
    ObjectId _id PK
    ObjectId userId UK,FK
    string preferredBiodataType
    number ageMin
    number ageMax
  }

  COUNTERS {
    string _id PK
    number seq
  }

  FAVOURITES {
    ObjectId _id PK
    ObjectId userId FK
    ObjectId targetBiodataId FK
    ObjectId targetUserId FK
  }

  INTERESTS {
    ObjectId _id PK
    ObjectId senderUserId FK
    ObjectId receiverUserId FK
    ObjectId senderBiodataId FK
    ObjectId receiverBiodataId FK
    string status "Partial Unique when pending"
  }

  MATCHES {
    ObjectId _id PK
    string pairKey UK
    ObjectId[] userIds FK
    ObjectId interestId FK
    string status
  }

  CONTACT_REQUESTS {
    ObjectId _id PK
    ObjectId requesterUserId FK
    ObjectId targetBiodataId FK
    ObjectId targetUserId FK
    ObjectId paymentId FK
    number amountMinor
    string status
  }

  BLOCKS {
    ObjectId _id PK
    ObjectId blockerUserId FK
    ObjectId blockedUserId FK
  }

  PROFILE_VIEWS {
    ObjectId _id PK
    ObjectId viewerUserId FK
    ObjectId targetBiodataId FK
    ObjectId targetUserId FK
    date viewedAt
  }

  CONVERSATIONS {
    ObjectId _id PK
    string pairKey UK
    ObjectId[] participants FK
    ObjectId matchId FK
    date lastActivityAt
  }

  MESSAGES {
    ObjectId _id PK
    ObjectId conversationId FK
    ObjectId senderUserId FK
    string idempotencyKey "Partial Unique per conversation"
    date readAt
  }

  NOTIFICATIONS {
    ObjectId _id PK
    ObjectId recipientUserId FK
    ObjectId actorUserId FK
    string type
    boolean isRead
  }

  PAYMENTS {
    ObjectId _id PK
    ObjectId userId FK
    string providerPaymentIntentId "Partial Unique"
    string providerEventId "Partial Unique"
    number amountMinor
    string currency
    string status
  }

  PREMIUM_REQUESTS {
    ObjectId _id PK
    ObjectId userId FK
    ObjectId biodataId FK
    ObjectId paymentId FK
    string status "Partial Unique when pending"
  }

  SUCCESS_STORIES {
    ObjectId _id PK
    ObjectId submittedByUserId FK
    string moderationStatus
    boolean isFeatured
  }

  AUDIT_LOGS {
    ObjectId _id PK
    ObjectId actorUserId FK
    string action
    string resourceType
    string resourceId
  }

  PLANNED_PROFILE_VERIFICATIONS {
    ObjectId _id PK
    ObjectId userId FK
    string status "Planned Phase 7"
  }

  PLANNED_REPORTS {
    ObjectId _id PK
    ObjectId reporterUserId FK
    ObjectId reportedUserId FK
    string status "Planned Phase 7/10"
  }

  PLANNED_SUBSCRIPTIONS {
    ObjectId _id PK
    ObjectId userId FK
    string planCode "Planned Phase 9"
    string status
  }

  PLANNED_OUTBOX_EVENTS {
    ObjectId _id PK
    string eventId UK
    string deliveryStatus "Planned Phase 8"
  }

  USERS ||--o| BIODATAS : "owns"
  USERS ||--o| PARTNER_PREFERENCES : "configures"
  USERS ||--o{ FAVOURITES : "saves"
  BIODATAS ||--o{ FAVOURITES : "bookmarked_in"
  USERS ||--o{ INTERESTS : "sends_or_receives"
  INTERESTS ||--o| MATCHES : "results_in"
  MATCHES ||--o| CONVERSATIONS : "unlocks"
  CONVERSATIONS ||--o{ MESSAGES : "contains"
  USERS ||--o{ CONTACT_REQUESTS : "requests"
  BIODATAS ||--o{ CONTACT_REQUESTS : "target_of"
  PAYMENTS ||--o{ CONTACT_REQUESTS : "funds"
  PAYMENTS ||--o{ PREMIUM_REQUESTS : "funds"
  USERS ||--o{ BLOCKS : "blocks"
  USERS ||--o{ PROFILE_VIEWS : "views"
  USERS ||--o{ NOTIFICATIONS : "receives"
  USERS ||--o{ PAYMENTS : "initiates"
  USERS ||--o{ PREMIUM_REQUESTS : "submits"
  USERS ||--o{ SUCCESS_STORIES : "submits"
  USERS ||--o{ AUDIT_LOGS : "performs"
  USERS ||--o{ PLANNED_PROFILE_VERIFICATIONS : "submits_future"
  USERS ||--o{ PLANNED_REPORTS : "files_future"
  USERS ||--o{ PLANNED_SUBSCRIPTIONS : "holds_future"
```

## Key Relationship & Integrity Constraints

- **1:1 Ownership:** `users._id -> biodatas.userId` (unique) and `users._id -> partnerPreferences.userId` (unique).
- **Self-Reference Prevention:** Enforced at schema `pre("validate")` and utility layer (`buildCanonicalPairKey`) on `favourites`, `interests`, `matches`, `contactRequests`, `blocks`, and `conversations`.
- **Canonical Uniqueness:** `matches.pairKey` and `conversations.pairKey` sort participant ObjectIds lexicographically (`minId:maxId`) so `(A, B)` and `(B, A)` never produce duplicate rows.
- **State-Scoped Uniqueness:** `interests` uses a partial unique index for `status: "pending"` so users can re-initiate if an earlier interest was declined/cancelled, without allowing duplicate pending spam.

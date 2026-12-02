# Soulmate 2.0 — Database Index Strategy

---

## 1. Index Governance Rules

1. **`autoIndex: false` everywhere:** Both `connectToDatabase()` and every Mongoose schema explicitly disable automatic runtime index builds.
2. **Controlled initialization only:** Indexes are created exclusively via `npm run db:indexes` (`scripts/db-indexes.ts`).
3. **Never auto-drop production indexes:** No script automatically drops existing production indexes.
4. **Pre-index duplicate verification:** Before applying unique indexes on migrated data, the migration framework detects and reports any duplicate keys.
5. **No unapproved TTL indexes:** Permanent records (`messages`, `payments`, `auditLogs`, `biodatas`) never expire automatically. TTL indexes will only be introduced for explicitly approved ephemeral records (e.g., temporary rate-limit/outbox cleanup) in later phases.

---

## 2. Complete Index Inventory & Supported Queries

| Collection | Index Name | Keys & Options | Supported Query Pattern / Constraint |
|---|---|---|---|
| `users` | `uniq_user_email` | `{ email: 1 }`, `unique: true` | Login/session lookup & duplicate email prevention |
| `users` | `uniq_user_firebase_uid` | `{ firebaseUid: 1 }`, `unique: true`, partial `$type: "string"` | Firebase UID identity lookup; allows legacy records prior to UID backfill |
| `users` | `idx_user_role_status` | `{ role: 1, accountStatus: 1 }` | Admin user management filtering |
| `users` | `idx_user_membership_expiry` | `{ membershipTier: 1, membershipExpiresAt: 1 }` | Active membership queries & expiry sweeps |
| `biodatas` | `uniq_biodata_id` | `{ biodataId: 1 }`, `unique: true` | Legacy numeric ID lookup & uniqueness |
| `biodatas` | `uniq_biodata_user_id` | `{ userId: 1 }`, `unique: true` | 1:1 user-to-biodata ownership enforcement |
| `biodatas` | `idx_biodata_discovery` | `{ publicationStatus: 1, deletedAt: 1, biodataType: 1, age: 1, permanentDivision: 1 }` | Public biodata directory filtering & pagination |
| `biodatas` | `idx_biodata_premium_age` | `{ publicationStatus: 1, isPremium: 1, age: 1 }` | Home Premium Curations showcase sorted by age |
| `biodatas` | `idx_biodata_private_contact_email` | `{ "privateContact.contactEmail": 1 }` | Migration lookup & legacy reconciliation |
| `partnerPreferences` | `uniq_pref_user_id` | `{ userId: 1 }`, `unique: true` | 1:1 partner preference lookup |
| `favourites` | `uniq_favourite_user_biodata` | `{ userId: 1, targetBiodataId: 1 }`, `unique: true` | Prevents duplicate shortlist entries |
| `favourites` | `idx_favourite_user_recent` | `{ userId: 1, createdAt: -1 }` | Paginated user favourites list |
| `interests` | `uniq_interest_pending_pair` | `{ senderUserId: 1, receiverUserId: 1 }`, `unique: true`, partial `status: "pending"` | Prevents duplicate pending requests while preserving history |
| `interests` | `idx_interest_receiver_inbox` | `{ receiverUserId: 1, status: 1, createdAt: -1 }` | Received interests tab |
| `interests` | `idx_interest_sender_outbox` | `{ senderUserId: 1, status: 1, createdAt: -1 }` | Sent interests tab |
| `matches` | `uniq_match_pair_key` | `{ pairKey: 1 }`, `unique: true` | Prevents duplicate mutual matches in either direction |
| `matches` | `idx_match_participants_active` | `{ userIds: 1, status: 1, matchedAt: -1 }` | Active mutual matches list per user |
| `contactRequests` | `idx_contact_req_requester_target` | `{ requesterUserId: 1, targetBiodataId: 1 }` | Contact authorization check (`canViewPrivateContact`) |
| `contactRequests` | `idx_contact_req_status_queue` | `{ status: 1, createdAt: -1 }` | Admin pending/approved contact queue |
| `contactRequests` | `idx_contact_req_user_history` | `{ requesterUserId: 1, createdAt: -1 }` | User "My Contact Requests" history |
| `blocks` | `uniq_block_pair` | `{ blockerUserId: 1, blockedUserId: 1 }`, `unique: true` | Prevents duplicate block entries |
| `blocks` | `idx_block_target` | `{ blockedUserId: 1 }` | Bidirectional block check for discovery exclusion |
| `profileViews` | `idx_profile_views_target_recent` | `{ targetBiodataId: 1, viewedAt: -1 }` | Profile view analytics |
| `profileViews` | `idx_profile_views_dedup` | `{ viewerUserId: 1, targetBiodataId: 1, viewedAt: -1 }` | Recent-view deduplication window |
| `conversations` | `uniq_conversation_pair_key` | `{ pairKey: 1 }`, `unique: true` | 1:1 direct conversation uniqueness |
| `conversations` | `idx_conversation_inbox` | `{ participants: 1, status: 1, lastActivityAt: -1 }` | User chat inbox sorted by latest activity |
| `messages` | `idx_message_conversation_cursor` | `{ conversationId: 1, _id: -1 }` | Cursor-paginated message history |
| `messages` | `uniq_message_idempotency` | `{ conversationId: 1, idempotencyKey: 1 }`, `unique: true`, partial `$type: "string"` | Prevents duplicate messages on client/network retries |
| `notifications` | `idx_notification_recipient_unread` | `{ recipientUserId: 1, isRead: 1, createdAt: -1 }` | Unread badge count & notification dropdown |
| `payments` | `uniq_payment_intent_id` | `{ providerPaymentIntentId: 1 }`, `unique: true`, partial `$type: "string"` | Prevents duplicate PaymentIntent records |
| `payments` | `uniq_payment_checkout_session_id` | `{ providerCheckoutSessionId: 1 }`, `unique: true`, partial `$type: "string"` | Prevents duplicate Checkout Session records |
| `payments` | `uniq_payment_webhook_event_id` | `{ providerEventId: 1 }`, `unique: true`, partial `$type: "string"` | Webhook idempotency guard |
| `payments` | `idx_payment_user_history` | `{ userId: 1, createdAt: -1 }` | User billing history |
| `payments` | `idx_payment_status_reporting` | `{ status: 1, createdAt: -1 }` | Admin revenue aggregation |
| `premiumRequests` | `uniq_premium_req_pending_user` | `{ userId: 1, status: 1 }`, `unique: true`, partial `status: "pending"` | One active pending premium request per user |
| `premiumRequests` | `idx_premium_req_queue` | `{ status: 1, createdAt: -1 }` | Admin premium request queue |
| `successStories` | `idx_story_public_feed` | `{ moderationStatus: 1, isFeatured: -1, createdAt: -1 }` | Approved & featured stories carousel |
| `auditLogs` | `idx_audit_recent` | `{ createdAt: -1 }` | Admin audit log feed |
| `auditLogs` | `idx_audit_actor_recent` | `{ actorUserId: 1, createdAt: -1 }` | Filter audit logs by admin actor |
| `auditLogs` | `idx_audit_resource_history` | `{ resourceType: 1, resourceId: 1, createdAt: -1 }` | Resource-level audit trail |

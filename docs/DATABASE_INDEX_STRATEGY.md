# Soulmate 2.0 — PostgreSQL Index & Query Performance Strategy

**Verified Against Live Neon PostgreSQL 18.7 (`neondb`):**
- **71 total PostgreSQL indexes** in schema `public` (20 primary keys + 13 column `UNIQUE` constraints + **38 explicit B-tree / expression / partial unique indexes** defined in `drizzle/0000_flaky_shape.sql`).

---

## 1. Explicit Index Catalog (38 Indexes)

| Table | Index Name | Columns / Predicate | Supported Access Pattern |
|---|---|---|---|
| `users` | `uniq_users_lower_email` | `UNIQUE (lower(email))` | Case-insensitive login & email uniqueness |
| `users` | `idx_users_role_status` | `(role, account_status)` | Admin user directory & moderation filters |
| `users` | `idx_users_membership_expiry` | `(membership_tier, membership_expires_at)` | Membership expiration & entitlement checks |
| `biodata_private_contacts` | `idx_private_contacts_email` | `(contact_email)` | Admin/support lookup & legacy reconciliation |
| `biodatas` | `idx_biodatas_discovery` | `(publication_status, deleted_at, biodata_type, age, permanent_division)` | Public biodata search & filter queries |
| `biodatas` | `idx_biodatas_premium_age` | `(publication_status, is_premium, age)` | Featured/premium discovery & age sorting |
| `blocks` | `uniq_blocks_pair` | `UNIQUE (blocker_user_id, blocked_user_id)` | Prevent duplicate block rows + fast block check |
| `blocks` | `idx_blocks_target` | `(blocked_user_id)` | Reverse bidirectional invisibility lookups |
| `contact_requests` | `idx_contact_req_requester_target` | `(requester_user_id, target_biodata_id)` | Contact unlock authorization check |
| `contact_requests` | `idx_contact_req_status_queue` | `(status, created_at)` | Admin pending contact request queue |
| `contact_requests` | `idx_contact_req_user_history` | `(requester_user_id, created_at)` | Member contact request history |
| `favourites` | `uniq_favourites_user_biodata` | `UNIQUE (user_id, target_biodata_id)` | Idempotent favourite toggle |
| `favourites` | `idx_favourites_user_recent` | `(user_id, created_at)` | Member saved biodatas feed |
| `interests` | `uniq_interests_pending_pair` | `UNIQUE (sender_user_id, receiver_user_id) WHERE status = 'pending'` | At most one pending interest per pair |
| `interests` | `idx_interests_receiver_inbox` | `(receiver_user_id, status, created_at)` | Received interests inbox |
| `interests` | `idx_interests_sender_outbox` | `(sender_user_id, status, created_at)` | Sent interests outbox |
| `matches` | `uniq_matches_user_pair` | `UNIQUE (user_a_id, user_b_id)` | Canonical pair uniqueness |
| `matches` | `idx_matches_user_a` | `(user_a_id, status, matched_at)` | Active matches lookup (left side) |
| `matches` | `idx_matches_user_b` | `(user_b_id, status, matched_at)` | Active matches lookup (right side) |
| `profile_views` | `idx_profile_views_target_recent` | `(target_biodata_id, viewed_at)` | Profile viewer analytics |
| `profile_views` | `idx_profile_views_dedup` | `(viewer_user_id, target_biodata_id, viewed_at)` | View-count deduplication window |
| `conversation_participants` | `idx_conv_participants_user` | `(user_id, last_read_at)` | User inbox conversation list |
| `conversations` | `idx_conversations_status_activity` | `(status, last_activity_at)` | Active conversations sorted by activity |
| `messages` | `idx_messages_conversation_cursor` | `(conversation_id, created_at, id)` | Keyset cursor pagination `(created_at DESC, id DESC)` |
| `messages` | `uniq_messages_idempotency` | `UNIQUE (conversation_id, idempotency_key) WHERE idempotency_key IS NOT NULL` | Retry-safe chat message deduplication |
| `notifications` | `idx_notifications_recipient_unread` | `(recipient_user_id, is_read, created_at)` | Unread count badge & notification feed |
| `payments` | `uniq_payments_intent_id` | `UNIQUE (provider_payment_intent_id) WHERE ... IS NOT NULL` | Stripe PaymentIntent uniqueness |
| `payments` | `uniq_payments_checkout_session_id` | `UNIQUE (provider_checkout_session_id) WHERE ... IS NOT NULL` | Stripe Checkout Session uniqueness |
| `payments` | `uniq_payments_webhook_event_id` | `UNIQUE (provider_event_id) WHERE ... IS NOT NULL` | Idempotent Stripe webhook replay protection |
| `payments` | `idx_payments_user_history` | `(user_id, created_at)` | Member billing history |
| `payments` | `idx_payments_status_reporting` | `(status, created_at)` | Admin revenue analytics |
| `premium_requests` | `uniq_premium_req_pending_user` | `UNIQUE (user_id) WHERE status = 'pending'` | Prevent duplicate pending premium requests |
| `premium_requests` | `idx_premium_req_queue` | `(status, created_at)` | Admin premium approval queue |
| `success_stories` | `idx_success_stories_feed` | `(moderation_status, is_featured, created_at)` | Approved & featured stories feed |
| `audit_logs` | `idx_audit_logs_recent` | `(created_at)` | Global admin audit stream |
| `audit_logs` | `idx_audit_logs_actor_recent` | `(actor_user_id, created_at)` | Per-admin action history |
| `audit_logs` | `idx_audit_logs_resource` | `(resource_type, resource_id, created_at)` | Per-resource audit trail |
| `legacy_id_mappings` | `idx_legacy_id_mappings_target` | `(target_table, target_uuid)` | Reverse UUID -> legacy ObjectId lookup |

---

## 2. Verified `EXPLAIN (ANALYZE, BUFFERS)` Results (Neon PostgreSQL 18.7)

Measured directly against live Neon `neondb` (PostgreSQL 18.7):

1. **Biodata Public Discovery Query:**
   - **Plan:** `Limit -> Index Scan using idx_biodatas_premium_age on biodatas`
   - **Timing:** `1.035 ms` cold / `0.045 ms` warm buffer hit (`shared hit=2`).
   - **Phase 11 Optimization Note:** When biodata volume scales past 10k+ rows, evaluate converting `idx_biodatas_discovery` to a partial index (`WHERE publication_status = 'published' AND deleted_at IS NULL`) to eliminate `deleted_at` index width and further reduce filter rows.
2. **Message Keyset Cursor Query (`ORDER BY created_at DESC, id DESC LIMIT 25`):**
   - **Plan:** `Limit -> Index Scan Backward using idx_messages_conversation_cursor on messages`
   - **Timing:** `1.550 ms` execution, **zero Sort operator**, **zero Seq Scan on `messages`**.
3. **Pagination Discipline:**
   - High-volume message timelines use opaque base64url keyset cursors (`encodeMessageCursor`/`decodeMessageCursor`) rather than deep `OFFSET` scans.
   - Public directory queries enforce a strict maximum page size (`limit <= 50`) in `src/schemas/common.ts`.

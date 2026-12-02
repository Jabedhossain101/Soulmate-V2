# Soulmate 2.0 — PostgreSQL Entity Relationship Diagram

This ERD reflects the **20 active PostgreSQL tables** generated in `drizzle/0000_flaky_shape.sql` and their foreign key relationships. Planned Phase 7–10 tables (`profile_verifications`, `reports`, `membership_plans`, `subscriptions`, `platform_settings`, `outbox_events`) are documented separately in `src/types/database-contracts.ts`.

---

## 1. Core Identity, Biodata, Matchmaking & Billing ERD

```mermaid
erDiagram
    users {
        uuid id PK
        varchar firebase_uid UK
        varchar email UK
        user_role role
        account_status account_status
        membership_tier membership_tier
        timestamptz last_login_at
        varchar legacy_mongo_id UK
    }

    biodatas {
        uuid id PK
        int biodata_id UK
        uuid user_id FK
        biodata_type biodata_type
        int age
        division permanent_division
        privacy_setting privacy_setting
        publication_status publication_status
        boolean is_premium
    }

    biodata_private_contacts {
        uuid biodata_id PK
        varchar contact_email
        varchar mobile_number
        varchar residential_address
        varchar guardian_contact
    }

    partner_preferences {
        uuid id PK
        uuid user_id FK
        biodata_type preferred_biodata_type
        int age_min
        int age_max
    }

    favourites {
        uuid id PK
        uuid user_id FK
        uuid target_biodata_id FK
        uuid target_user_id FK
    }

    interests {
        uuid id PK
        uuid sender_user_id FK
        uuid receiver_user_id FK
        uuid sender_biodata_id FK
        uuid receiver_biodata_id FK
        interest_status status
    }

    matches {
        uuid id PK
        varchar pair_key UK
        uuid user_a_id FK
        uuid user_b_id FK
        uuid interest_id FK
        match_status status
    }

    blocks {
        uuid id PK
        uuid blocker_user_id FK
        uuid blocked_user_id FK
    }

    profile_views {
        uuid id PK
        uuid viewer_user_id FK
        uuid target_biodata_id FK
        uuid target_user_id FK
    }

    payments {
        uuid id PK
        uuid user_id FK
        uuid target_biodata_id FK
        payment_purpose purpose
        bigint amount_minor
        varchar currency
        payment_status status
    }

    contact_requests {
        uuid id PK
        uuid requester_user_id FK
        uuid target_biodata_id FK
        uuid target_user_id FK
        uuid payment_id FK
        contact_request_status status
    }

    premium_requests {
        uuid id PK
        uuid user_id FK
        uuid biodata_id FK
        uuid payment_id FK
        membership_tier requested_tier
        premium_request_status status
    }

    users ||--o| biodatas : owns
    biodatas ||--o| biodata_private_contacts : isolates_pii
    users ||--o| partner_preferences : configures
    users ||--o{ favourites : saves
    biodatas ||--o{ favourites : saved_by
    users ||--o{ interests : sends_or_receives
    interests ||--o| matches : produces
    users ||--o{ matches : participates_in
    users ||--o{ blocks : blocks
    users ||--o{ profile_views : views
    biodatas ||--o{ profile_views : viewed_in
    users ||--o{ payments : pays
    payments ||--o{ contact_requests : backs
    payments ||--o{ premium_requests : backs
    users ||--o{ contact_requests : requests
    biodatas ||--o{ contact_requests : unlocks
    users ||--o{ premium_requests : applies
    biodatas ||--o{ premium_requests : upgrades
```

---

## 2. Messaging, Notifications, Stories, Audit & Legacy Mapping ERD

```mermaid
erDiagram
    users {
        uuid id PK
        varchar email UK
    }

    matches {
        uuid id PK
        varchar pair_key UK
    }

    conversations {
        uuid id PK
        varchar pair_key UK
        uuid match_id FK
        conversation_status status
        timestamptz last_activity_at
    }

    conversation_participants {
        uuid conversation_id PK
        uuid user_id PK
        uuid last_read_message_id
        timestamptz last_read_at
    }

    messages {
        uuid id PK
        uuid conversation_id FK
        uuid sender_user_id FK
        text content
        varchar idempotency_key
        timestamptz created_at
    }

    message_deletions {
        uuid message_id PK
        uuid user_id PK
        timestamptz deleted_at
    }

    notifications {
        uuid id PK
        uuid recipient_user_id FK
        uuid actor_user_id FK
        notification_type type
        boolean is_read
    }

    success_stories {
        uuid id PK
        uuid submitted_by_user_id FK
        varchar self_biodata_id
        varchar partner_biodata_id
        story_moderation_status moderation_status
        int rating
    }

    audit_logs {
        uuid id PK
        uuid actor_user_id FK
        audit_actor_role actor_role
        varchar action
        varchar resource_type
        varchar resource_id
    }

    legacy_id_mappings {
        varchar legacy_collection PK
        varchar legacy_object_id PK
        varchar target_table
        uuid target_uuid
    }

    matches ||--o| conversations : unlocks
    conversations ||--o{ conversation_participants : has_members
    users ||--o{ conversation_participants : joins
    conversations ||--o{ messages : contains
    users ||--o{ messages : sends
    messages ||--o{ message_deletions : hidden_for
    users ||--o{ message_deletions : deletes_for_self
    users ||--o{ notifications : receives
    users ||--o{ success_stories : submits
    users ||--o{ audit_logs : audited_as
```

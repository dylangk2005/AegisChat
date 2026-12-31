-- ==============================================================================
-- AegisChat v2.1 — PostgreSQL 16 Polyglot Core Schema (10 Tables)
-- Synced with docs/specs/L1-system/02-database-polyglot.md
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. USERS
CREATE TABLE IF NOT EXISTS users (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username                VARCHAR(50)  NOT NULL UNIQUE,
    display_name            VARCHAR(80)  NOT NULL,
    email                   VARCHAR(150) NOT NULL UNIQUE,
    email_verified          BOOLEAN      NOT NULL DEFAULT FALSE,
    google_sub              VARCHAR(64)  UNIQUE,
    password_hash           VARCHAR(255) NOT NULL,
    password_changed_at     TIMESTAMPTZ,
    avatar_object_key       VARCHAR(255),
    date_of_birth           DATE         NOT NULL,
    account_type            VARCHAR(16)  NOT NULL CHECK (account_type IN ('ADULT', 'MINOR')),
    role                    VARCHAR(20)  NOT NULL DEFAULT 'USER' CHECK (role IN ('USER', 'ADMIN', 'SUPER_ADMIN')),
    personal_shield         VARCHAR(20)  NOT NULL DEFAULT 'ON' CHECK (personal_shield IN ('LOCKED_STRICT', 'ON', 'OFF')),
    allow_stranger_messages BOOLEAN      NOT NULL DEFAULT TRUE,
    trust_score             INT          NOT NULL DEFAULT 100 CHECK (trust_score BETWEEN 0 AND 100),
    account_status          VARCHAR(24)  NOT NULL DEFAULT 'GOOD' CHECK (account_status IN ('GOOD', 'WARNED', 'MONITORED', 'MEDIA_RESTRICTED', 'TEMP_BANNED', 'BANNED')),
    banned_until            TIMESTAMPTZ,
    ban_reason              TEXT,
    media_restricted_until  TIMESTAMPTZ,
    last_seen_at            TIMESTAMPTZ,
    is_active               BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 2. FRIENDSHIPS
CREATE TABLE IF NOT EXISTS friendships (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status          VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'BLOCKED')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (requester_id <> addressee_id)
);

-- Prevent duplicate directional friendships (A <-> B)
CREATE UNIQUE INDEX IF NOT EXISTS uq_friendships_pair
    ON friendships (LEAST(requester_id, addressee_id), GREATEST(requester_id, addressee_id));

-- 3. CHAT ROOMS
CREATE TABLE IF NOT EXISTS chat_rooms (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name                VARCHAR(120),
    room_type           VARCHAR(16) NOT NULL CHECK (room_type IN ('DIRECT', 'GROUP')),
    avatar_object_key   VARCHAR(255),
    theme_color         VARCHAR(20) NOT NULL DEFAULT '#2563EB',
    created_by          UUID        NOT NULL REFERENCES users(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. ROOM MEMBERS (supports per-user folder & mute state without extra table)
CREATE TABLE IF NOT EXISTS room_members (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id         UUID        NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
    user_id         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    member_role     VARCHAR(16) NOT NULL DEFAULT 'MEMBER' CHECK (member_role IN ('OWNER', 'MEMBER')),
    nickname        VARCHAR(60),
    folder_status   VARCHAR(20) NOT NULL DEFAULT 'INBOX' CHECK (folder_status IN ('INBOX', 'REQUEST', 'ARCHIVED', 'RESTRICTED')),
    is_muted        BOOLEAN     NOT NULL DEFAULT FALSE,
    marked_unread   BOOLEAN     NOT NULL DEFAULT FALSE,
    last_delivered_at TIMESTAMPTZ,
    last_read_at    TIMESTAMPTZ,
    pinned_at       TIMESTAMPTZ,
    cleared_at      TIMESTAMPTZ,
    hidden_at       TIMESTAMPTZ,
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (room_id, user_id)
);

-- 5. TRUST SCORE LOGS
CREATE TABLE IF NOT EXISTS trust_score_logs (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    room_id             UUID                 REFERENCES chat_rooms(id) ON DELETE SET NULL,
    mongo_message_id    VARCHAR(64),
    reason_type         VARCHAR(30) NOT NULL CHECK (reason_type IN ('AUTO_BLOCKED', 'ADMIN_CONFIRMED_VIOLATION', 'APPEAL_APPROVED', 'APPEAL_REJECTED', 'WEEKLY_RECOVERY', 'ADMIN_ADJUST', 'BAN_RECOVERED')),
    predicted_label     VARCHAR(40),
    delta_score         INT         NOT NULL,
    score_after         INT         NOT NULL CHECK (score_after BETWEEN 0 AND 100),
    log_status          VARCHAR(20) NOT NULL DEFAULT 'APPLIED' CHECK (log_status IN ('APPLIED', 'REFUNDED')),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. MODERATION TICKETS
CREATE TABLE IF NOT EXISTS moderation_tickets (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mongo_message_id        VARCHAR(64) NOT NULL,
    room_id                 UUID        NOT NULL REFERENCES chat_rooms(id),
    sender_id               UUID        NOT NULL REFERENCES users(id),
    reporter_id             UUID                 REFERENCES users(id),
    ticket_type             VARCHAR(32) NOT NULL CHECK (ticket_type IN ('FALSE_POSITIVE_APPEAL', 'FALSE_NEGATIVE_REPORT', 'UNCERTAIN_AUTO_FLAG', 'PREMOD_HOLD', 'MINOR_BLURRED')),
    media_type              VARCHAR(16) NOT NULL CHECK (media_type IN ('IMAGE', 'VIDEO')),
    ai_original_label       VARCHAR(40) NOT NULL,
    human_verified_label    VARCHAR(40),
    status                  VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_REVIEW', 'APPROVED_SAFE', 'CONFIRMED_VIOLATION')),
    claimed_by              UUID                 REFERENCES users(id),
    reviewed_by             UUID                 REFERENCES users(id),
    moderator_note          TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at             TIMESTAMPTZ,
    UNIQUE (mongo_message_id, ticket_type)
);

-- 7. MODEL VERSIONS
CREATE TABLE IF NOT EXISTS model_versions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    version_tag             VARCHAR(32)  NOT NULL UNIQUE,
    onnx_object_key         VARCHAR(255) NOT NULL,
    pth_object_key          VARCHAR(255),
    core_sample_count       INT          NOT NULL DEFAULT 0,
    new_sample_count        INT          NOT NULL DEFAULT 0,
    macro_f1_score          NUMERIC(5,4),
    false_positive_rate     NUMERIC(5,4),
    avg_latency_ms          NUMERIC(8,2),
    confusion_matrix        JSONB,
    is_active               BOOLEAN      NOT NULL DEFAULT FALSE,
    deploy_status           VARCHAR(20)  NOT NULL DEFAULT 'DEPLOYED' CHECK (deploy_status IN ('DEPLOYED', 'REJECTED', 'ROLLED_BACK')),
    triggered_by            UUID                  REFERENCES users(id),
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Ensure at most one active model version at any moment
CREATE UNIQUE INDEX IF NOT EXISTS uq_model_versions_single_active
    ON model_versions (is_active)
    WHERE is_active = TRUE;

-- 8. TRAINING SAMPLES (Active Learning & Experience Replay Pool)
CREATE TABLE IF NOT EXISTS training_samples (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id               UUID                 REFERENCES moderation_tickets(id) ON DELETE SET NULL,
    mongo_message_id        VARCHAR(64)  NOT NULL,
    media_object_key        VARCHAR(255) NOT NULL,
    ground_truth_label      VARCHAR(40)  NOT NULL CHECK (ground_truth_label IN ('Safe', 'Blood_Gore', 'Weapon_Threat', 'Fighting_Assault')),
    sample_source           VARCHAR(30)  NOT NULL CHECK (sample_source IN ('APPEAL', 'UNCERTAINTY_FLAG', 'VIDEO_FRAME', 'ADMIN_UPLOAD')),
    sample_weight           NUMERIC(5,2) NOT NULL DEFAULT 1.00,
    status                  VARCHAR(24)  NOT NULL DEFAULT 'PENDING_CURATION' CHECK (status IN ('PENDING_CURATION', 'READY_FOR_TRAIN', 'TRAINED')),
    trained_in_version_id   UUID                 REFERENCES model_versions(id) ON DELETE SET NULL,
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 9. AI GLOBAL CONFIGS
CREATE TABLE IF NOT EXISTS ai_global_configs (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    base_theta_blur         NUMERIC(4,3) NOT NULL DEFAULT 0.450,
    base_theta_block        NUMERIC(4,3) NOT NULL DEFAULT 0.800,
    uncertainty_entropy_tau NUMERIC(4,3) NOT NULL DEFAULT 0.750,
    uncertainty_margin_tau  NUMERIC(4,3) NOT NULL DEFAULT 0.150,
    class_severity_weights  JSONB        NOT NULL,
    trust_penalty_params    JSONB        NOT NULL,
    updated_by              UUID                  REFERENCES users(id),
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 10. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id        UUID        NOT NULL REFERENCES users(id),
    actor_role      VARCHAR(20) NOT NULL,
    action_type     VARCHAR(30) NOT NULL CHECK (action_type IN ('RESOLVE_TICKET', 'ADJUST_TRUST_SCORE', 'BAN_USER', 'UNBAN_USER', 'UPDATE_CONFIG', 'RETRAIN', 'ROLLBACK', 'ADMIN_MANAGE')),
    target_id       VARCHAR(100),
    detail_payload  JSONB,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lookup Indexes
CREATE INDEX IF NOT EXISTS idx_room_members_user   ON room_members (user_id, folder_status);
CREATE INDEX IF NOT EXISTS idx_friendships_users   ON friendships (requester_id, addressee_id, status);
CREATE INDEX IF NOT EXISTS idx_tickets_status      ON moderation_tickets (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trust_logs_user     ON trust_score_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created  ON audit_logs (created_at DESC);

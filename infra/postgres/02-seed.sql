-- ==============================================================================
-- AegisChat v2.1 — Development Seed Data (Idempotent)
-- Default password for all demo accounts: Aegis@2026
-- ==============================================================================

-- 1. Seed 6 Demo Users (superadmin, admin, hai, tam, nam, kid_demo [MINOR])
INSERT INTO users (
    id, username, display_name, email, email_verified, password_hash,
    date_of_birth, account_type, role, personal_shield, trust_score, last_seen_at
)
VALUES
    ('11111111-1111-4111-8111-000000000001', 'superadmin', 'Quản trị Hệ thống', 'superadmin@aegischat.local', TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '1995-01-15', 'ADULT', 'SUPER_ADMIN', 'ON', 100, NOW()),
    ('11111111-1111-4111-8111-000000000002', 'admin',      'Kiểm duyệt viên AI', 'admin@aegischat.local',      TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '1998-05-20', 'ADULT', 'ADMIN',       'ON', 100, NOW()),
    ('11111111-1111-4111-8111-000000000003', 'hai',        'Nguyễn Hải',         'hai@aegischat.local',        TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2004-03-10', 'ADULT', 'USER',        'ON',  95, NOW()),
    ('11111111-1111-4111-8111-000000000004', 'tam',        'Minh Tâm',           'tam@aegischat.local',        TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2004-07-18', 'ADULT', 'USER',        'ON',  98, NOW()),
    ('11111111-1111-4111-8111-000000000005', 'nam',        'Hoàng Nam',          'nam@aegischat.local',        TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2004-11-02', 'ADULT', 'USER',        'ON',  92, NOW()),
    ('11111111-1111-4111-8111-000000000006', 'kid_demo',   'Gia Bảo',            'kid_demo@aegischat.local',   TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2012-06-15', 'MINOR', 'USER', 'LOCKED_STRICT', 100, NOW() - INTERVAL '5 minutes')
ON CONFLICT (username) DO NOTHING;

-- 2. Seed ACCEPTED Friendships between Demo Team
INSERT INTO friendships (requester_id, addressee_id, status)
VALUES
    ('11111111-1111-4111-8111-000000000003', '11111111-1111-4111-8111-000000000004', 'ACCEPTED'),
    ('11111111-1111-4111-8111-000000000003', '11111111-1111-4111-8111-000000000005', 'ACCEPTED'),
    ('11111111-1111-4111-8111-000000000004', '11111111-1111-4111-8111-000000000005', 'ACCEPTED'),
    ('11111111-1111-4111-8111-000000000003', '11111111-1111-4111-8111-000000000006', 'ACCEPTED')
ON CONFLICT DO NOTHING;

-- 3. Seed 2 Chat Rooms (1 GROUP + 1 DIRECT)
INSERT INTO chat_rooms (id, name, room_type, theme_color, created_by)
VALUES
    ('22222222-2222-4222-8222-000000000001', 'Team KTPM-02', 'GROUP',  '#2563EB', '11111111-1111-4111-8111-000000000003'),
    ('22222222-2222-4222-8222-000000000002', NULL,           'DIRECT', '#2563EB', '11111111-1111-4111-8111-000000000003')
ON CONFLICT (id) DO NOTHING;

-- 4. Seed Room Members
INSERT INTO room_members (room_id, user_id, member_role, folder_status)
VALUES
    ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000003', 'OWNER',  'INBOX'),
    ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000004', 'MEMBER', 'INBOX'),
    ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000005', 'MEMBER', 'INBOX'),
    ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000006', 'MEMBER', 'INBOX'),
    ('22222222-2222-4222-8222-000000000002', '11111111-1111-4111-8111-000000000003', 'MEMBER', 'INBOX'),
    ('22222222-2222-4222-8222-000000000002', '11111111-1111-4111-8111-000000000004', 'MEMBER', 'INBOX')
ON CONFLICT (room_id, user_id) DO NOTHING;

-- 5. Seed Initial AI Global Configs
INSERT INTO ai_global_configs (
    id, base_theta_blur, base_theta_block,
    uncertainty_entropy_tau, uncertainty_margin_tau,
    class_severity_weights, trust_penalty_params, updated_by
)
VALUES (
    '33333333-3333-4333-8333-000000000001',
    0.450, 0.800, 0.750, 0.150,
    '{"Blood_Gore": 1.15, "Weapon_Threat": 1.10, "Fighting_Assault": 1.00}'::jsonb,
    '{"base_auto_block_penalty": -15, "escalation_24h_penalties": [-15, -25, -30, -30], "admin_violation_penalty": -25, "appeal_rejected_penalty": -10, "weekly_recovery": 5, "warn_threshold": 80, "monitor_threshold": 50, "media_ban_threshold": 20, "temp_ban_threshold": 0, "temp_ban_hours": 24}'::jsonb,
    '11111111-1111-4111-8111-000000000001'
)
ON CONFLICT (id) DO NOTHING;

-- 6. Seed Baseline Active Model Version (v1.0.0)
INSERT INTO model_versions (
    id, version_tag, onnx_object_key, pth_object_key, core_sample_count, new_sample_count,
    macro_f1_score, false_positive_rate, avg_latency_ms,
    confusion_matrix, is_active, deploy_status, triggered_by
)
VALUES (
    '33333333-3333-4333-8333-000000000100',
    'v1.0.0',
    'active-learning/models/model_v1.0.onnx',
    'active-learning/models/model_v1.0.pth',
    2400, 0,
    0.9120, 0.0410, 28.50,
    '{"labels":["Safe","Blood_Gore","Weapon_Threat","Fighting_Assault"],"matrix":[[180,3,2,1],[4,162,5,3],[2,4,166,2],[3,4,3,164]]}'::jsonb,
    TRUE,
    'DEPLOYED',
    '11111111-1111-4111-8111-000000000001'
)
ON CONFLICT (version_tag) DO NOTHING;

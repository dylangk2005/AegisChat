-- ==============================================================================
-- AegisChat v2.1 — Development Seed Data (Idempotent)
-- Default password for all demo accounts: Aegis@2026
-- ==============================================================================

-- 1. Seed 8 Demo Users
--    Roles: superadmin (SUPER_ADMIN), admin (ADMIN), 6 USER accounts (incl. 1 MINOR & 1 MONITORED)
INSERT INTO users (
    id, username, display_name, email, email_verified, password_hash,
    date_of_birth, account_type, role, personal_shield, trust_score, account_status, last_seen_at
)
VALUES
    ('11111111-1111-4111-8111-000000000001', 'superadmin', 'Quản trị Hệ thống', 'superadmin@aegischat.local', TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '1995-01-15', 'ADULT', 'SUPER_ADMIN', 'ON',            100, 'GOOD',      NOW()),
    ('11111111-1111-4111-8111-000000000002', 'admin',      'Kiểm duyệt viên AI', 'admin@aegischat.local',      TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '1998-05-20', 'ADULT', 'ADMIN',       'ON',            100, 'GOOD',      NOW() - INTERVAL '2 minutes'),
    ('11111111-1111-4111-8111-000000000003', 'hai',        'Phạm Đình Hải',      'hai@aegischat.local',        TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2004-03-10', 'ADULT', 'USER',        'ON',             96, 'GOOD',      NOW()),
    ('11111111-1111-4111-8111-000000000004', 'tam',        'Nguyễn Hoài Tâm',    'tam@aegischat.local',        TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2004-07-18', 'ADULT', 'USER',        'ON',             98, 'GOOD',      NOW() - INTERVAL '3 minutes'),
    ('11111111-1111-4111-8111-000000000005', 'nam',        'Đặng Hoàng Nam',     'nam@aegischat.local',        TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2004-11-02', 'ADULT', 'USER',        'ON',             94, 'GOOD',      NOW() - INTERVAL '8 minutes'),
    ('11111111-1111-4111-8111-000000000006', 'kid_demo',   'Gia Bảo',            'kid_demo@aegischat.local',   TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2012-06-15', 'MINOR', 'USER',        'LOCKED_STRICT', 100, 'GOOD',      NOW() - INTERVAL '5 minutes'),
    ('11111111-1111-4111-8111-000000000007', 'linh_ngo',   'Ngô Khánh Linh',     'linh.ngo@aegischat.local',   TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2003-09-22', 'ADULT', 'USER',        'ON',             90, 'GOOD',      NOW() - INTERVAL '1 hour'),
    ('11111111-1111-4111-8111-000000000008', 'spam_demo',  'Trần Minh Khôi',     'khoi.tran@aegischat.local',  TRUE, crypt('Aegis@2026', gen_salt('bf', 10)), DATE '2001-01-05', 'ADULT', 'USER',        'ON',             42, 'MONITORED', NOW() - INTERVAL '3 hours')
ON CONFLICT (username) DO NOTHING;

-- 2. Seed Friendships (4 ACCEPTED + 1 PENDING friend request to hai)
INSERT INTO friendships (requester_id, addressee_id, status)
VALUES
    ('11111111-1111-4111-8111-000000000003', '11111111-1111-4111-8111-000000000004', 'ACCEPTED'),
    ('11111111-1111-4111-8111-000000000003', '11111111-1111-4111-8111-000000000005', 'ACCEPTED'),
    ('11111111-1111-4111-8111-000000000004', '11111111-1111-4111-8111-000000000005', 'ACCEPTED'),
    ('11111111-1111-4111-8111-000000000003', '11111111-1111-4111-8111-000000000006', 'ACCEPTED'),
    ('11111111-1111-4111-8111-000000000007', '11111111-1111-4111-8111-000000000003', 'PENDING')
ON CONFLICT DO NOTHING;

-- 3. Seed 3 Chat Rooms (1 GROUP + 2 DIRECT)
INSERT INTO chat_rooms (id, name, room_type, theme_color, created_by)
VALUES
    ('22222222-2222-4222-8222-000000000001', 'Đồ án AegisChat', 'GROUP',  '#2563EB', '11111111-1111-4111-8111-000000000003'),
    ('22222222-2222-4222-8222-000000000002', NULL,              'DIRECT', '#2563EB', '11111111-1111-4111-8111-000000000003'),
    ('22222222-2222-4222-8222-000000000003', NULL,              'DIRECT', '#0D9488', '11111111-1111-4111-8111-000000000003')
ON CONFLICT (id) DO NOTHING;

-- 4. Seed Room Members
INSERT INTO room_members (room_id, user_id, member_role, folder_status)
VALUES
    -- Group: Đồ án AegisChat
    ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000003', 'OWNER',  'INBOX'),
    ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000004', 'MEMBER', 'INBOX'),
    ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000005', 'MEMBER', 'INBOX'),
    ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000006', 'MEMBER', 'INBOX'),
    -- Direct: hai <-> tam
    ('22222222-2222-4222-8222-000000000002', '11111111-1111-4111-8111-000000000003', 'MEMBER', 'INBOX'),
    ('22222222-2222-4222-8222-000000000002', '11111111-1111-4111-8111-000000000004', 'MEMBER', 'INBOX'),
    -- Direct: hai <-> kid_demo
    ('22222222-2222-4222-8222-000000000003', '11111111-1111-4111-8111-000000000003', 'MEMBER', 'INBOX'),
    ('22222222-2222-4222-8222-000000000003', '11111111-1111-4111-8111-000000000006', 'MEMBER', 'INBOX')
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
    3299, 0,
    0.9405, 0.1056, 9.75,
    '{"labels":["Safe","Blood_Gore","Weapon_Threat","Fighting_Assault"],"matrix":[[161,4,8,7],[5,167,1,1],[5,2,161,0],[5,1,3,174]]}'::jsonb,
    TRUE,
    'DEPLOYED',
    '11111111-1111-4111-8111-000000000001'
)
ON CONFLICT (version_tag) DO NOTHING;

-- 7. Seed Trust Score Logs (realistic history for spam_demo & hai)
INSERT INTO trust_score_logs (
    id, user_id, room_id, mongo_message_id, reason_type,
    predicted_label, delta_score, score_after, log_status, created_at
)
VALUES
    ('55555555-5555-4555-8555-000000000001', '11111111-1111-4111-8111-000000000008', NULL, NULL, 'AUTO_BLOCKED',              'Blood_Gore',       -15, 85, 'APPLIED', NOW() - INTERVAL '18 hours'),
    ('55555555-5555-4555-8555-000000000002', '11111111-1111-4111-8111-000000000008', NULL, NULL, 'ADMIN_CONFIRMED_VIOLATION', 'Fighting_Assault', -25, 60, 'APPLIED', NOW() - INTERVAL '10 hours'),
    ('55555555-5555-4555-8555-000000000003', '11111111-1111-4111-8111-000000000008', NULL, NULL, 'ADMIN_CONFIRMED_VIOLATION', 'Weapon_Threat',    -18, 42, 'APPLIED', NOW() - INTERVAL '4 hours'),
    ('55555555-5555-4555-8555-000000000004', '11111111-1111-4111-8111-000000000003', NULL, NULL, 'WEEKLY_RECOVERY', NULL, 5, 96, 'APPLIED', NOW() - INTERVAL '2 days'),
    ('55555555-5555-4555-8555-000000000005', '11111111-1111-4111-8111-000000000003', '22222222-2222-4222-8222-000000000001', '44444444-4444-4444-8444-000000000013', 'APPEAL_APPROVED', 'Weapon_Threat', 0, 96, 'APPLIED', NOW() - INTERVAL '1 hour')
ON CONFLICT (id) DO NOTHING;

-- 8. Seed Moderation Tickets (2 PENDING + 1 APPROVED_SAFE) matching MongoDB IMAGE docs
INSERT INTO moderation_tickets (
    id, mongo_message_id, room_id, sender_id, reporter_id,
    ticket_type, media_type, ai_original_label, human_verified_label,
    status, claimed_by, reviewed_by, moderator_note, created_at, resolved_at
)
VALUES
    (
        '66666666-6666-4666-8666-000000000001',
        '44444444-4444-4444-8444-000000000011',
        '22222222-2222-4222-8222-000000000001',
        '11111111-1111-4111-8111-000000000005',
        NULL,
        'UNCERTAIN_AUTO_FLAG', 'IMAGE', 'Blood_Gore', NULL,
        'PENDING', NULL, NULL,
        'Độ không chắc chắn cao (entropy > ngưỡng), cần kiểm duyệt viên xác nhận',
        NOW() - INTERVAL '35 minutes', NULL
    ),
    (
        '66666666-6666-4666-8666-000000000002',
        '44444444-4444-4444-8444-000000000012',
        '22222222-2222-4222-8222-000000000001',
        '11111111-1111-4111-8111-000000000004',
        '11111111-1111-4111-8111-000000000004',
        'FALSE_POSITIVE_APPEAL', 'IMAGE', 'Blood_Gore', NULL,
        'PENDING', NULL, NULL,
        'Ảnh đĩa mỳ Ý sốt cà chua bị chặn nhầm (Blood_Gore >= 0.80)',
        NOW() - INTERVAL '25 minutes', NULL
    ),
    (
        '66666666-6666-4666-8666-000000000003',
        '44444444-4444-4444-8444-000000000013',
        '22222222-2222-4222-8222-000000000001',
        '11111111-1111-4111-8111-000000000003',
        '11111111-1111-4111-8111-000000000003',
        'FALSE_POSITIVE_APPEAL', 'IMAGE', 'Weapon_Threat', 'Safe',
        'APPROVED_SAFE',
        '11111111-1111-4111-8111-000000000002',
        '11111111-1111-4111-8111-000000000002',
        'Đã xác nhận ảnh cắt bánh sinh nhật an toàn',
        NOW() - INTERVAL '2 hours',
        NOW() - INTERVAL '1 hour'
    )
ON CONFLICT (id) DO NOTHING;

-- 9. Seed Audit Logs (recent admin & superadmin actions)
INSERT INTO audit_logs (
    id, actor_id, actor_role, action_type, target_id, detail_payload, created_at
)
VALUES
    (
        '77777777-7777-4777-8777-000000000001',
        '11111111-1111-4111-8111-000000000002',
        'ADMIN',
        'RESOLVE_TICKET',
        '66666666-6666-4666-8666-000000000003',
        '{"decision":"APPROVED_SAFE","humanLabel":"Safe","note":"Ảnh cắt bánh sinh nhật an toàn"}'::jsonb,
        NOW() - INTERVAL '1 hour'
    ),
    (
        '77777777-7777-4777-8777-000000000002',
        '11111111-1111-4111-8111-000000000001',
        'SUPER_ADMIN',
        'UPDATE_CONFIG',
        '33333333-3333-4333-8333-000000000001',
        '{"baseThetaBlur":0.45,"baseThetaBlock":0.80,"note":"Khởi tạo cấu hình ngưỡng mặc định v2.1"}'::jsonb,
        NOW() - INTERVAL '1 day'
    )
ON CONFLICT (id) DO NOTHING;

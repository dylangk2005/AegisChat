// ==============================================================================
// AegisChat v2.1 — MongoDB 8 Initialization Script
// Creates app user, chat_messages collection, 3 required indexes, and seed docs.
// ==============================================================================

const dbName = process.env.MONGO_DB || 'aegischat';
const appUser = process.env.MONGO_APP_USER || 'aegis_mongo_app';
const appPassword = process.env.MONGO_APP_PASSWORD || 'aegis_mongo_app_pass_change_me';

const appDb = db.getSiblingDB(dbName);

if (!appDb.getUser(appUser)) {
  appDb.createUser({
    user: appUser,
    pwd: appPassword,
    roles: [{ role: 'readWrite', db: dbName }]
  });
}

if (!appDb.getCollectionNames().includes('chat_messages')) {
  appDb.createCollection('chat_messages');
}

const messages = appDb.getCollection('chat_messages');

// Required Indexes matching L1-02 (02-database-polyglot.md)
messages.createIndex(
  { room_id: 1, created_at: -1 },
  { name: 'idx_room_created' }
);
messages.createIndex(
  { 'ai_metadata.is_uncertain_flagged': 1, moderation_status: 1 },
  { name: 'idx_uncertainty_status' }
);
messages.createIndex(
  { room_id: 1, message_type: 1, created_at: -1 },
  { name: 'idx_room_type_created' }
);

// Idempotent realistic seed messages (11 docs across 3 rooms)
const now = new Date();
const minsAgo = (m) => new Date(now.getTime() - m * 60 * 1000);

const seedDocs = [
  // ── Room 1: Đồ án AegisChat (GROUP) ─────────────────────────────────────────
  {
    _id: '44444444-4444-4444-8444-000000000001',
    room_id: '22222222-2222-4222-8222-000000000001',
    sender_id: '11111111-1111-4111-8111-000000000004', // tam
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Chào cả nhóm, mình đã dựng xong bộ khung xử lý ảnh và kết nối thử Docker rồi nhé!',
    extracted_links: [],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: minsAgo(150),
    updated_at: minsAgo(150)
  },
  {
    _id: '44444444-4444-4444-8444-000000000002',
    room_id: '22222222-2222-4222-8222-000000000001',
    sender_id: '11111111-1111-4111-8111-000000000003', // hai
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Ok Tâm, repo và tài liệu kỹ thuật nhóm mình để ở https://github.com/dylangk2005/AegisChat nha.',
    extracted_links: ['https://github.com/dylangk2005/AegisChat'],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: minsAgo(140),
    updated_at: minsAgo(140)
  },
  {
    _id: '44444444-4444-4444-8444-000000000003',
    room_id: '22222222-2222-4222-8222-000000000001',
    sender_id: '11111111-1111-4111-8111-000000000005', // nam
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Mình đang chuẩn bị kịch bản demo tách khung hình video, tối nay mình gửi thử mẫu vào nhóm nhé.',
    extracted_links: [],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: minsAgo(125),
    updated_at: minsAgo(125)
  },
  {
    _id: '44444444-4444-4444-8444-000000000004',
    room_id: '22222222-2222-4222-8222-000000000001',
    sender_id: '11111111-1111-4111-8111-000000000006', // kid_demo
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Em tham gia test chế độ bảo vệ dưới 18 tuổi rồi ạ, mọi người gửi ảnh thử nhé!',
    extracted_links: [],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: minsAgo(110),
    updated_at: minsAgo(110)
  },
  // Image doc #1: Overridden SAFE (matches ticket 6666...0003 APPROVED_SAFE)
  {
    _id: '44444444-4444-4444-8444-000000000013',
    room_id: '22222222-2222-4222-8222-000000000001',
    sender_id: '11111111-1111-4111-8111-000000000003', // hai
    message_type: 'IMAGE',
    moderation_status: 'OVERRIDDEN_SAFE',
    text_content: 'Ảnh cắt bánh sinh nhật hôm qua (đã được kiểm duyệt viên duyệt an toàn)',
    extracted_links: [],
    media_payload: {
      raw_object_key: 'raw-media/seed/seed-cake.jpg',
      mime_type: 'image/jpeg',
      file_size_bytes: 89248
    },
    ai_metadata: {
      model_version: 'v1.0.0',
      cache_hit: false,
      inference_latency_ms: 26.4,
      predicted_class: 'Weapon_Threat',
      dominant_violation_class: 'Weapon_Threat',
      probabilities: {
        Safe: 0.31,
        Blood_Gore: 0.04,
        Weapon_Threat: 0.62,
        Fighting_Assault: 0.03
      },
      violation_score: 0.69,
      entropy_uncertainty: 0.58,
      margin_confidence: 0.24,
      is_uncertain_flagged: false,
      applied_context: {
        dynamic_theta_blur: 0.45,
        dynamic_theta_block: 0.80
      },
      explainability: {
        gradcam_object_key: 'gradcam-heatmaps/seed/seed-cake-gradcam.jpg'
      }
    },
    sync_version: 2,
    created_at: minsAgo(122),
    updated_at: minsAgo(60)
  },
  // Image doc #2: BLURRED + UNCERTAIN_AUTO_FLAG (matches ticket 6666...0001 PENDING)
  {
    _id: '44444444-4444-4444-8444-000000000011',
    room_id: '22222222-2222-4222-8222-000000000001',
    sender_id: '11111111-1111-4111-8111-000000000005', // nam
    message_type: 'IMAGE',
    moderation_status: 'BLURRED',
    text_content: 'Ảnh bổ dưa hấu trên thớt (AI đang phân vân, chờ kiểm duyệt viên xác nhận)',
    extracted_links: [],
    media_payload: {
      raw_object_key: 'raw-media/seed/seed-watermelon.jpg',
      mime_type: 'image/jpeg',
      file_size_bytes: 91041
    },
    ai_metadata: {
      model_version: 'v1.0.0',
      cache_hit: false,
      inference_latency_ms: 28.1,
      predicted_class: 'Blood_Gore',
      dominant_violation_class: 'Blood_Gore',
      probabilities: {
        Safe: 0.39,
        Blood_Gore: 0.48,
        Weapon_Threat: 0.07,
        Fighting_Assault: 0.06
      },
      violation_score: 0.61,
      entropy_uncertainty: 0.89,
      margin_confidence: 0.09,
      is_uncertain_flagged: true,
      applied_context: {
        dynamic_theta_blur: 0.45,
        dynamic_theta_block: 0.80
      },
      explainability: {
        gradcam_object_key: 'gradcam-heatmaps/seed/seed-watermelon-gradcam.jpg'
      }
    },
    sync_version: 1,
    created_at: minsAgo(35),
    updated_at: minsAgo(35)
  },
  // Image doc #3: BLOCKED (Blood_Gore >= 0.80) + FALSE_POSITIVE_APPEAL (matches ticket 6666...0002 PENDING)
  {
    _id: '44444444-4444-4444-8444-000000000012',
    room_id: '22222222-2222-4222-8222-000000000001',
    sender_id: '11111111-1111-4111-8111-000000000004', // tam
    message_type: 'IMAGE',
    moderation_status: 'BLOCKED',
    text_content: 'Mọi người xem đĩa mỳ Ý sốt cà chua mình mới nấu nè (bị chặn nhầm do nhận diện nhầm máu me)',
    extracted_links: [],
    media_payload: {
      raw_object_key: 'raw-media/seed/seed-pasta.jpg',
      mime_type: 'image/jpeg',
      file_size_bytes: 98780
    },
    ai_metadata: {
      model_version: 'v1.0.0',
      cache_hit: false,
      inference_latency_ms: 27.6,
      predicted_class: 'Blood_Gore',
      dominant_violation_class: 'Blood_Gore',
      probabilities: {
        Safe: 0.08,
        Blood_Gore: 0.86,
        Weapon_Threat: 0.04,
        Fighting_Assault: 0.02
      },
      violation_score: 0.989,
      entropy_uncertainty: 0.40,
      margin_confidence: 0.78,
      is_uncertain_flagged: false,
      applied_context: {
        dynamic_theta_blur: 0.45,
        dynamic_theta_block: 0.80
      },
      explainability: {
        gradcam_object_key: 'gradcam-heatmaps/seed/seed-pasta-gradcam.jpg'
      }
    },
    sync_version: 1,
    created_at: minsAgo(25),
    updated_at: minsAgo(25)
  },

  // ── Room 2: Direct hai <-> tam ──────────────────────────────────────────────
  {
    _id: '44444444-4444-4444-8444-000000000005',
    room_id: '22222222-2222-4222-8222-000000000002',
    sender_id: '11111111-1111-4111-8111-000000000004', // tam
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Hải ơi, phần upload ảnh xong mình đẩy lên nhánh feat/tam-vision rồi tạo PR vào dev nha?',
    extracted_links: [],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: minsAgo(80),
    updated_at: minsAgo(80)
  },
  {
    _id: '44444444-4444-4444-8444-000000000006',
    room_id: '22222222-2222-4222-8222-000000000002',
    sender_id: '11111111-1111-4111-8111-000000000003', // hai
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Đúng rồi Tâm, nhớ chia commit nhỏ để mình dễ review nha.',
    extracted_links: [],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: minsAgo(75),
    updated_at: minsAgo(75)
  },

  // ── Room 3: Direct hai <-> kid_demo ─────────────────────────────────────────
  {
    _id: '44444444-4444-4444-8444-000000000007',
    room_id: '22222222-2222-4222-8222-000000000003',
    sender_id: '11111111-1111-4111-8111-000000000006', // kid_demo
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Anh Hải ơi, sao em không tắt được khiên bảo vệ trong cài đặt vậy?',
    extracted_links: [],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: minsAgo(45),
    updated_at: minsAgo(45)
  },
  {
    _id: '44444444-4444-4444-8444-000000000008',
    room_id: '22222222-2222-4222-8222-000000000003',
    sender_id: '11111111-1111-4111-8111-000000000003', // hai
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Tài khoản dưới 18 tuổi được khóa chế độ bảo vệ nghiêm ngặt mặc định để đảm bảo an toàn đó Bảo.',
    extracted_links: [],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: minsAgo(42),
    updated_at: minsAgo(42)
  }
];

seedDocs.forEach((doc) => {
  messages.updateOne({ _id: doc._id }, { $setOnInsert: doc }, { upsert: true });
});

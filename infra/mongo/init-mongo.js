// ==============================================================================
// AegisChat v2.1 — MongoDB 8 Initialization Script
// Creates app user, chat_messages collection, 3 required indexes, and seed texts.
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

// Idempotent sample TEXT messages in Team KTPM-02
const now = new Date();
const seedDocs = [
  {
    _id: '44444444-4444-4444-8444-000000000001',
    room_id: '22222222-2222-4222-8222-000000000001',
    sender_id: '11111111-1111-4111-8111-000000000004',
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Chào cả nhóm, mình đã khởi tạo xong hạ tầng AegisChat rồi nhé!',
    extracted_links: [],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: new Date(now.getTime() - 120000),
    updated_at: new Date(now.getTime() - 120000)
  },
  {
    _id: '44444444-4444-4444-8444-000000000002',
    room_id: '22222222-2222-4222-8222-000000000001',
    sender_id: '11111111-1111-4111-8111-000000000003',
    message_type: 'TEXT',
    moderation_status: 'SAFE',
    text_content: 'Ok Tâm, tài liệu thiết kế mình để ở https://github.com/team-ktpm02/aegischat nha.',
    extracted_links: ['https://github.com/team-ktpm02/aegischat'],
    media_payload: null,
    ai_metadata: null,
    sync_version: 1,
    created_at: new Date(now.getTime() - 60000),
    updated_at: new Date(now.getTime() - 60000)
  }
];

seedDocs.forEach((doc) => {
  messages.updateOne({ _id: doc._id }, { $setOnInsert: doc }, { upsert: true });
});

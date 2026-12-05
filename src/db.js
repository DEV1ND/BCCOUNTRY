const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "../data/nexus.sqlite");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS dashboard_sessions (
 session_id TEXT PRIMARY KEY, user_json TEXT NOT NULL, guilds_json TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dashboard_sessions_expiry ON dashboard_sessions(expires_at);
CREATE TABLE IF NOT EXISTS dashboard_users (
 user_id TEXT PRIMARY KEY, username TEXT NOT NULL, global_name TEXT, avatar TEXT,
 email TEXT, email_verified INTEGER NOT NULL DEFAULT 0,
 first_login INTEGER NOT NULL, last_login INTEGER NOT NULL, login_count INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS admin_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id TEXT NOT NULL, action TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS config (
 guild_id TEXT PRIMARY KEY, welcome_channel TEXT, log_channel TEXT,
 suggestion_channel TEXT, ticket_category TEXT, welcome_text TEXT DEFAULT '환영합니다 {user}님!',
 automod_enabled INTEGER NOT NULL DEFAULT 0, welcome_role TEXT
);
CREATE TABLE IF NOT EXISTS users (
 guild_id TEXT NOT NULL, user_id TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0,
 coins INTEGER NOT NULL DEFAULT 0, last_daily INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(guild_id,user_id)
);
CREATE TABLE IF NOT EXISTS warnings (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
 moderator_id TEXT NOT NULL, reason TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
 channel_id TEXT PRIMARY KEY, guild_id TEXT NOT NULL, owner_id TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'open', created_at INTEGER NOT NULL
);
`);

function addColumn(sql){try{db.exec(sql);}catch(e){if(!String(e.message).includes("duplicate column"))throw e;}}
addColumn("ALTER TABLE config ADD COLUMN automod_enabled INTEGER NOT NULL DEFAULT 0");
addColumn("ALTER TABLE config ADD COLUMN welcome_role TEXT");
addColumn("ALTER TABLE config ADD COLUMN verification_channel TEXT");
addColumn("ALTER TABLE config ADD COLUMN verified_role TEXT");
addColumn("ALTER TABLE config ADD COLUMN pending_role TEXT");
db.exec(`
CREATE TABLE IF NOT EXISTS suggestions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, user_id TEXT NOT NULL,
 channel_id TEXT NOT NULL, message_id TEXT, content TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS inventory (
 guild_id TEXT NOT NULL, user_id TEXT NOT NULL, item TEXT NOT NULL,
 quantity INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(guild_id,user_id,item)
);
CREATE TABLE IF NOT EXISTS level_roles (
 guild_id TEXT NOT NULL, level INTEGER NOT NULL, role_id TEXT NOT NULL,
 PRIMARY KEY(guild_id,level)
);
CREATE TABLE IF NOT EXISTS polls (
 id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL,
 creator_id TEXT NOT NULL, message_id TEXT, question TEXT NOT NULL, options_json TEXT NOT NULL,
 ends_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS poll_votes (
 poll_id INTEGER NOT NULL, user_id TEXT NOT NULL, option_index INTEGER NOT NULL, updated_at INTEGER NOT NULL,
 PRIMARY KEY(poll_id,user_id), FOREIGN KEY(poll_id) REFERENCES polls(id) ON DELETE CASCADE
);
`);
addColumn("ALTER TABLE polls ADD COLUMN status TEXT NOT NULL DEFAULT 'open'");
addColumn("ALTER TABLE tickets ADD COLUMN assigned_to TEXT");
addColumn("ALTER TABLE tickets ADD COLUMN ticket_type TEXT");
db.exec(`
CREATE TABLE IF NOT EXISTS ticket_panels (
 guild_id TEXT PRIMARY KEY, panel_channel_id TEXT NOT NULL, category_id TEXT,
 staff_role_id TEXT, title TEXT NOT NULL, description TEXT NOT NULL,
 types_json TEXT NOT NULL DEFAULT '["일반 문의","신고","제휴","기타"]', created_at INTEGER NOT NULL
);
`);
addColumn("ALTER TABLE ticket_panels ADD COLUMN types_json TEXT NOT NULL DEFAULT '[\"일반 문의\",\"신고\",\"제휴\",\"기타\"]'");
const ensureUser = db.prepare("INSERT OR IGNORE INTO users(guild_id,user_id) VALUES(?,?)");
const getUser = db.prepare("SELECT * FROM users WHERE guild_id=? AND user_id=?");
module.exports = {db,ensureUser,getUser};

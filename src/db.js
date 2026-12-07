const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");

const DB_PATH = process.env.DB_PATH || path.join(__dirname, "../data/nexus.sqlite");
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const local = new Database(DB_PATH);
local.pragma("journal_mode = WAL");
local.exec(`
CREATE TABLE IF NOT EXISTS dashboard_sessions (session_id TEXT PRIMARY KEY,user_json TEXT NOT NULL,guilds_json TEXT NOT NULL,expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_dashboard_sessions_expiry ON dashboard_sessions(expires_at);
CREATE TABLE IF NOT EXISTS dashboard_users (user_id TEXT PRIMARY KEY,username TEXT NOT NULL,global_name TEXT,avatar TEXT,email TEXT,email_verified INTEGER NOT NULL DEFAULT 0,first_login INTEGER NOT NULL,last_login INTEGER NOT NULL,login_count INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT,admin_id TEXT NOT NULL,action TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS config (guild_id TEXT PRIMARY KEY,welcome_channel TEXT,log_channel TEXT,suggestion_channel TEXT,ticket_category TEXT,welcome_text TEXT DEFAULT '환영합니다 {user}님!',automod_enabled INTEGER NOT NULL DEFAULT 0,welcome_role TEXT,verification_channel TEXT,verified_role TEXT,pending_role TEXT);
CREATE TABLE IF NOT EXISTS users (guild_id TEXT NOT NULL,user_id TEXT NOT NULL,xp INTEGER NOT NULL DEFAULT 0,coins INTEGER NOT NULL DEFAULT 0,last_daily INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,user_id));
CREATE TABLE IF NOT EXISTS attendance (guild_id TEXT NOT NULL,user_id TEXT NOT NULL,last_day TEXT NOT NULL,streak INTEGER NOT NULL DEFAULT 0,total INTEGER NOT NULL DEFAULT 0,tickets INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,user_id));
CREATE TABLE IF NOT EXISTS warnings (id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id TEXT NOT NULL,user_id TEXT NOT NULL,moderator_id TEXT NOT NULL,reason TEXT NOT NULL,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tickets (channel_id TEXT PRIMARY KEY,guild_id TEXT NOT NULL,owner_id TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created_at INTEGER NOT NULL,assigned_to TEXT,ticket_type TEXT);
CREATE TABLE IF NOT EXISTS suggestions (id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id TEXT NOT NULL,user_id TEXT NOT NULL,channel_id TEXT NOT NULL,message_id TEXT,content TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS inventory (guild_id TEXT NOT NULL,user_id TEXT NOT NULL,item TEXT NOT NULL,quantity INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,user_id,item));
CREATE TABLE IF NOT EXISTS level_roles (guild_id TEXT NOT NULL,level INTEGER NOT NULL,role_id TEXT NOT NULL,PRIMARY KEY(guild_id,level));
CREATE TABLE IF NOT EXISTS polls (id INTEGER PRIMARY KEY AUTOINCREMENT,guild_id TEXT NOT NULL,channel_id TEXT NOT NULL,creator_id TEXT NOT NULL,message_id TEXT,question TEXT NOT NULL,options_json TEXT NOT NULL,ends_at INTEGER NOT NULL,created_at INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'open');
CREATE TABLE IF NOT EXISTS poll_votes (poll_id INTEGER NOT NULL,user_id TEXT NOT NULL,option_index INTEGER NOT NULL,updated_at INTEGER NOT NULL,PRIMARY KEY(poll_id,user_id),FOREIGN KEY(poll_id) REFERENCES polls(id) ON DELETE CASCADE);
CREATE TABLE IF NOT EXISTS ticket_panels (guild_id TEXT PRIMARY KEY,panel_channel_id TEXT NOT NULL,category_id TEXT,staff_role_id TEXT,title TEXT NOT NULL,description TEXT NOT NULL,types_json TEXT NOT NULL DEFAULT '["일반 문의","신고","제휴","기타"]',created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS dm_consents (guild_id TEXT NOT NULL,user_id TEXT NOT NULL,opted_at INTEGER NOT NULL,PRIMARY KEY(guild_id,user_id));
`);
function addColumn(sql) { try { local.exec(sql); } catch (e) { if (!String(e.message).includes("duplicate column")) throw e; } }
addColumn("ALTER TABLE config ADD COLUMN verification_channel TEXT");
addColumn("ALTER TABLE config ADD COLUMN verified_role TEXT");
addColumn("ALTER TABLE config ADD COLUMN pending_role TEXT");
addColumn("ALTER TABLE tickets ADD COLUMN assigned_to TEXT");
addColumn("ALTER TABLE tickets ADD COLUMN ticket_type TEXT");
addColumn("ALTER TABLE polls ADD COLUMN status TEXT NOT NULL DEFAULT 'open'");

const API_URL = process.env.DB_API_URL;
const API_TOKEN = process.env.DB_API_TOKEN;
const TABLES = ["dashboard_sessions","dashboard_users","admin_audit","config","users","warnings","tickets","suggestions","inventory","level_roles","polls","poll_votes","ticket_panels","dm_consents","attendance"];
let readyForWrites = false;
let transactionBuffer = null;
let writeQueue = Promise.resolve();

async function d1(payload) {
  if (!API_URL || !API_TOKEN) throw new Error("DB_API_URL / DB_API_TOKEN 환경변수가 필요합니다.");
  let lastError;
  for (let attempt=0; attempt<3; attempt++) {
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + API_TOKEN },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20000)
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || data.error || "D1 API 요청 실패: " + response.status);
      return data.result;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
    }
  }
  throw lastError;
}
function enqueue(statements) {
  if (!readyForWrites || !API_URL || !statements.length) return;
  const chunks = [];
  for (let i=0; i<statements.length; i+=100) chunks.push(statements.slice(i,i+100));
  for (const chunk of chunks) {
    writeQueue = writeQueue.then(() => d1({ mode: "batch", statements: chunk }))
      .catch(error => console.error("Cloudflare D1 저장 실패:", error.message));
  }
}
async function initializeD1() {
  if (!API_URL || !API_TOKEN) {
    console.warn("Cloudflare D1 연결 환경변수가 없어 로컬 SQLite 모드로 실행합니다.");
    readyForWrites = true;
    return;
  }
  await d1({ mode: "batch", statements: [{ sql: "CREATE TABLE IF NOT EXISTS dm_consents (guild_id TEXT NOT NULL,user_id TEXT NOT NULL,opted_at INTEGER NOT NULL,PRIMARY KEY(guild_id,user_id))" },{ sql: "CREATE TABLE IF NOT EXISTS attendance (guild_id TEXT NOT NULL,user_id TEXT NOT NULL,last_day TEXT NOT NULL,streak INTEGER NOT NULL DEFAULT 0,total INTEGER NOT NULL DEFAULT 0,tickets INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(guild_id,user_id))" }] });
  const remoteRows = {};
  let remoteCount = 0;
  for (const table of TABLES) {
    const result = await d1({ mode: "all", sql: 'SELECT * FROM "' + table + '"' });
    remoteRows[table] = result?.results || [];
    remoteCount += remoteRows[table].length;
  }
  if (remoteCount === 0) {
    // First migration: preserve data from the previous local SQLite database.
    const seed = [];
    for (const table of TABLES) {
      const rows = local.prepare('SELECT * FROM "' + table + '"').all();
      if (!rows.length) continue;
      for (const row of rows) {
        const columns = Object.keys(row);
        seed.push({
          sql: 'INSERT OR REPLACE INTO "' + table + '" (' + columns.map(c => '"' + c + '"').join(",") + ') VALUES (' + columns.map(() => "?").join(",") + ')',
          params: columns.map(c => row[c])
        });
      }
    }
    for (let i=0; i<seed.length; i+=100) await d1({ mode: "batch", statements: seed.slice(i,i+100) });
    console.log("Cloudflare D1 초기 이전 완료:", seed.length, "개 행");
  } else {
    // D1 is authoritative after the first successful migration.
    for (const table of TABLES) {
      local.prepare('DELETE FROM "' + table + '"').run();
      const rows = remoteRows[table];
      if (!rows.length) continue;
      const columns = Object.keys(rows[0]);
      const insert = local.prepare('INSERT OR REPLACE INTO "' + table + '" (' + columns.map(c => '"' + c + '"').join(",") + ') VALUES (' + columns.map(() => "?").join(",") + ')');
      const restore = local.transaction(() => { for (const row of rows) insert.run(...columns.map(c => row[c])); });
      restore();
    }
    console.log("Cloudflare D1 데이터 복원 완료:", remoteCount, "개 행");
  }
  readyForWrites = true;
}
const ready = process.env.SKIP_D1_INIT === "1" ? Promise.resolve() : initializeD1();

const db = {
  prepare(sql) {
    const statement = local.prepare(sql);
    return {
      get: (...params) => statement.get(...params),
      all: (...params) => statement.all(...params),
      run: (...params) => {
        const result = statement.run(...params);
        const operation = { sql, params };
        if (transactionBuffer) transactionBuffer.push(operation);
        else enqueue([operation]);
        return result;
      }
    };
  },
  transaction(fn) {
    const transaction = local.transaction((...args) => fn(...args));
    return (...args) => {
      const previous = transactionBuffer;
      const operations = [];
      transactionBuffer = operations;
      try {
        const result = transaction(...args);
        transactionBuffer = previous;
        if (previous) previous.push(...operations);
        else enqueue(operations);
        return result;
      } catch (error) {
        transactionBuffer = previous;
        throw error;
      }
    };
  },
  pragma: (...args) => local.pragma(...args),
  exec: (...args) => local.exec(...args),
  flush: async () => { await writeQueue; }
};

const ensureUser = db.prepare("INSERT OR IGNORE INTO users(guild_id,user_id) VALUES(?,?)");
const getUser = db.prepare("SELECT * FROM users WHERE guild_id=? AND user_id=?");
module.exports = { db, ensureUser, getUser, ready };

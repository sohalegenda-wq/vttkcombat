import { Env, getUser, tg } from "./auth";
import { SEED } from "./fighters";
import { awardClubWin, handleFeatures } from "./features";
import { ensureExtraSchema, handleExtra, resolveSponsorForBout } from "./extra";
export { FightRoom } from "./room";

const json = (d: unknown, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { "content-type": "application/json" } });
const bad = (m: string, s = 400) => json({ error: m }, s);
const today = () => new Date().toISOString().slice(0, 10);

const SHOP: Record<string, [string, number][]> = {
  car: [["Приора", 45000], ["Chungan", 70000], ["BMW", 150000], ["Mercedes", 400000]],
  home: [["Квартира", 20000], ["Дом", 45000], ["Особняк", 130000], ["Вилла", 350000]],
  acc: [["Сумка", 20000], ["Очки", 45000], ["Цепь", 90000], ["Часы", 200000]]
};
const QUESTS: [string, string, number][] = [
  ["spar", "Проведи 1 спарринг", 500],
  ["hall", "Зайди в зал славы", 200],
  ["grap", "Проведи 1 схватку", 500]
];

async function ensureSchema(db: D1Database, admins: string): Promise<void> {
const ready = await db.prepare("SELECT version FROM app_schema_meta WHERE version=9").first<any>().catch(() => null);
if (ready) return;
const previous = await db.prepare("SELECT version FROM app_schema_meta WHERE version=1 AND NOT EXISTS (SELECT 1 FROM app_schema_meta WHERE version=2)").first<any>().catch(() => null);
if (previous) {
  await db.prepare("DROP TRIGGER IF EXISTS club_member_limit").run();
  await db.prepare("CREATE TRIGGER club_member_limit BEFORE INSERT ON club_members WHEN (SELECT COUNT(*) FROM club_members WHERE club_id=NEW.club_id)>=5 BEGIN SELECT RAISE(ABORT,'В клубе максимум пять бойцов'); END").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS journalism_reactions (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, username TEXT NOT NULL, fighter_id INTEGER NOT NULL, reaction TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), UNIQUE(post_id,username))").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_journal_reactions_post ON journalism_reactions(post_id)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS journalism_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, username TEXT NOT NULL, fighter_id INTEGER NOT NULL, text TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_journal_comments_post ON journalism_comments(post_id,id)").run();
  await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES (2)").run();
  return;
}
const previousV6 = await db.prepare("SELECT version FROM app_schema_meta WHERE version=6 AND NOT EXISTS (SELECT 1 FROM app_schema_meta WHERE version=7)").first<any>().catch(() => null);
if (previousV6) {
  await db.prepare("CREATE TABLE IF NOT EXISTS holiday_reward_inventory (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, reward TEXT NOT NULL, amount INTEGER NOT NULL DEFAULT 1, used INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS holiday_skill_bonuses (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, skill TEXT NOT NULL, amount INTEGER NOT NULL, scope TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS holiday_message_permissions (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, channel TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'available', message TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
  await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES (7)").run();
  return;
}
const previousV8 = await db.prepare("SELECT version FROM app_schema_meta WHERE version=8").first<any>().catch(() => null);
if (previousV8) {
  await db.prepare("CREATE TABLE IF NOT EXISTS admin_skill_changes (fighter_id INTEGER NOT NULL, skill TEXT NOT NULL CHECK(skill IN ('strike','defence','grap','stam')), original_value INTEGER NOT NULL, current_value INTEGER NOT NULL, modified_by TEXT NOT NULL, updated_at TEXT DEFAULT (datetime('now')), PRIMARY KEY(fighter_id,skill))").run();
  await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES (9)").run();
  return;
}
const previousV7 = await db.prepare("SELECT version FROM app_schema_meta WHERE version=7").first<any>().catch(() => null);
if (previousV7) {
  await db.prepare("CREATE TABLE IF NOT EXISTS camp_ai_participants (bout_id INTEGER NOT NULL, fighter_id INTEGER NOT NULL, selected_by TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), PRIMARY KEY(bout_id,fighter_id))").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_camp_ai_participants_fighter ON camp_ai_participants(fighter_id,bout_id)").run();
  await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES (8)").run();
  return;
}
const previousV5 = await db.prepare("SELECT version FROM app_schema_meta WHERE version=5").first<any>().catch(() => null);
if (previousV5) {
  try { await db.prepare("ALTER TABLE press_conference_messages ADD COLUMN target_fighter_id INTEGER").run(); } catch {}
  try { await db.prepare("ALTER TABLE press_conference_messages ADD COLUMN reply_to_id INTEGER").run(); } catch {}
  await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES (6)").run();
  return;
}
const previousV4 = await db.prepare("SELECT version FROM app_schema_meta WHERE version=4").first<any>().catch(() => null);
if (previousV4) {
  await db.prepare("CREATE TABLE IF NOT EXISTS camp_ai_templates (id INTEGER PRIMARY KEY CHECK(id=1), template TEXT NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT DEFAULT (datetime('now')))").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS camp_ai_reviews (id INTEGER PRIMARY KEY AUTOINCREMENT, fighter_id INTEGER NOT NULL, bout_id INTEGER NOT NULL, username TEXT NOT NULL, tactic TEXT NOT NULL, plan TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), UNIQUE(fighter_id,bout_id))").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS holiday_event (id INTEGER PRIMARY KEY CHECK(id=1), starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS holiday_progress (username TEXT PRIMARY KEY, points INTEGER NOT NULL DEFAULT 0, claimed TEXT NOT NULL DEFAULT '[]', updated_at TEXT DEFAULT (datetime('now')))").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS daily_task_progress (username TEXT NOT NULL, day TEXT NOT NULL, task TEXT NOT NULL, completed INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')), PRIMARY KEY(username,day,task))").run();
  await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES (5)").run();
  return;
}
const previousV3 = await db.prepare("SELECT version FROM app_schema_meta WHERE version=3").first<any>().catch(() => null);
if (previousV3) {
  await db.prepare("CREATE TABLE IF NOT EXISTS app_runtime_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT DEFAULT (datetime('now')))").run();
  await db.prepare("INSERT OR IGNORE INTO app_runtime_settings(key,value) VALUES ('maintenance','0')").run();
  await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES (4)").run();
  return;
}
const previousV2 = await db.prepare("SELECT version FROM app_schema_meta WHERE version=2").first<any>().catch(() => null);
if (previousV2) {
  await db.prepare("CREATE TABLE IF NOT EXISTS prediction_settings (bout_id INTEGER PRIMARY KEY, odds_a REAL NOT NULL DEFAULT 2.00, odds_b REAL NOT NULL DEFAULT 2.00, status TEXT NOT NULL DEFAULT 'closed', updated_at TEXT DEFAULT (datetime('now')))").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS prediction_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, bout_id INTEGER NOT NULL, username TEXT NOT NULL, fighter_id INTEGER NOT NULL, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')), UNIQUE(bout_id,username))").run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_prediction_entries_bout ON prediction_entries(bout_id)").run();
  await db.prepare("CREATE TABLE IF NOT EXISTS prediction_scores (username TEXT PRIMARY KEY, points INTEGER NOT NULL DEFAULT 0, correct_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))").run();
  await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES (3)").run();
  return;
}

await db.prepare("CREATE TABLE IF NOT EXISTS weight_categories (key TEXT PRIMARY KEY, title TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("INSERT OR IGNORE INTO weight_categories(key,title) VALUES ('light','Лёгкий вес'),('middle','Средний вес'),('heavy','Тяжёлый вес')").run();
await db.prepare("CREATE TABLE IF NOT EXISTS fighter_take_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, fighter_name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS category_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, fighter_id INTEGER NOT NULL, from_div TEXT NOT NULL, to_div TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS fighter_camp_plans (fighter_id INTEGER PRIMARY KEY, bout_id INTEGER NOT NULL, plan TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'planned', result TEXT, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))").run();
for (const sql of ["ALTER TABLE bouts ADD COLUMN weighin_status TEXT","ALTER TABLE bouts ADD COLUMN weighin_a TEXT","ALTER TABLE bouts ADD COLUMN weighin_b TEXT","ALTER TABLE bouts ADD COLUMN purse INTEGER NOT NULL DEFAULT 20000","ALTER TABLE fighters ADD COLUMN bmf_champion INTEGER NOT NULL DEFAULT 0","ALTER TABLE fighter_camp_plans ADD COLUMN progress TEXT","ALTER TABLE injuries ADD COLUMN automatic INTEGER NOT NULL DEFAULT 0","ALTER TABLE injuries ADD COLUMN automatic_bout_id INTEGER"]) { try { await db.prepare(sql).run(); } catch {} }
await db.prepare("CREATE TABLE IF NOT EXISTS training_sessions (fighter_id INTEGER PRIMARY KEY, bout_id INTEGER NOT NULL, skill TEXT NOT NULL, attempts INTEGER DEFAULT 0, failures INTEGER DEFAULT 0, completed INTEGER DEFAULT 0, tries INTEGER DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS p4p_ranking (position INTEGER PRIMARY KEY CHECK(position BETWEEN 1 AND 15), fighter_id INTEGER NOT NULL UNIQUE, created_by TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS admin_roles (username TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('owner','chief_admin','admin','moderator')), created_by TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT, details TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS broadcasts (id INTEGER PRIMARY KEY AUTOINCREMENT, bout_id INTEGER NOT NULL UNIQUE, scheduled_at TEXT NOT NULL, rounds INTEGER NOT NULL DEFAULT 3, is_title INTEGER NOT NULL DEFAULT 0, tournament TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'scheduled', created_by TEXT, started_at TEXT, finished_at TEXT, winner_id INTEGER, method TEXT, finish_round INTEGER, finish_minute TEXT, created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS broadcast_rounds (id INTEGER PRIMARY KEY AUTOINCREMENT, broadcast_id INTEGER NOT NULL, round_number INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active', started_at TEXT, ended_at TEXT, elapsed_seconds INTEGER NOT NULL DEFAULT 0, timer_started_at TEXT, timer_running INTEGER NOT NULL DEFAULT 1, UNIQUE(broadcast_id,round_number))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS broadcast_events (id INTEGER PRIMARY KEY AUTOINCREMENT, broadcast_id INTEGER NOT NULL, round_number INTEGER NOT NULL, elapsed_seconds INTEGER NOT NULL DEFAULT 0, description TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS broadcast_stats (id INTEGER PRIMARY KEY AUTOINCREMENT, broadcast_id INTEGER NOT NULL, fighter_id INTEGER NOT NULL, strikes_success INTEGER NOT NULL DEFAULT 0, strikes_total INTEGER NOT NULL DEFAULT 0, sig_success INTEGER NOT NULL DEFAULT 0, sig_total INTEGER NOT NULL DEFAULT 0, control_seconds INTEGER NOT NULL DEFAULT 0, takedowns INTEGER NOT NULL DEFAULT 0, knockdowns INTEGER NOT NULL DEFAULT 0, submission_attempts INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT (datetime('now')), UNIQUE(broadcast_id,fighter_id))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS clubs (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE, owner_username TEXT NOT NULL, points INTEGER NOT NULL DEFAULT 0, created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS clubs_name_nocase ON clubs(name COLLATE NOCASE)").run();
await db.prepare("CREATE TABLE IF NOT EXISTS club_members (fighter_id INTEGER PRIMARY KEY, club_id INTEGER NOT NULL, username TEXT NOT NULL UNIQUE, role TEXT NOT NULL DEFAULT 'member', joined_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS club_requests (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, fighter_id INTEGER NOT NULL, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS club_invites (id INTEGER PRIMARY KEY AUTOINCREMENT, club_id INTEGER NOT NULL, from_username TEXT NOT NULL, to_username TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT DEFAULT (datetime('now')), UNIQUE(club_id,to_username,status))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS club_point_awards (bout_id INTEGER NOT NULL, fighter_id INTEGER NOT NULL, club_id INTEGER NOT NULL, points INTEGER NOT NULL DEFAULT 2, created_at TEXT DEFAULT (datetime('now')), PRIMARY KEY(bout_id,fighter_id))").run();
await db.prepare("CREATE TRIGGER IF NOT EXISTS club_points_after_award AFTER INSERT ON club_point_awards BEGIN UPDATE clubs SET points=points+NEW.points WHERE id=NEW.club_id; END").run();
await db.prepare("DROP TRIGGER IF EXISTS club_member_limit").run();
await db.prepare("CREATE TRIGGER club_member_limit BEFORE INSERT ON club_members WHEN (SELECT COUNT(*) FROM club_members WHERE club_id=NEW.club_id)>=5 BEGIN SELECT RAISE(ABORT,'В клубе максимум пять бойцов'); END").run();
await db.prepare("CREATE TABLE IF NOT EXISTS bout_seconds (bout_id INTEGER NOT NULL, fighter_id INTEGER NOT NULL, second_key TEXT NOT NULL, username TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), PRIMARY KEY(bout_id,fighter_id))").run();
await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS bout_seconds_unique_choice ON bout_seconds(bout_id,second_key)").run();
await db.prepare("CREATE TABLE IF NOT EXISTS journalism_posts (id INTEGER PRIMARY KEY AUTOINCREMENT, section TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL, image_url TEXT, author TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS journalism_reactions (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, username TEXT NOT NULL, fighter_id INTEGER NOT NULL, reaction TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), UNIQUE(post_id,username))").run();
await db.prepare("CREATE INDEX IF NOT EXISTS idx_journal_reactions_post ON journalism_reactions(post_id)").run();
await db.prepare("CREATE TABLE IF NOT EXISTS journalism_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, username TEXT NOT NULL, fighter_id INTEGER NOT NULL, text TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE INDEX IF NOT EXISTS idx_journal_comments_post ON journalism_comments(post_id,id)").run();
await db.prepare("CREATE TABLE IF NOT EXISTS press_conferences (id INTEGER PRIMARY KEY AUTOINCREMENT, broadcast_id INTEGER NOT NULL, scheduled_at TEXT, status TEXT NOT NULL DEFAULT 'scheduled', created_by TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), opened_at TEXT, closed_at TEXT)").run();
await db.prepare("CREATE TABLE IF NOT EXISTS press_conference_fighters (conference_id INTEGER NOT NULL, fighter_id INTEGER NOT NULL, PRIMARY KEY(conference_id,fighter_id))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS press_conference_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, conference_id INTEGER NOT NULL, username TEXT NOT NULL, fighter_id INTEGER, kind TEXT NOT NULL, text TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE INDEX IF NOT EXISTS idx_fighters_div_rank ON fighters(div,rank,unranked,champion)").run();
await db.prepare("CREATE TABLE IF NOT EXISTS prediction_settings (bout_id INTEGER PRIMARY KEY, odds_a REAL NOT NULL DEFAULT 2.00, odds_b REAL NOT NULL DEFAULT 2.00, status TEXT NOT NULL DEFAULT 'closed', updated_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("CREATE TABLE IF NOT EXISTS prediction_entries (id INTEGER PRIMARY KEY AUTOINCREMENT, bout_id INTEGER NOT NULL, username TEXT NOT NULL, fighter_id INTEGER NOT NULL, created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now')), UNIQUE(bout_id,username))").run();
await db.prepare("CREATE INDEX IF NOT EXISTS idx_prediction_entries_bout ON prediction_entries(bout_id)").run();
await db.prepare("CREATE TABLE IF NOT EXISTS prediction_scores (username TEXT PRIMARY KEY, points INTEGER NOT NULL DEFAULT 0, correct_count INTEGER NOT NULL DEFAULT 0, updated_at TEXT DEFAULT (datetime('now')))").run();
const configured = admins.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
const adminCount = Number((await db.prepare("SELECT COUNT(*) AS n FROM admin_roles").first<any>())?.n || 0);
if (adminCount === 0 && configured.length) {
  await db.prepare("INSERT OR IGNORE INTO admin_roles (username,role,created_by) VALUES (?1,'owner','system')").bind(configured[0]).run();
  for (const name of configured.slice(1)) await db.prepare("INSERT OR IGNORE INTO admin_roles (username,role,created_by) VALUES (?1,'admin','system')").bind(name).run();
}
await db.prepare("CREATE TABLE IF NOT EXISTS app_runtime_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT DEFAULT (datetime('now')))").run();
await db.prepare("INSERT OR IGNORE INTO app_runtime_settings(key,value) VALUES ('maintenance','0')").run();
await db.prepare("CREATE TABLE IF NOT EXISTS app_schema_meta (version INTEGER PRIMARY KEY, applied_at TEXT DEFAULT (datetime('now')))" ).run();
await db.prepare("INSERT OR IGNORE INTO app_schema_meta(version) VALUES (4)").run();
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;

    // WebSocket боёв уходит в Durable Object
    if (path.startsWith("/ws/")) {
      const u = await getUser(req, env) ?? { username: url.searchParams.get("u") || "" };
      if (!u.username) return bad("auth", 401);
      await ensureSchema(env.DB, env.ADMINS);
      const role = await env.DB.prepare("SELECT role FROM admin_roles WHERE username=?").bind(u.username).first<any>();
      const isAdmin = ["owner","chief_admin","admin"].includes(role?.role);
      const maintenance = await env.DB.prepare("SELECT value FROM app_runtime_settings WHERE key='maintenance'").first<any>();
      if (maintenance?.value === "1" && !isAdmin) return bad("Бот на технических работах", 503);
      const id = env.ROOM.idFromName("global");
      return env.ROOM.get(id).fetch(req);
    }
    if (!path.startsWith("/api/")) return env.ASSETS.fetch(req);

    // вебхук бота: подтверждение приглашений кнопками
    if (path === "/api/tg/webhook") { await onWebhook(req, env); return json({ ok: true }); }

    if (path === "/api/music/file" && req.method === "GET") {
      try {
        await ensureSchema(env.DB, env.ADMINS);
        const setting = await env.DB.prepare("SELECT value FROM app_runtime_settings WHERE key='music_metadata'").first<any>();
        const metadata = setting?.value ? JSON.parse(String(setting.value)) : null;
        if (!metadata?.key) return bad("Музыка ещё не загружена", 404);
        const object = await env.MUSIC.get(String(metadata.key));
        if (!object) return bad("Музыкальный файл не найден", 404);
        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set("Accept-Ranges", "bytes");
        headers.set("Cache-Control", "public, max-age=60");
        headers.set("ETag", object.httpEtag);
        if (!headers.has("Content-Type")) headers.set("Content-Type", metadata.type || "audio/mpeg");
        const range = req.headers.get("Range");
        if (range) {
          const match = /^bytes=(\d*)-(\d*)$/.exec(range);
          if (!match) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + object.size } });
          let start = match[1] ? Number(match[1]) : Math.max(0, object.size - Number(match[2] || 0));
          let end = match[1] ? (match[2] ? Number(match[2]) : object.size - 1) : object.size - 1;
          if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= object.size || end < start) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + object.size } });
          end = Math.min(end, object.size - 1);
          const length = end - start + 1;
          const partial = await env.MUSIC.get(String(metadata.key), { range: { offset: start, length } });
          if (!partial) return bad("Музыкальный файл не найден", 404);
          headers.set("Content-Range", "bytes " + start + "-" + end + "/" + object.size);
          headers.set("Content-Length", String(length));
          return new Response(partial.body, { status: 206, headers });
        }
        headers.set("Content-Length", String(object.size));
        return new Response(object.body, { headers });
      } catch (error: any) { return bad(error?.message || "Ошибка музыкального файла", 500); }
    }
    const me = await getUser(req, env);
    if (!me) return bad("Юзернейм недостоверный", 401);

    if (path.startsWith("/api/music/")) {
      try {
        await ensureSchema(env.DB, env.ADMINS);
        const roleRow = await env.DB.prepare("SELECT role FROM admin_roles WHERE username=?").bind(me.username).first<any>();
        const musicAdmin = ["owner","chief_admin","admin"].includes(roleRow?.role || "");
        const setting = await env.DB.prepare("SELECT value FROM app_runtime_settings WHERE key='music_metadata'").first<any>();
        const metadata = setting?.value ? JSON.parse(String(setting.value)) : null;
        if (path === "/api/music/state" && req.method === "GET") return json({ available: !!metadata, name: metadata?.name || "Музыка VTTK" });
        if (path === "/api/music/file" && req.method === "GET") {
          if (!metadata?.key) return bad("Музыка ещё не загружена", 404);
          const object = await env.MUSIC.get(String(metadata.key));
          if (!object) return bad("Музыкальный файл не найден", 404);
          const headers = new Headers();
          object.writeHttpMetadata(headers);
          headers.set("Accept-Ranges", "bytes");
          headers.set("Cache-Control", "public, max-age=60");
          headers.set("ETag", object.httpEtag);
          if (!headers.has("Content-Type")) headers.set("Content-Type", metadata.type || "audio/mpeg");
          const range = req.headers.get("Range");
          if (range) {
            const match = /^bytes=(\d*)-(\d*)$/.exec(range);
            if (!match) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + object.size } });
            let start = match[1] ? Number(match[1]) : Math.max(0, object.size - Number(match[2] || 0));
            let end = match[1] ? (match[2] ? Number(match[2]) : object.size - 1) : object.size - 1;
            if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= object.size || end < start) return new Response(null, { status: 416, headers: { "Content-Range": "bytes */" + object.size } });
            end = Math.min(end, object.size - 1);
            const length = end - start + 1;
            const partial = await env.MUSIC.get(String(metadata.key), { range: { offset: start, length } });
            if (!partial) return bad("Музыкальный файл не найден", 404);
            headers.set("Content-Range", "bytes " + start + "-" + end + "/" + object.size);
            headers.set("Content-Length", String(length));
            return new Response(partial.body, { status: 206, headers });
          }
          headers.set("Content-Length", String(object.size));
          return new Response(object.body, { headers });
        }
        if (path === "/api/music/upload" && req.method === "POST") {
          if (!musicAdmin) return bad("forbidden", 403);
          const contentType = (req.headers.get("Content-Type") || "").split(";")[0].toLowerCase();
          if (!["audio/mpeg","audio/mp4","audio/aac","audio/wav","audio/x-wav"].includes(contentType)) return bad("Поддерживаются MP3, M4A, AAC и WAV");
          const announced = Number(req.headers.get("Content-Length") || 0);
          if (announced > 25 * 1024 * 1024) return bad("Файл должен быть меньше 25 МБ");
          const bytes = await req.arrayBuffer();
          if (!bytes.byteLength || bytes.byteLength > 25 * 1024 * 1024) return bad("Файл пустой или превышает 25 МБ");
          const rawName = decodeURIComponent(req.headers.get("X-File-Name") || "music.mp3");
          const name = rawName.replaceAll("/", "_").replaceAll("\\", "_").replaceAll("\r", "_").replaceAll("\n", "_").slice(0, 120) || "music.mp3";
          const key = "vttk/music/current";
          await env.MUSIC.put(key, bytes, { httpMetadata: { contentType, cacheControl: "public, max-age=60" } });
          const next = JSON.stringify({ key, name, type: contentType, size: bytes.byteLength });
          await env.DB.prepare("INSERT INTO app_runtime_settings(key,value,updated_at) VALUES ('music_metadata',?,datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=datetime('now')").bind(next).run();
          return json({ ok: true, name, size: bytes.byteLength });
        }
        if (path === "/api/music/delete" && req.method === "POST") {
          if (!musicAdmin) return bad("forbidden", 403);
          if (metadata?.key) await env.MUSIC.delete(String(metadata.key));
          await env.DB.prepare("DELETE FROM app_runtime_settings WHERE key='music_metadata'").run();
          return json({ ok: true });
        }
        return bad("method_not_allowed", 405);
      } catch (error: any) { return bad(error?.message || "Ошибка музыкального плеера", 500); }
    }
    const db = env.DB;
    let role: string | null = null;
    let admin = false;
    const body = req.method === "POST" ? await req.json().catch(() => ({})) as any : {};
    const need = (cond: boolean) => { if (!cond) throw new Error("forbidden"); };

    try {

      await ensureSchema(db, env.ADMINS);
      await ensureExtraSchema(db);
      const roleRow = await db.prepare("SELECT role FROM admin_roles WHERE username=?").bind(me.username).first<any>();
      role = roleRow?.role || null;
      admin = role === "owner" || role === "chief_admin" || role === "admin";
      const maintenanceRow = await db.prepare("SELECT value FROM app_runtime_settings WHERE key='maintenance'").first<any>();
      const maintenance = maintenanceRow?.value === "1";
      if (maintenance && !admin && path !== "/api/state") return json({ error: "Бот на технических работах" }, 503);
      if (path === "/api/admin/maintenance" && req.method === "POST") {
        need(admin);
        const enabled = body.enabled === true;
        await db.prepare("INSERT INTO app_runtime_settings(key,value,updated_at) VALUES ('maintenance',?,datetime('now')) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=datetime('now')").bind(enabled ? "1" : "0").run();
        return json({ ok: true, maintenance: enabled });
      }
      const extraResponse = await handleExtra(path, env, me.username, admin, body);
      if (extraResponse) return extraResponse;
      const featureResponse = await handleFeatures(path, env, me.username, admin, body);
      if (featureResponse) return featureResponse;
      if (path === "/api/camp/template/delete") {
        need(admin);
        await db.prepare("DELETE FROM camp_ai_templates WHERE id=1").run();
        return json({ok:true});
      }
      if (path === "/api/holiday/state") {
        let event=await db.prepare("SELECT * FROM holiday_event WHERE id=1").first<any>();
        if (!event) {
          await db.prepare("INSERT INTO holiday_event(id,starts_at,ends_at,active) VALUES(1,datetime('now'),datetime('now','+20 days'),1)").run();
          event=await db.prepare("SELECT * FROM holiday_event WHERE id=1").first<any>();
        }
        if (Date.parse(String(event.ends_at).replace(" ","T")+"Z")<=Date.now()) {
          await db.prepare("UPDATE holiday_event SET active=0 WHERE id=1").run();
          event={...event,active:0};
        }
        const day=today();
        const rows=(await db.prepare("SELECT task,completed,claimed FROM daily_task_progress WHERE username=? AND day=?").bind(me.username,day).all()).results as any[];
        const categories=(await db.prepare("SELECT key,title FROM weight_categories ORDER BY rowid").all()).results as any[];
        const tasks=Object.fromEntries(rows.map(x=>[x.task,{completed:Number(x.completed),claimed:Number(x.claimed)}]));
        const progress=await db.prepare("SELECT points,claimed FROM holiday_progress WHERE username=?").bind(me.username).first<any>();
        return json({event,tasks,categories,points:Number(progress?.points||0),claimed:JSON.parse(progress?.claimed||"[]")});
      }
      if (path === "/api/holiday/task") {
        const task=String(body.task||"");
        const allowed=["spar","grap","hall","react"];
        let key=task;
        if (task.startsWith("roster:")) {
          const div=task.slice(7);
          if (!await db.prepare("SELECT 1 FROM weight_categories WHERE key=?").bind(div).first()) return bad("Неизвестная весовая категория");
        } else if (!allowed.includes(task)) return bad("Неизвестное задание");
        const day=today();
        const current=await db.prepare("SELECT completed FROM daily_task_progress WHERE username=? AND day=? AND task=?").bind(me.username,day,key).first<any>();
        const max=task==="spar"?3:1;
        const next=Math.min(max,Number(current?.completed||0)+1);
        await db.prepare("INSERT INTO daily_task_progress(username,day,task,completed) VALUES(?,?,?,?) ON CONFLICT(username,day,task) DO UPDATE SET completed=excluded.completed,updated_at=datetime('now')").bind(me.username,day,key,next).run();
        return json({ok:true,completed:next});
      }
      if (path === "/api/holiday/daily-claim") {
        const day=today();
        const categories=(await db.prepare("SELECT key FROM weight_categories").all()).results as any[];
        const rows=(await db.prepare("SELECT task,completed FROM daily_task_progress WHERE username=? AND day=?").bind(me.username,day).all()).results as any[];
        const done=new Map(rows.map((x:any)=>[x.task,Number(x.completed)]));
        if ((done.get("spar")||0)<3 || (done.get("grap")||0)<1 || (done.get("hall")||0)<1 || (done.get("react")||0)<1 || categories.some((c:any)=>(done.get("roster:"+c.key)||0)<1)) return bad("Сначала выполни все ежедневные задания");
        const claimed=await db.prepare("SELECT claimed FROM daily_task_progress WHERE username=? AND day=? AND task='daily_reward'").bind(me.username,day).first<any>();
        if (claimed?.claimed) return bad("Награда за сегодня уже получена");
        await db.batch([
          db.prepare("INSERT INTO holiday_progress(username,points) VALUES(?,7) ON CONFLICT(username) DO UPDATE SET points=points+7,updated_at=datetime('now')").bind(me.username),
          db.prepare("INSERT INTO daily_task_progress(username,day,task,completed,claimed) VALUES(?,?, 'daily_reward',1,1) ON CONFLICT(username,day,task) DO UPDATE SET claimed=1,updated_at=datetime('now')").bind(me.username,day)
        ]);
        return json({ok:true,added:7});
      }
      if (path === "/api/holiday/reward-claim") {
        const milestone=Number(body.milestone), skill=String(body.skill||"");
        const rewards=[5,15,30,40,50,60,70,80,90,100];
        if (!rewards.includes(milestone)) return bad("Награда не найдена");
        const p=await db.prepare("SELECT points,claimed FROM holiday_progress WHERE username=?").bind(me.username).first<any>();
        if (Number(p?.points||0)<milestone) return bad("Недостаточно очков события");
        const claimed=JSON.parse(p?.claimed||"[]");
        if (claimed.includes(milestone)) return bad("Эта награда уже получена");
        if ([30,100].includes(milestone) && !["strike","defence","grap","stam"].includes(skill)) return bad("Выбери навык");
        const user=await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(me.username).first<any>();
        const fighterId=Number(user?.fighter_id||0);
        const club= fighterId ? await db.prepare("SELECT club_id FROM club_members WHERE fighter_id=?").bind(fighterId).first<any>() : null;
        const next=[...claimed,milestone];
        const ops:any[]=[db.prepare("UPDATE holiday_progress SET claimed=?,updated_at=datetime('now') WHERE username=?").bind(JSON.stringify(next),me.username)];
        if (milestone===5) ops.push(db.prepare("UPDATE fighters SET balance=balance+1000 WHERE id=?").bind(fighterId));
        if (milestone===15) {
          const injury=await db.prepare("SELECT miss FROM injuries WHERE fighter_id=?").bind(fighterId).first<any>();
          if (injury && Number(injury.miss)>1) ops.push(db.prepare("UPDATE injuries SET miss=miss-1 WHERE fighter_id=?").bind(fighterId));
          else if (injury) ops.push(db.prepare("DELETE FROM injuries WHERE fighter_id=?").bind(fighterId));
          else ops.push(db.prepare("INSERT INTO holiday_reward_inventory(username,reward) VALUES(?,'injury_treatment_ticket')").bind(me.username));
        }
        if (milestone===30) {
          const fighter=await db.prepare("SELECT boost FROM fighters WHERE id=?").bind(fighterId).first<any>();
          if (fighter?.boost) return bad("Сначала заверши текущий временный бонус к навыку");
          const col=({strike:"strike",defence:"defence",grap:"grap",stam:"stam"} as any)[skill];
          ops.push(db.prepare(`UPDATE fighters SET ${col}=MIN(100,${col}+1),boost=? WHERE id=?`).bind(JSON.stringify({skill,amount:1,scope:"next_fight"}),fighterId));
        }
        if (milestone===40) ops.push(db.prepare("INSERT INTO holiday_reward_inventory(username,reward) VALUES(?,'extra_secondant')").bind(me.username));
        if (milestone===50 || milestone===90) {
          if (!club) return bad("Для клубных очков нужно состоять в клубе");
          ops.push(db.prepare("UPDATE clubs SET points=points+? WHERE id=?").bind(milestone===50?1:4,club.club_id));
        }
        if (milestone===60) ops.push(db.prepare("INSERT INTO holiday_reward_inventory(username,reward) VALUES(?,'extra_training')").bind(me.username));
        if (milestone===70) ops.push(db.prepare("UPDATE fighters SET balance=balance+50000 WHERE id=?").bind(fighterId));
        if (milestone===80) ops.push(db.prepare("INSERT INTO holiday_message_permissions(username,channel) VALUES(?,'Вызовы'),(?,'Беседа')").bind(me.username,me.username));
        if (milestone===100) {
          const col=({strike:"strike",defence:"defence",grap:"grap",stam:"stam"} as any)[skill];
          ops.push(db.prepare(`UPDATE fighters SET ${col}=MIN(100,${col}+3) WHERE id=?`).bind(fighterId));
        }
        await db.batch(ops);
        return json({ok:true,milestone});
      }
      switch (path) {
        case "/api/state": {
          if (maintenance && !admin) return json({ me: me.username, admin, role, maintenance });
          await db.prepare(
            "INSERT INTO users (username,tg_id) VALUES (?1,?2) ON CONFLICT(username) DO UPDATE SET tg_id=?2"
          ).bind(me.username, me.tgId).run();
          const user = await db.prepare("SELECT * FROM users WHERE username=?").bind(me.username).first();
          const bonus = await dailyBonus(env, user);
          const fighters = (await db.prepare(
            "SELECT f.*, i.type AS inj_type, i.severity AS inj_sev, i.miss AS inj_miss, i.price AS inj_price, i.automatic AS inj_automatic " +
            "FROM fighters f LEFT JOIN injuries i ON i.fighter_id=f.id ORDER BY f.div, f.rank"
          ).all()).results;
          const bouts = (await db.prepare("SELECT * FROM bouts ORDER BY page, id").all()).results;
          const predictionSettings = (await db.prepare("SELECT * FROM prediction_settings").all()).results;
          const myPredictions = (await db.prepare("SELECT * FROM prediction_entries WHERE username=?").bind(me.username).all()).results;
          const predictionScores = (await db.prepare("SELECT * FROM prediction_scores ORDER BY points DESC,correct_count DESC LIMIT 20").all()).results;
          const myPredictionScore = await db.prepare("SELECT * FROM prediction_scores WHERE username=?").bind(me.username).first<any>();
          const p4p = (await db.prepare("SELECT p.position, f.* FROM p4p_ranking p JOIN fighters f ON f.id=p.fighter_id ORDER BY p.position").all()).results;
          const categories = (await db.prepare("SELECT * FROM weight_categories ORDER BY rowid").all()).results;
          const myBout = user?.fighter_id ? await db.prepare("SELECT b.*, CASE WHEN b.a_id=? THEN fb.name ELSE fa.name END AS opponent_name, CASE WHEN b.a_id=? THEN fb.img ELSE fa.img END AS opponent_img FROM bouts b JOIN fighters fa ON fa.id=b.a_id JOIN fighters fb ON fb.id=b.b_id WHERE b.page=0 AND b.cancelled=0 AND b.winner_id IS NULL AND b.method IS NULL AND (b.a_id=? OR b.b_id=?) ORDER BY b.id DESC LIMIT 1").bind(user.fighter_id,user.fighter_id,user.fighter_id,user.fighter_id).first() : null;
          const campPlan = user?.fighter_id ? await db.prepare("SELECT * FROM fighter_camp_plans WHERE fighter_id=?").bind(user.fighter_id).first() : null;
          const campAiTemplate = admin ? await db.prepare("SELECT template FROM camp_ai_templates WHERE id=1").first<any>() : null;
          const adminSkillChanges = admin ? (await db.prepare("SELECT c.*,f.name AS fighter_name FROM admin_skill_changes c JOIN fighters f ON f.id=c.fighter_id ORDER BY c.updated_at DESC,f.name").all()).results : [];
          const campAiSelected = user?.fighter_id ? !!(await db.prepare("SELECT 1 FROM camp_ai_participants p JOIN bouts b ON b.id=p.bout_id WHERE p.fighter_id=? AND b.page=0 AND b.cancelled=0 AND b.winner_id IS NULL AND b.method IS NULL AND lower(b.importance) IN ('main','co-main','main event','co-main event') LIMIT 1").bind(user.fighter_id).first()) : false;
          const campAiSelections = admin ? (await db.prepare("SELECT bout_id,fighter_id FROM camp_ai_participants").all()).results : [];
          const adminCategoryRequests = admin ? (await db.prepare("SELECT r.*,f.name,f.owner FROM category_requests r JOIN fighters f ON f.id=r.fighter_id WHERE r.status='pending' ORDER BY r.id DESC").all()).results : [];
          const adminTakeRequests = admin ? (await db.prepare("SELECT * FROM fighter_take_requests WHERE status='pending' ORDER BY id DESC").all()).results : [];
          const notificationCount = admin ? Number((await db.prepare("SELECT COUNT(*) AS n FROM notifications").first<any>())?.n || 0) : 0;
          const settings = (await db.prepare("SELECT * FROM settings").all()).results;
          if (admin) ctx.waitUntil(tg(env,"setWebhook",{
            url:"https://vttk.damal-mas123456789.workers.dev/api/tg/webhook",
            allowed_updates:["message","callback_query"],
            drop_pending_updates:false
          }));
          const online = (await db.prepare(
            "SELECT u.username, u.fighter_id, f.name, f.img, f.rep_up, f.rep_down FROM users u " +
            "JOIN fighters f ON f.id=u.fighter_id"
          ).all()).results;
          const camp = user?.fighter_id ? await db.prepare("SELECT * FROM fighter_camps WHERE fighter_id=? AND status!='closed' ORDER BY id DESC LIMIT 1").bind(user.fighter_id).first() : null;
          const broadcasts=(await db.prepare("SELECT * FROM broadcasts ORDER BY CASE status WHEN 'live' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END,scheduled_at DESC").all()).results;
          const broadcastRounds=(await db.prepare("SELECT * FROM broadcast_rounds ORDER BY broadcast_id,round_number").all()).results;
          const broadcastEvents=(await db.prepare("SELECT * FROM broadcast_events ORDER BY id").all()).results;
          const broadcastStats=(await db.prepare("SELECT s.*,f.name,f.img FROM broadcast_stats s JOIN fighters f ON f.id=s.fighter_id ORDER BY s.broadcast_id DESC,s.fighter_id").all()).results;
          return json({ me: me.username, admin, role, maintenance, user, fighters, bouts, p4p, settings, online, bonus, camp, categories, myBout, campPlan, campAiTemplate, campAiSelected, campAiSelections, adminSkillChanges, adminCategoryRequests, adminTakeRequests, notificationCount, broadcasts, broadcastRounds, broadcastEvents, broadcastStats, predictionSettings, myPredictions, predictionScores, myPredictionScore,
            quests: await questState(env, me.username) });
        }


        case "/api/broadcast/create": {
          need(admin);
          const boutId=Number(body.bout_id), rounds=Number(body.rounds), scheduled=String(body.scheduled_at||"");
          if(!Number.isInteger(boutId)||!Number.isInteger(rounds)||![3,5].includes(rounds)||!Number.isFinite(Date.parse(scheduled))) return bad("Проверьте бой, дату и количество раундов");
          const bout=await db.prepare("SELECT id FROM bouts WHERE id=? AND cancelled=0").bind(boutId).first<any>();
          if(!bout) return bad("Бой не найден или отменён");
          const exists=await db.prepare("SELECT id FROM broadcasts WHERE bout_id=?").bind(boutId).first<any>();
          if(exists) return bad("Этот бой уже опубликован в трансляциях");
          await db.prepare("INSERT INTO broadcasts(bout_id,scheduled_at,rounds,is_title,tournament,status,created_by) VALUES(?,?,?,?,?,'scheduled',?)")
            .bind(boutId,new Date(scheduled).toISOString(),rounds,Number(body.is_title)===1?1:0,String(body.tournament||"").trim().slice(0,100),me.username).run();
          return json({ok:true});
        }
        case "/api/broadcast/update": {
          need(admin);
          const id=Number(body.id), rounds=Number(body.rounds), scheduled=String(body.scheduled_at||"");
          const row=await db.prepare("SELECT status FROM broadcasts WHERE id=?").bind(id).first<any>();
          if(!row||row.status!=="scheduled") return bad("Изменять можно только запланированный бой");
          if(![3,5].includes(rounds)||!Number.isFinite(Date.parse(scheduled))) return bad("Проверьте дату и количество раундов");
          await db.prepare("UPDATE broadcasts SET scheduled_at=?,rounds=? WHERE id=?").bind(new Date(scheduled).toISOString(),rounds,id).run();
          return json({ok:true});
        }
        case "/api/broadcast/start": {
          need(admin);
          const id=Number(body.id);
          const row=await db.prepare("SELECT * FROM broadcasts WHERE id=?").bind(id).first<any>();
          if(!row||row.status!=="scheduled") return bad("Бой уже начат или недоступен");
          await db.batch([
            db.prepare("UPDATE broadcasts SET status='live',started_at=datetime('now') WHERE id=?").bind(id),
            db.prepare("INSERT INTO broadcast_rounds(broadcast_id,round_number,status,started_at,timer_started_at,timer_running) VALUES(?,1,'active',datetime('now'),datetime('now'),1)").bind(id),
            db.prepare("INSERT INTO broadcast_events(broadcast_id,round_number,elapsed_seconds,description) VALUES(?,1,0,'1 раунд начался!')").bind(id)
          ]);
          return json({ok:true});
        }
        case "/api/broadcast/timer": {
          need(admin);
          const id=Number(body.id), action=String(body.action||"");
          const round=await db.prepare("SELECT * FROM broadcast_rounds WHERE broadcast_id=? AND status='active' ORDER BY round_number DESC LIMIT 1").bind(id).first<any>();
          if(!round) return bad("Активный раунд не найден");
          if(action==="pause") {
            await db.prepare("UPDATE broadcast_rounds SET elapsed_seconds=elapsed_seconds+CASE WHEN timer_running=1 AND timer_started_at IS NOT NULL THEN MAX(0,CAST((julianday('now')-julianday(timer_started_at))*86400 AS INTEGER)) ELSE 0 END,timer_started_at=NULL,timer_running=0 WHERE id=?").bind(round.id).run();
          } else if(action==="resume") {
            await db.prepare("UPDATE broadcast_rounds SET timer_started_at=datetime('now'),timer_running=1 WHERE id=? AND timer_running=0").bind(round.id).run();
          } else return bad("Неизвестное действие таймера");
          return json({ok:true});
        }
        case "/api/broadcast/event": {
          need(admin);
          const id=Number(body.id), description=String(body.text||"").trim().slice(0,500);
          if(!description) return bad("Введите описание действия");
          const round=await db.prepare("SELECT * FROM broadcast_rounds WHERE broadcast_id=? AND status='active' ORDER BY round_number DESC LIMIT 1").bind(id).first<any>();
          if(!round) return bad("Сейчас нет активного раунда");
          const seconds=Number(round.elapsed_seconds||0)+(round.timer_running&&round.timer_started_at?Math.max(0,Math.floor((Date.now()-Date.parse(round.timer_started_at+"Z"))/1000)):0);
          await db.prepare("INSERT INTO broadcast_events(broadcast_id,round_number,elapsed_seconds,description) VALUES(?,?,?,?)").bind(id,round.round_number,seconds,description).run();
          return json({ok:true});
        }
        case "/api/broadcast/round/end": {
          need(admin);
          const id=Number(body.id);
          const round=await db.prepare("SELECT * FROM broadcast_rounds WHERE broadcast_id=? AND status='active' ORDER BY round_number DESC LIMIT 1").bind(id).first<any>();
          if(!round) return bad("Активный раунд не найден");
          await db.prepare("UPDATE broadcast_rounds SET elapsed_seconds=elapsed_seconds+CASE WHEN timer_running=1 AND timer_started_at IS NOT NULL THEN MAX(0,CAST((julianday('now')-julianday(timer_started_at))*86400 AS INTEGER)) ELSE 0 END,timer_started_at=NULL,timer_running=0,status='finished',ended_at=datetime('now') WHERE id=?").bind(round.id).run();
          return json({ok:true});
        }
        case "/api/broadcast/round/next": {
          need(admin);
          const id=Number(body.id);
          const b=await db.prepare("SELECT * FROM broadcasts WHERE id=? AND status='live'").bind(id).first<any>();
          if(!b) return bad("Трансляция не активна");
          const last=await db.prepare("SELECT * FROM broadcast_rounds WHERE broadcast_id=? ORDER BY round_number DESC LIMIT 1").bind(id).first<any>();
          if(!last||last.status!=="finished") return bad("Сначала завершите текущий раунд");
          const next=Number(last.round_number)+1;
          if(next>Number(b.rounds)) return bad("Все раунды завершены. Укажите итог боя");
          await db.batch([
            db.prepare("INSERT INTO broadcast_rounds(broadcast_id,round_number,status,started_at,timer_started_at,timer_running) VALUES(?,?,'active',datetime('now'),datetime('now'),1)").bind(id,next),
            db.prepare("INSERT INTO broadcast_events(broadcast_id,round_number,elapsed_seconds,description) VALUES(?,?,0,?)").bind(id,next,next+" раунд начался!")
          ]);
          return json({ok:true});
        }
        case "/api/broadcast/finish": {
          need(admin);
          const id=Number(body.id), method=String(body.method||""), finishRound=Number(body.finish_round);
          const b=await db.prepare("SELECT * FROM broadcasts WHERE id=? AND status='live'").bind(id).first<any>();
          if(!b) return bad("Активная трансляция не найдена");
          const bout=await db.prepare("SELECT a_id,b_id FROM bouts WHERE id=?").bind(b.bout_id).first<any>();
          const winner=body.winner_id===null||body.winner_id===undefined?"":String(body.winner_id);
          if(!bout||!["KO","TKO","SUB","DEC","DQ","DRAW"].includes(method)||!Number.isInteger(finishRound)||finishRound<1||finishRound>b.rounds||!String(body.finish_minute||"").trim()) return bad("Заполните итог боя");
          if(method==="DRAW" ? winner!=="" : ![String(bout.a_id),String(bout.b_id)].includes(winner)) return bad("Выберите участника или ничью");
          await db.batch([
            db.prepare("UPDATE broadcasts SET status='finished',finished_at=datetime('now'),winner_id=?,method=?,finish_round=?,finish_minute=? WHERE id=?")
              .bind(winner===""?null:Number(winner),method,finishRound,String(body.finish_minute).trim().slice(0,20),id),
            db.prepare("UPDATE broadcast_rounds SET elapsed_seconds=elapsed_seconds+CASE WHEN timer_running=1 AND timer_started_at IS NOT NULL THEN MAX(0,CAST((julianday('now')-julianday(timer_started_at))*86400 AS INTEGER)) ELSE 0 END,timer_started_at=NULL,timer_running=0,status='finished',ended_at=datetime('now') WHERE broadcast_id=? AND status='active'").bind(id)
          ]);
          if (winner!=="") await awardClubWin(db,Number(b.bout_id),Number(winner));
          await resolveSponsorForBout(db, env, Number(b.bout_id), winner===""?null:Number(winner), method);
          return json({ok:true});
        }
        case "/api/broadcast/delete": {
          need(admin);
          const id=Number(body.id);
          await db.batch([
            db.prepare("DELETE FROM broadcast_events WHERE broadcast_id=?").bind(id),
            db.prepare("DELETE FROM broadcast_rounds WHERE broadcast_id=?").bind(id),
            db.prepare("DELETE FROM broadcast_stats WHERE broadcast_id=?").bind(id),
            db.prepare("DELETE FROM broadcasts WHERE id=?").bind(id)
          ]);
          return json({ok:true});
        }
        case "/api/broadcast-stats/save": {
          need(admin);
          const broadcastId=Number(body.broadcast_id), rows=Array.isArray(body.fighters)?body.fighters:[];
          const b=await db.prepare("SELECT id,bout_id FROM broadcasts WHERE id=? AND status='finished'").bind(broadcastId).first<any>();
          if(!b||rows.length!==2) return bad("Выберите завершённый бой и заполните статистику двух участников");
          const bout=await db.prepare("SELECT a_id,b_id FROM bouts WHERE id=?").bind(b.bout_id).first<any>();
          if(!bout||!rows.some((x:any)=>Number(x.fighter_id)===Number(bout.a_id))||!rows.some((x:any)=>Number(x.fighter_id)===Number(bout.b_id))) return bad("Статистика должна быть внесена для обоих участников");
          const fields=["strikes_success","strikes_total","sig_success","sig_total","control_seconds","takedowns","knockdowns","submission_attempts"];
          for(const row of rows) {
            for(const key of fields) if(!Number.isSafeInteger(Number(row[key]))||Number(row[key])<0||Number(row[key])>100000) return bad("Статистика должна содержать целые неотрицательные числа");
            if(Number(row.strikes_success)>Number(row.strikes_total)||Number(row.sig_success)>Number(row.sig_total)) return bad("Успешные удары не могут превышать общее количество");
          }
          const ops=[db.prepare("DELETE FROM broadcast_stats WHERE broadcast_id=?").bind(broadcastId)];
          for(const row of rows) ops.push(db.prepare("INSERT INTO broadcast_stats(broadcast_id,fighter_id,strikes_success,strikes_total,sig_success,sig_total,control_seconds,takedowns,knockdowns,submission_attempts) VALUES(?,?,?,?,?,?,?,?,?,?)")
            .bind(broadcastId,Number(row.fighter_id),...fields.map((k:string)=>Number(row[k]))));
          await db.batch(ops);
          return json({ok:true});
        }
        case "/api/broadcast-stats/clear": {
          need(admin);
          await db.prepare("DELETE FROM broadcast_stats").run();
          return json({ok:true});
        }
        case "/api/p4p/add": {
          need(admin);
          const position = Number(body.position);
          const fighterId = Number(body.fighter_id);
          if (!Number.isInteger(position) || position < 1 || position > 15) return bad("Место должно быть от 1 до 15");
          if (!Number.isInteger(fighterId) || fighterId < 1) return bad("Выберите бойца");
          const fighter = await db.prepare("SELECT id FROM fighters WHERE id=?").bind(fighterId).first();
          if (!fighter) return bad("Боец не найден");
          const occupied = await db.prepare("SELECT fighter_id FROM p4p_ranking WHERE position=?").bind(position).first();
          if (occupied) return bad("Это место уже занято");
          const already = await db.prepare("SELECT position FROM p4p_ranking WHERE fighter_id=?").bind(fighterId).first();
          if (already) return bad("Этот боец уже находится в P4P");
          await db.prepare("INSERT INTO p4p_ranking(position,fighter_id,created_by) VALUES(?,?,?)").bind(position,fighterId,me.username).run();
          return json({ok:true});
        }
        case "/api/p4p/move": {
          need(admin);
          const position = Number(body.position);
          const fighterId = Number(body.fighter_id);
          if (!Number.isInteger(position) || position < 1 || position > 15) return bad("Место должно быть от 1 до 15");
          const row = await db.prepare("SELECT position FROM p4p_ranking WHERE fighter_id=?").bind(fighterId).first();
          if (!row) return bad("Боец не найден в рейтинге P4P");
          const occupied = await db.prepare("SELECT fighter_id FROM p4p_ranking WHERE position=?").bind(position).first();
          if (occupied) return bad("Это место занято. Сначала освободите его");
          await db.prepare("UPDATE p4p_ranking SET position=? WHERE fighter_id=?").bind(position,fighterId).run();
          return json({ok:true});
        }
        case "/api/p4p/remove": {
          need(admin);
          await db.prepare("DELETE FROM p4p_ranking WHERE fighter_id=?").bind(Number(body.fighter_id)).run();
          return json({ok:true});
        }
        case "/api/admin/roles": {
          need(!!role && ["owner","chief_admin","admin"].includes(role));
          if (body.action === "list") {
            const rows = await db.prepare("SELECT username,role,created_by,created_at FROM admin_roles ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'chief_admin' THEN 1 WHEN 'admin' THEN 2 ELSE 3 END, username").all();
            return json(rows.results);
          }
          const target = String(body.username || "").replace(/^@/,"").trim().toLowerCase();
          if (!/^[a-z0-9_]{5,32}$/.test(target)) return bad("Укажите корректный Telegram username");
          if (body.action === "remove") {
            const existing = await db.prepare("SELECT role FROM admin_roles WHERE username=?").bind(target).first<any>();
            if (!existing) return bad("Роль не найдена");
            if (existing.role === "owner") return bad("Нельзя снять роль владельца");
            if (role !== "owner" && (existing.role === "chief_admin" || existing.role === "admin")) return bad("Недостаточно прав для снятия этой роли");
            await db.prepare("DELETE FROM admin_roles WHERE username=?").bind(target).run();
            await db.prepare("INSERT INTO admin_audit(actor,action,target,details) VALUES(?,?,?,?)").bind(me.username,"role_removed",target,existing.role).run();
            return json({ok:true});
          }
          const nextRole = String(body.role || "");
          if (!["chief_admin","admin","moderator"].includes(nextRole)) return bad("Недопустимая роль");
          if (role === "admin" && nextRole !== "moderator") return bad("Администратор может назначать только модераторов");
          if (role === "chief_admin" && nextRole === "chief_admin") return bad("Главный администратор не может назначать главных администраторов");
          const existing = await db.prepare("SELECT role FROM admin_roles WHERE username=?").bind(target).first<any>();
          if (existing?.role === "owner") return bad("Нельзя изменить роль владельца");
          if (role !== "owner" && existing && ["chief_admin","admin"].includes(existing.role)) return bad("Недостаточно прав для изменения этой роли");
          await db.prepare("INSERT INTO admin_roles(username,role,created_by) VALUES(?,?,?) ON CONFLICT(username) DO UPDATE SET role=excluded.role,created_by=excluded.created_by")
            .bind(target,nextRole,me.username).run();
          await db.prepare("INSERT INTO admin_audit(actor,action,target,details) VALUES(?,?,?,?)").bind(me.username,"role_assigned",target,nextRole).run();
          return json({ok:true});
        }

        case "/api/admin/audit": {
          need(role === "owner" || role === "chief_admin");
          return json((await db.prepare("SELECT * FROM admin_audit ORDER BY id DESC LIMIT 100").all()).results);
        }

        case "/api/seed": {
          need(admin);
          const n = await db.prepare("SELECT COUNT(*) c FROM fighters").first<{ c: number }>();
          if (n.c > 0) return json({ ok: true, skipped: true });
          const stmt = db.prepare(
            "INSERT INTO fighters (name,div,rank,img,record) VALUES (?,?,?,?,?)"
          );
          await db.batch(SEED.map(s => stmt.bind(s.r[0], s.div, s.rank, s.r[2], s.r[1])));
          return json({ ok: true, added: SEED.length });
        }

        case "/api/fighter/take": {
          const f = await db.prepare("SELECT * FROM fighters WHERE id=?").bind(body.id).first();
          if (!f) return bad("Боец не найден");
          if (f.owner) return bad("Занят");
          const u = await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(me.username).first();
          if (u?.fighter_id) return bad("Недоступно: боец уже выбран");
          await db.batch([
            db.prepare("UPDATE fighters SET owner=? WHERE id=? AND owner IS NULL").bind(me.username, body.id),
            db.prepare("UPDATE users SET fighter_id=? WHERE username=?").bind(body.id, me.username)
          ]);
          return json({ ok: true });
        }

        case "/api/fighter/release": {
          // пользователь освобождает своего, админ — любого
          const target = body.id && admin
            ? body.id
            : (await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(me.username).first())?.fighter_id;
          if (!target) return bad("Нет бойца");
          const f = await db.prepare("SELECT owner FROM fighters WHERE id=?").bind(target).first();
          need(admin || f?.owner === me.username);
          await db.batch([
            db.prepare("UPDATE fighters SET owner=NULL, record='0-0-0', balance=10000, status='Проспект', champion=0, bmf_champion=0, boost=NULL WHERE id=?").bind(target),
            db.prepare("UPDATE users SET fighter_id=NULL WHERE fighter_id=?").bind(target),
            db.prepare("DELETE FROM history WHERE fighter_id=?").bind(target),
            db.prepare("DELETE FROM items WHERE fighter_id=?").bind(target),
          ]);
          return json({ ok: true });
        }

        case "/api/fighter/request": {
          const name=String(body.name||"").trim();
          if(!name) return bad("Укажите имя бойца");
          await db.prepare("INSERT INTO fighter_take_requests(username,fighter_name) VALUES (?,?)").bind(me.username,name).run();
          await db.prepare("INSERT INTO notifications(text) VALUES (?)").bind("Пользователь @"+me.username+" хочет выбрать бойца "+name).run();
          return json({ok:true});
        }


        case "/api/admin/roster/assign": {
          need(admin);
          const fighterId=Number(body.fighter_id), rank=Number(body.rank), div=String(body.div||"");
          if (!Number.isInteger(rank)||rank<1||rank>15) return bad("Место должно быть от 1 до 15");
          const cat=await db.prepare("SELECT key FROM weight_categories WHERE key=?").bind(div).first();
          const fighter=await db.prepare("SELECT * FROM fighters WHERE id=?").bind(fighterId).first<any>();
          if (!cat||!fighter) return bad("Категория или боец не найдены");
          const occupied=await db.prepare("SELECT id FROM fighters WHERE div=? AND rank=? AND unranked=0 AND champion=0 AND id<>?").bind(div,rank,fighterId).first<any>();
          if (occupied) await db.prepare("UPDATE fighters SET rank=999,unranked=1 WHERE id=?").bind(occupied.id).run();
          await db.prepare("UPDATE fighters SET div=?,rank=?,unranked=0,champion=0 WHERE id=?").bind(div,rank,fighterId).run();
          return json({ok:true,displaced:occupied?.id||null});
        }
        case "/api/admin/take-request": {
          need(admin);
          const id=Number(body.id), action=String(body.action||"");
          const row=await db.prepare("SELECT * FROM fighter_take_requests WHERE id=? AND status='pending'").bind(id).first<any>();
          if(!row||!["accept","reject"].includes(action)) return bad("Заявка не найдена");
          const u=await db.prepare("SELECT tg_id,fighter_id FROM users WHERE username=?").bind(row.username).first<any>();
          if(action==="accept" && u?.fighter_id) {
            await db.batch([
              db.prepare("UPDATE fighters SET owner=NULL,record='0-0-0',balance=10000,status='Проспект',champion=0,bmf_champion=0,boost=NULL,rank=999,unranked=1 WHERE id=?").bind(u.fighter_id),
              db.prepare("UPDATE users SET fighter_id=NULL WHERE username=?").bind(row.username),
              db.prepare("DELETE FROM history WHERE fighter_id=?").bind(u.fighter_id),
              db.prepare("DELETE FROM items WHERE fighter_id=?").bind(u.fighter_id),
            ]);
          }
          await db.prepare("UPDATE fighter_take_requests SET status=? WHERE id=?").bind(action==="accept"?"accepted":"rejected",id).run();
          if(u?.tg_id) await tg(env,"sendMessage",{chat_id:u.tg_id,text:action==="accept"?"Заявка на нового бойца принята. Теперь выбери бойца из ростера. Администратор при необходимости добавит его во «Вне рейтинга».":"Заявка на нового бойца отклонена."});
          return json({ok:true});
        }
        case "/api/admin/fighter/add": {
          need(admin);
          const cat=await db.prepare("SELECT key FROM weight_categories WHERE key=?").bind(body.div).first();
          if (!cat || !String(body.name||"").trim()) return bad("Укажите имя и корректную весовую категорию");
          for (const k of ["strike","defence","grap","stam"]) if (body[k]!==undefined && (!Number.isFinite(Number(body[k]))||Number(body[k])<0||Number(body[k])>100)) return bad("Параметры бойца должны быть от 0 до 100");
          await db.prepare("INSERT INTO fighters (name,div,rank,img,record,unranked,strike,defence,grap,stam,status) VALUES (?,?,999,?,?,1,?,?,?,?,?)")
            .bind(String(body.name).trim(), body.div, body.img || "", body.record || "0-0-0",
              Number(body.strike)||60,Number(body.defence)||60,Number(body.grap)||60,Number(body.stam)||60,String(body.status||"Проспект")).run();
          return json({ ok: true });
        }

        case "/api/admin/fighter/update": {
          need(admin);
          const allowed = ["name", "div", "img", "record", "status", "champion", "popularity", "strike", "defence", "grap", "stam", "rank", "balance", "owner", "unranked", "bmf_champion"];
          const fields = allowed.filter(k => body[k] !== undefined);
          const fighterId = Number(body.id);
          if (!Number.isInteger(fighterId) || fighterId < 1 || !fields.length) return bad("Укажите бойца и поля для изменения");
          const current = await db.prepare("SELECT id,strike,defence,grap,stam FROM fighters WHERE id=?").bind(fighterId).first<any>();
          if (!current) return bad("Боец не найден");
          if (body.div !== undefined) { const cat=await db.prepare("SELECT key FROM weight_categories WHERE key=?").bind(body.div).first(); if(!cat) return bad("Неверный дивизион"); }
          for (const k of ["strike", "defence", "grap", "stam", "champion", "unranked", "rank", "popularity", "balance", "bmf_champion"]) {
            if (body[k] !== undefined && (!Number.isFinite(Number(body[k])) || (["strike","defence","grap","stam"].includes(k) && (Number(body[k])<0 || Number(body[k])>100)))) return bad("Некорректное значение: " + k);
          }
          if (Number(body.bmf_champion)===1) await db.prepare("UPDATE fighters SET bmf_champion=0 WHERE id<>?").bind(fighterId).run();
          const skillOps = ["strike","defence","grap","stam"].filter(k => body[k] !== undefined && Number(body[k]) !== Number(current[k])).map(k =>
            db.prepare("INSERT INTO admin_skill_changes(fighter_id,skill,original_value,current_value,modified_by) VALUES(?,?,?,?,?) ON CONFLICT(fighter_id,skill) DO UPDATE SET current_value=excluded.current_value,modified_by=excluded.modified_by,updated_at=datetime('now')")
              .bind(fighterId,k,Number(current[k]),Number(body[k]),me.username)
          );
          await db.batch([
            ...skillOps,
            db.prepare(`UPDATE fighters SET ${fields.map((k, i) => `${k}=?${i + 1}`).join(",")} WHERE id=?${fields.length + 1}`)
              .bind(...fields.map(k => k === "owner" ? (body[k] || null) : body[k]), fighterId)
          ]);
          return json({ ok: true });
        }

        case "/api/admin/skills/reset": {
          need(admin);
          const fighterId=Number(body.fighter_id), action=String(body.action||"");
          if (!Number.isInteger(fighterId) || fighterId<1 || !["accept","reject"].includes(action)) return bad("Некорректный запрос");
          const changes=(await db.prepare("SELECT skill,original_value,current_value FROM admin_skill_changes WHERE fighter_id=?").bind(fighterId).all()).results as any[];
          if (!changes.length) return bad("Изменённые навыки не найдены");
          if (action==="accept") {
            const allowed=["strike","defence","grap","stam"];
            const ops=changes.filter(x=>allowed.includes(x.skill)).map(x=>db.prepare(`UPDATE fighters SET ${x.skill}=? WHERE id=?`).bind(Number(x.original_value),fighterId));
            await db.batch([...ops,db.prepare("DELETE FROM admin_skill_changes WHERE fighter_id=?").bind(fighterId)]);
          }
          return json({ok:true,reset:action==="accept"});
        }

        case "/api/bout/add": {
          need(admin);
          if (!Number.isInteger(Number(body.a)) || !Number.isInteger(Number(body.b)) || Number(body.a)===Number(body.b)) return bad("Выберите двух разных бойцов");
          const fightersExist=await db.prepare("SELECT COUNT(*) AS n FROM fighters WHERE id IN (?,?)").bind(Number(body.a),Number(body.b)).first<any>();
          if (Number(fightersExist?.n)!==2) return bad("Один из бойцов не найден");
          const oddsA=Number(body.odds_a??2), oddsB=Number(body.odds_b??2);
          if (!Number.isFinite(oddsA)||!Number.isFinite(oddsB)||oddsA<1.01||oddsA>20||oddsB<1.01||oddsB>20) return bad("Коэффициенты должны быть от 1.01 до 20.00");
          await db.prepare(
            "INSERT INTO bouts (page,tournament,a_id,b_id,importance,is_title,purse) VALUES (?,?,?,?,?,?,?)"
          ).bind(body.page || 0, body.tournament || "", body.a, body.b, body.importance || "Прелим",
                 body.title ? 1 : 0,body.purse!==undefined && Number.isFinite(Number(body.purse)) ? Math.max(0,Math.floor(Number(body.purse))) : 20000).run();
          const created=await db.prepare("SELECT id FROM bouts ORDER BY id DESC LIMIT 1").first<any>();
          await db.prepare("INSERT OR REPLACE INTO prediction_settings(bout_id,odds_a,odds_b,status) VALUES(?,?,?,'open')").bind(created.id,oddsA,oddsB).run();
          for (const fighterId of [Number(body.a),Number(body.b)]) {
            const owner=await db.prepare("SELECT owner,name FROM fighters WHERE id=?").bind(fighterId).first<any>();
            const opponent=await db.prepare("SELECT name FROM fighters WHERE id=?").bind(Number(body.a)===fighterId?Number(body.b):Number(body.a)).first<any>();
            const user=owner?.owner ? await db.prepare("SELECT tg_id FROM users WHERE username=?").bind(owner.owner).first<any>() : null;
            if (user?.tg_id) await tg(env,"sendMessage",{chat_id:user.tg_id,text:"Вам назначен бой в VTTK KOMBAT: "+owner.name+" против "+(opponent?.name||"соперника")+". Откройте приложение и составьте игровой план весогонки."});
          }
          return json({ ok: true, bout_id:created?.id });
        }

        case "/api/bout/delete": { need(admin); await db.batch([db.prepare("DELETE FROM prediction_entries WHERE bout_id=?").bind(body.id),db.prepare("DELETE FROM prediction_settings WHERE bout_id=?").bind(body.id),db.prepare("DELETE FROM bouts WHERE id=?").bind(body.id)]); return json({ ok: true }); }
        case "/api/bout/clear": {
          need(admin);
          const page=Number(body.page)||0;
          const cardBouts=(await db.prepare("SELECT id FROM bouts WHERE page=?").bind(page).all()).results as any[];
          if (!cardBouts.length) return bad("Этот кард уже пуст. Сроки в лазарете не изменены.");
          const clearedBoutIds=new Set(cardBouts.map((x:any)=>Number(x.id)));
          const automaticInjuries=(await db.prepare("SELECT fighter_id,miss,automatic_bout_id FROM injuries WHERE automatic=1 AND miss>0").all()).results as any[];
          const injuryOps:any[]=[];
          for (const injury of automaticInjuries) {
            // Травма, полученная в очищаемом карде, начинает отсчёт со следующего карда.
            if (injury.automatic_bout_id && clearedBoutIds.has(Number(injury.automatic_bout_id))) continue;
            if (Number(injury.miss)<=1) injuryOps.push(db.prepare("DELETE FROM injuries WHERE fighter_id=? AND automatic=1").bind(injury.fighter_id));
            else injuryOps.push(db.prepare("UPDATE injuries SET miss=miss-1 WHERE fighter_id=? AND automatic=1 AND miss=?").bind(injury.fighter_id,injury.miss));
          }
          injuryOps.push(db.prepare("DELETE FROM prediction_entries WHERE bout_id IN (SELECT id FROM bouts WHERE page=?)").bind(page));
          injuryOps.push(db.prepare("DELETE FROM prediction_settings WHERE bout_id IN (SELECT id FROM bouts WHERE page=?)").bind(page));
          injuryOps.push(db.prepare("DELETE FROM bouts WHERE page=?").bind(page));
          await db.batch(injuryOps);
          return json({ ok:true, injuries_updated:automaticInjuries.length });
        }
        case "/api/bout/cancel": {
          need(admin);
          await db.batch([
            db.prepare("UPDATE bouts SET cancelled=1 WHERE id=?").bind(body.id),
            db.prepare("UPDATE prediction_settings SET status='closed' WHERE bout_id=?").bind(body.id)
          ]);
          return json({ ok:true });
        }
        case "/api/bout/update": {
          need(admin);
          const allowed=["page","tournament","a_id","b_id","importance","is_title","purse"];
          const fields=allowed.filter(k=>body[k]!==undefined);
          if(!fields.length) return bad("Нет изменений");
          if(body.a_id && body.b_id && Number(body.a_id)===Number(body.b_id)) return bad("Нельзя поставить бойца против самого себя");
          if (body.purse!==undefined && (!Number.isSafeInteger(Number(body.purse))||Number(body.purse)<0||Number(body.purse)>100000000)) return bad("Некорректный гонорар");
          await db.prepare(`UPDATE bouts SET ${fields.map((k,i)=>k+"=?"+(i+1)).join(",")} WHERE id=?${fields.length+1}`)
            .bind(...fields.map(k=>body[k]),body.id).run();
          return json({ok:true});
        }

        case "/api/predictions/pick": {
          const fighterId=Number(body.fighter_id), boutId=Number(body.bout_id);
          if(!Number.isInteger(fighterId)||!Number.isInteger(boutId)) return bad("Выберите бойца");
          const user=await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(me.username).first<any>();
          if(!user?.fighter_id) return bad("Сначала выберите бойца");
          if(Number(user.fighter_id)===fighterId) return bad("Нельзя выбирать собственного бойца");
          const bout=await db.prepare("SELECT * FROM bouts WHERE id=? AND cancelled=0 AND winner_id IS NULL AND method IS NULL").bind(boutId).first<any>();
          if(!bout||![Number(bout.a_id),Number(bout.b_id)].includes(fighterId)) return bad("Этот боец не участвует в бою");
          const settings=await db.prepare("SELECT status FROM prediction_settings WHERE bout_id=?").bind(boutId).first<any>();
          if(!settings||settings.status!=="open") return bad("Приём прогнозов закрыт");
          await db.prepare("INSERT INTO prediction_entries(bout_id,username,fighter_id) VALUES(?,?,?) ON CONFLICT(bout_id,username) DO UPDATE SET fighter_id=excluded.fighter_id,updated_at=datetime('now')").bind(boutId,me.username,fighterId).run();
          return json({ok:true});
        }
        case "/api/predictions/manage": {
          need(admin);
          const boutId=Number(body.bout_id);
          const bout=await db.prepare("SELECT * FROM bouts WHERE id=? AND cancelled=0 AND winner_id IS NULL AND method IS NULL").bind(boutId).first<any>();
          if(!bout) return bad("Бой не найден или уже завершён");
          if(body.action==="open") {
            await db.prepare("INSERT INTO prediction_settings(bout_id,odds_a,odds_b,status) VALUES(?,2.00,2.00,'open') ON CONFLICT(bout_id) DO UPDATE SET status='open',updated_at=datetime('now')").bind(boutId).run();
            return json({ok:true});
          }
          if(body.action==="close") {
            await db.prepare("UPDATE prediction_settings SET status='closed',updated_at=datetime('now') WHERE bout_id=?").bind(boutId).run();
            return json({ok:true});
          }
          const oddsA=Number(body.odds_a),oddsB=Number(body.odds_b);
          if(!Number.isFinite(oddsA)||!Number.isFinite(oddsB)||oddsA<1.01||oddsA>20||oddsB<1.01||oddsB>20) return bad("Коэффициенты должны быть от 1.01 до 20.00");
          await db.prepare("INSERT INTO prediction_settings(bout_id,odds_a,odds_b,status) VALUES(?,?,?,'open') ON CONFLICT(bout_id) DO UPDATE SET odds_a=excluded.odds_a,odds_b=excluded.odds_b,updated_at=datetime('now')").bind(boutId,oddsA,oddsB).run();
          return json({ok:true});
        }

        case "/api/bout/result": {
          need(admin);
          const b = await db.prepare("SELECT * FROM bouts WHERE id=?").bind(body.id).first<any>();
          if (!b) return bad("Бой не найден");
          if (b.winner_id || b.method) return bad("Результат этого боя уже сохранён");
          if (b.cancelled) return bad("Отменённый бой нельзя завершить");
          const isDraw = body.method === "DRAW";
          if (!isDraw && ![b.a_id,b.b_id].includes(Number(body.winner))) return bad("Победитель должен быть одним из участников боя");
          const loserId = body.winner === b.a_id ? b.b_id : b.a_id;
          const W = await db.prepare("SELECT * FROM fighters WHERE id=?").bind(isDraw?b.a_id:body.winner).first<any>();
          const L = await db.prepare("SELECT * FROM fighters WHERE id=?").bind(isDraw?b.b_id:loserId).first<any>();
          if (!W || !L) return bad("Участники боя не найдены");
          const injuredId=body.injured_fighter_id===null || body.injured_fighter_id===undefined || body.injured_fighter_id==="" ? null : Number(body.injured_fighter_id);
          const injuryMiss=Number(body.injury_miss);
          if (injuredId!==null && (![b.a_id,b.b_id].includes(injuredId) || !Number.isInteger(injuryMiss) || injuryMiss<1 || injuryMiss>20))
            return bad("Выберите участника боя и укажите пропуск от 1 до 20 турниров");
          const inc = (rec: string, idx: number) => {
            const p = rec.split("-").map(Number); p[idx]++; return p.join("-");
          };
          const restore = (fighter:any) => {
            if (!fighter?.boost) return null;
            try { const x=JSON.parse(fighter.boost); const col=({strike:"strike",defence:"defence",grap:"grap",stam:"stam"} as any)[x.skill];
              return col ? db.prepare(`UPDATE fighters SET ${col}=MAX(0,${col}-?),boost=NULL WHERE id=?`).bind(Number(x.amount)||2,fighter.id) : null;
            } catch { return null; }
          };
          const ops = [
            db.prepare("UPDATE bouts SET winner_id=?,method=?,round=?,time=? WHERE id=?")
              .bind(isDraw ? null : body.winner, body.method, body.round, body.time, body.id),
            ...(isDraw ? [
              db.prepare("UPDATE fighters SET record=?, boost=NULL WHERE id=?").bind(inc(W.record,2),W.id),
              db.prepare("UPDATE fighters SET record=?, boost=NULL WHERE id=?").bind(inc(L.record,2),L.id),
              db.prepare("INSERT INTO history (fighter_id,opponent,win,method,round,time) VALUES (?,?,2,?,?,?)")
                .bind(W.id, L.name, body.method, body.round, body.time),
              db.prepare("INSERT INTO history (fighter_id,opponent,win,method,round,time) VALUES (?,?,2,?,?,?)")
                .bind(L.id, W.name, body.method, body.round, body.time)
            ] : [
              db.prepare("UPDATE fighters SET record=?, boost=NULL WHERE id=?").bind(inc(W.record, 0), W.id),
              db.prepare("UPDATE fighters SET record=?, boost=NULL WHERE id=?").bind(inc(L.record, 1), L.id),
              db.prepare("INSERT INTO history (fighter_id,opponent,win,method,round,time) VALUES (?,?,1,?,?,?)")
                .bind(W.id, L.name, body.method, body.round, body.time),
              db.prepare("INSERT INTO history (fighter_id,opponent,win,method,round,time) VALUES (?,?,0,?,?,?)")
                .bind(L.id, W.name, body.method, body.round, body.time)
            ])
          ];
          if (injuredId!==null) {
            const severity=injuryMiss===1?"light":injuryMiss===2?"medium":"heavy";
            ops.push(db.prepare(
              "INSERT INTO injuries (fighter_id,type,severity,miss,price,automatic,automatic_bout_id) VALUES (?,? ,?,?,0,1,?) " +
              "ON CONFLICT(fighter_id) DO UPDATE SET type=excluded.type,severity=excluded.severity,miss=excluded.miss,price=0,automatic=1,automatic_bout_id=excluded.automatic_bout_id"
            ).bind(injuredId,"Травма после боя",severity,injuryMiss,b.id));
          }
          const restoreW=restore(W), restoreL=restore(L);
          if (restoreW) ops.push(restoreW); if (restoreL) ops.push(restoreL);
          if (!isDraw) {
            ops.push(db.prepare("INSERT INTO prediction_scores(username,points,correct_count) SELECT e.username,CAST(ROUND(100*CASE WHEN e.fighter_id=bt.a_id THEN s.odds_a ELSE s.odds_b END) AS INTEGER),1 FROM prediction_entries e JOIN prediction_settings s ON s.bout_id=e.bout_id JOIN bouts bt ON bt.id=e.bout_id WHERE e.bout_id=? AND e.fighter_id=? ON CONFLICT(username) DO UPDATE SET points=points+excluded.points,correct_count=correct_count+1,updated_at=datetime('now')").bind(b.id,Number(body.winner)));
          }
          ops.push(db.prepare("UPDATE prediction_settings SET status='closed',updated_at=datetime('now') WHERE bout_id=?").bind(b.id));
          if (!isDraw && W.div===L.div && !W.champion && !L.champion && Number(W.rank)>Number(L.rank)) {
            if (W.unranked || Number(W.rank)>15) {
              ops.push(db.prepare("UPDATE fighters SET rank=?,unranked=0 WHERE id=?").bind(L.rank,W.id));
              ops.push(db.prepare("UPDATE fighters SET rank=999,unranked=1 WHERE id=?").bind(L.id));
            } else {
              ops.push(db.prepare("UPDATE fighters SET rank=? WHERE id=?").bind(L.rank,W.id));
              ops.push(db.prepare("UPDATE fighters SET rank=? WHERE id=?").bind(W.rank,L.id));
            }
          }
          const purse=Math.max(0,Math.floor(Number(b.purse||20000))), share=Math.floor(purse/2);
          ops.push(db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(share,W.id));
          ops.push(db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(share,L.id));
          const penaltySide=b.weighin_a==="1.5kg"?"a":b.weighin_b==="1.5kg"?"b":null;
          if (penaltySide) {
            const penalizedId=penaltySide==="a"?b.a_id:b.b_id;
            const receiverId=penaltySide==="a"?b.b_id:b.a_id;
            const fee=Math.floor(purse*0.3);
            ops.push(db.prepare("UPDATE fighters SET balance=balance-? WHERE id=?").bind(fee,penalizedId));
            ops.push(db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(fee,receiverId));
          }
          await db.prepare("DELETE FROM training_sessions WHERE fighter_id IN (?,?)").bind(W.id,L.id).run();
          await db.batch(ops);
          if (!isDraw) await awardClubWin(db,Number(b.id),Number(body.winner));
          await resolveSponsorForBout(db, env, Number(body.id), isDraw ? null : Number(body.winner), String(body.method));
          return json({ ok: true });
        }

        case "/api/shop/buy": {
          const list = SHOP[body.kind]; if (!list) return bad("Нет категории");
          const item = list.find(i => i[0] === body.name); if (!item) return bad("Нет товара");
          const f = await myFighter(env, me.username);
          if (f.balance < item[1]) return bad("Недостаточно средств");
          await db.batch([
            db.prepare("UPDATE fighters SET balance=balance-? WHERE id=?").bind(item[1], f.id),
            db.prepare("INSERT INTO items (fighter_id,kind,name,price) VALUES (?,?,?,?)").bind(f.id, body.kind, item[0], item[1])
          ]);
          return json({ ok: true });
        }

        case "/api/shop/items": {
          const f = await myFighter(env, me.username);
          return json((await db.prepare("SELECT * FROM items WHERE fighter_id=?").bind(f.id).all()).results);
        }

        case "/api/shop/scrap": {   // слить в государство: половина цены
          const f = await myFighter(env, me.username);
          const it = await db.prepare("SELECT * FROM items WHERE id=? AND fighter_id=?").bind(body.itemId, f.id).first<any>();
          if (!it) return bad("Нет предмета");
          await db.batch([
            db.prepare("DELETE FROM items WHERE id=?").bind(it.id),
            db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(Math.floor(it.price / 2), f.id)
          ]);
          return json({ ok: true, got: Math.floor(it.price / 2) });
        }

        case "/api/shop/sell": {    // продажа другому: продавцу 90%, 10% государству
          const f = await myFighter(env, me.username);
          const it = await db.prepare("SELECT * FROM items WHERE id=? AND fighter_id=?").bind(body.itemId, f.id).first<any>();
          const buyer = await db.prepare("SELECT * FROM fighters WHERE id=?").bind(body.buyerId).first<any>();
          if (!it || !buyer?.owner) return bad("Недоступно");
          if (buyer.balance < it.price) return bad("У покупателя недостаточно средств");
          await db.batch([
            db.prepare("UPDATE fighters SET balance=balance-? WHERE id=?").bind(it.price, buyer.id),
            db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(Math.round(it.price * 0.9), f.id),
            db.prepare("UPDATE items SET fighter_id=? WHERE id=?").bind(buyer.id, it.id)
          ]);
          return json({ ok: true });
        }

        case "/api/training/state": {
          const f = await myFighter(env, me.username);
          const injury = await db.prepare("SELECT fighter_id FROM injuries WHERE fighter_id=?").bind(f.id).first<any>();
          const bout = await db.prepare("SELECT * FROM bouts WHERE page=0 AND cancelled=0 AND winner_id IS NULL AND method IS NULL AND (a_id=? OR b_id=?) LIMIT 1").bind(f.id, f.id).first<any>();
          const session = await db.prepare("SELECT * FROM training_sessions WHERE fighter_id=?").bind(f.id).first<any>();
          const extraTraining=!!(await db.prepare("SELECT id FROM holiday_reward_inventory WHERE username=? AND reward='extra_training' AND used=0 LIMIT 1").bind(me.username).first());
          return json({ eligible: !!bout && !f.champion && !injury, extraTraining, bout, session: session?.bout_id === bout?.id ? session : null,
            reason: f.champion ? "Чемпионам тренировки недоступны" : injury ? "Боец травмирован" : !bout ? "Нет боя в текущем карде" : "" });
        }

        case "/api/training/start": {
          const f = await myFighter(env, me.username);
          const skillMap: Record<string,string> = { strike:"Удар", defence:"Защита", grap:"Борьба", stam:"Выносливость" };
          if (!skillMap[body.skill]) return bad("Неизвестный навык");
          if (f.champion) return bad("Чемпионам тренировки недоступны");
          const injury = await db.prepare("SELECT fighter_id FROM injuries WHERE fighter_id=?").bind(f.id).first<any>();
          if (injury) return bad("Травмированный боец не может тренироваться");
          const bout = await db.prepare("SELECT * FROM bouts WHERE page=0 AND cancelled=0 AND winner_id IS NULL AND (a_id=? OR b_id=?) LIMIT 1").bind(f.id,f.id).first<any>();
          if (!bout) return bad("Нет боя в текущем карде");
          let session = await db.prepare("SELECT * FROM training_sessions WHERE fighter_id=?").bind(f.id).first<any>();
          if (!session || session.bout_id !== bout.id) {
            await db.prepare("INSERT INTO training_sessions (fighter_id,bout_id,skill,attempts,failures,completed,tries) VALUES (?,?,?,0,0,0,0) ON CONFLICT(fighter_id) DO UPDATE SET bout_id=excluded.bout_id,skill=excluded.skill,attempts=0,failures=0,completed=0,tries=0")
              .bind(f.id,bout.id,body.skill).run();
            session = { fighter_id:f.id,bout_id:bout.id,skill:body.skill,attempts:0,failures:0,completed:0,tries:0 };
          }
          const extraToken=(session.tries||0)>=3 ? await db.prepare("SELECT id FROM holiday_reward_inventory WHERE username=? AND reward='extra_training' AND used=0 ORDER BY id LIMIT 1").bind(me.username).first<any>() : null;
          if (session.completed || ((session.tries||0)>=3 && !extraToken)) return bad("Лимит тренировок на этот кард исчерпан");
          if (extraToken) await db.prepare("UPDATE holiday_reward_inventory SET used=1 WHERE id=?").bind(extraToken.id).run();
          if ((session.tries||0) > 0 && session.skill !== body.skill) return bad("Навык уже выбран на этот кард");
          await db.prepare("UPDATE training_sessions SET skill=?,tries=tries+1,attempts=0,failures=0,updated_at=datetime('now') WHERE fighter_id=?")
            .bind(body.skill,f.id).run();
          return json({ ok:true, skill:body.skill, tries:(session.tries||0)+1, remaining:Math.max(0,3-(session.tries||0)) });
        }

        case "/api/training/finish": {
          const f = await myFighter(env, me.username);
          const session = await db.prepare("SELECT * FROM training_sessions WHERE fighter_id=?").bind(f.id).first<any>();
          const bout = await db.prepare("SELECT * FROM bouts WHERE id=? AND page=0 AND winner_id IS NULL AND cancelled=0 AND (a_id=? OR b_id=?)").bind(session?.bout_id,f.id,f.id).first<any>();
          if (!session || !bout || session.completed) return bad("Тренировка недоступна");
          const skill = session.skill;
          const fails = Math.max(0,Math.min(10,Number(body.failures)||0));
          const success = body.success === true && fails <= 3;
          if (!success) {
            await db.prepare("UPDATE training_sessions SET failures=?,attempts=10,updated_at=datetime('now') WHERE fighter_id=?").bind(fails,f.id).run();
            return json({ ok:true, success:false, tries_left:Math.max(0,3-session.tries) });
          }
          const col = ({strike:"strike",defence:"defence",grap:"grap",stam:"stam"} as any)[skill];
          const boost = JSON.stringify({ skill, amount:2, bout_id:bout.id });
          await db.batch([
            db.prepare(`UPDATE fighters SET ${col}=MIN(100,${col}+2), boost=? WHERE id=?`).bind(boost,f.id),
            db.prepare("UPDATE training_sessions SET completed=1,attempts=10,failures=?,updated_at=datetime('now') WHERE fighter_id=?").bind(fails,f.id)
          ]);
          return json({ ok:true, success:true, skill, bonus:2 });
        }


        case "/api/weight-category/add": {
          need(admin);
          const title=String(body.title||"").trim();
          const key=String(body.key||"").trim().toLowerCase().replace(/[^a-z0-9_-]/g,"");
          if (!title || !key || key.length>30) return bad("Укажите название и короткий идентификатор категории");
          try { await db.prepare("INSERT INTO weight_categories(key,title) VALUES (?,?)").bind(key,title).run(); } catch { return bad("Такая категория уже существует"); }
          return json({ok:true});
        }
        case "/api/fighter/category-request": {
          const f=await myFighter(env,me.username);
          const cats=(await db.prepare("SELECT key FROM weight_categories ORDER BY rowid").all()).results as any[];
          const idx=cats.findIndex(x=>x.key===f.div), next=cats[idx+1]?.key;
          if (!next) return bad("Для этой категории нет следующего веса");
          const pending=await db.prepare("SELECT id FROM category_requests WHERE fighter_id=? AND status='pending'").bind(f.id).first();
          if (pending) return bad("Заявка уже отправлена");
          await db.prepare("INSERT INTO category_requests(fighter_id,from_div,to_div) VALUES (?,?,?)").bind(f.id,f.div,next).run();
          await db.prepare("INSERT INTO notifications(text) VALUES (?)").bind("Боец "+f.name+" хочет подняться в весе: "+next).run();
          return json({ok:true});
        }
        case "/api/admin/category-request": {
          need(admin);
          const req=await db.prepare("SELECT * FROM category_requests WHERE id=? AND status='pending'").bind(Number(body.id)).first<any>();
          if (!req || !["approve","reject"].includes(body.action)) return bad("Заявка не найдена");
          if (body.action==="approve") await db.prepare("UPDATE fighters SET div=?,unranked=1,rank=999 WHERE id=?").bind(req.to_div,req.fighter_id).run();
          await db.prepare("UPDATE category_requests SET status=? WHERE id=?").bind(body.action==="approve"?"approved":"rejected",req.id).run();
          const owner=await db.prepare("SELECT owner,name FROM fighters WHERE id=?").bind(req.fighter_id).first<any>();
          const user=owner?.owner ? await db.prepare("SELECT tg_id FROM users WHERE username=?").bind(owner.owner).first<any>() : null;
          if(user?.tg_id) await tg(env,"sendMessage",{chat_id:user.tg_id,text:body.action==="approve"?"Заявка на повышение весовой категории одобрена. Ты перемещён в раздел «Вне рейтинга».":"Заявка на повышение весовой категории отклонена."});
          return json({ok:true});
        }
        case "/api/admin/bmf": {
          need(admin);
          await db.batch([db.prepare("UPDATE fighters SET bmf_champion=0"),db.prepare("UPDATE fighters SET bmf_champion=1 WHERE id=?").bind(Number(body.fighter_id))]);
          return json({ok:true});
        }
        case "/api/camp/template": {
          need(admin);
          const template=String(body.template||"").trim();
          if(!template || template.length>12000) return bad("Шаблон должен содержать от 1 до 12000 символов");
          await db.prepare("INSERT INTO camp_ai_templates(id,template,updated_by,updated_at) VALUES(1,?,?,datetime('now')) ON CONFLICT(id) DO UPDATE SET template=excluded.template,updated_by=excluded.updated_by,updated_at=datetime('now')").bind(template,me.username).run();
          return json({ok:true});
        }
        case "/api/camp/select": {
          need(admin);
          const boutId=Number(body.bout_id), fighterId=Number(body.fighter_id), selected=body.selected===true;
          const bout=await db.prepare("SELECT id,a_id,b_id,importance FROM bouts WHERE id=? AND page=0 AND cancelled=0 AND winner_id IS NULL AND method IS NULL").bind(boutId).first<any>();
          if(!bout || !["main","co-main","main event","co-main event","главный бой","со-главный бой"].includes(String(bout.importance||"").toLowerCase())) return bad("Выбрать можно только участников главного или соглавного боя");
          if(fighterId!==Number(bout.a_id) && fighterId!==Number(bout.b_id)) return bad("Боец не участвует в этом бою");
          if(selected) await db.prepare("INSERT OR IGNORE INTO camp_ai_participants(bout_id,fighter_id,selected_by) VALUES(?,?,?)").bind(boutId,fighterId,me.username).run();
          else await db.prepare("DELETE FROM camp_ai_participants WHERE bout_id=? AND fighter_id=?").bind(boutId,fighterId).run();
          return json({ok:true,selected});
        }
        case "/api/camp/ai-submit": {
          const f=await myFighter(env,me.username);
          const bout=await db.prepare("SELECT id,importance,a_id,b_id FROM bouts WHERE page=0 AND cancelled=0 AND winner_id IS NULL AND method IS NULL AND (a_id=? OR b_id=?) ORDER BY id DESC LIMIT 1").bind(f.id,f.id).first<any>();
          if(!bout || !["main","co-main","main event","co-main event","главный бой","со-главный бой"].includes(String(bout.importance||"").toLowerCase())) return bad("Проверка доступна участникам главного и соглавного боя");
          const selected=await db.prepare("SELECT 1 FROM camp_ai_participants WHERE bout_id=? AND fighter_id=?").bind(bout.id,f.id).first();
          if(!selected) return bad("Администратор ещё не выбрал тебя для весогонки");
          const tactic=String(body.tactic||"").trim();
          if(tactic.length<20 || tactic.length>6000) return bad("Тактика должна содержать от 20 до 6000 символов");
          const opponentId=Number(bout.a_id)===Number(f.id)?Number(bout.b_id):Number(bout.a_id);
          const opponent=await db.prepare("SELECT id,name,record,strike,defence,grap,stam,champion,div FROM fighters WHERE id=?").bind(opponentId).first<any>();
          if(!opponent) return bad("Не удалось найти соперника");
          const template=await db.prepare("SELECT template FROM camp_ai_templates WHERE id=1").first<any>();
          if(!template?.template) return bad("Администратор ещё не внёс шаблон симуляции");
          const prompt="Сымитируй вымышленный бой VTTK KOMBAT по данным ниже. Это только спортивная игровая симуляция. Не давай реальных инструкций по снижению веса, обезвоживанию, голоданию, сауне или медицинским действиям. Учитывай навыки обоих бойцов и тактику отправителя. Верни только JSON: score (0-100 оценка тактики), weight_cut (краткая игровая оценка готовности), condition (состояние бойца в симуляции), recovery (оценка восстановления в рамках игры), winner_id (только один из указанных ID), method (KO/TKO/SUB/DEC), round (1-5), simulation (связный текст симуляции боя с ключевыми эпизодами). Не выдумывай третьих участников.\nШАБЛОН КРИТЕРИЕВ:\n"+template.template+"\nБОЙ: "+f.name+" (ID "+f.id+", рекорд "+f.record+", удар "+f.strike+", защита "+f.defence+", борьба "+f.grap+", выносливость "+f.stam+") против "+opponent.name+" (ID "+opponent.id+", рекорд "+opponent.record+", удар "+opponent.strike+", защита "+opponent.defence+", борьба "+opponent.grap+", выносливость "+opponent.stam+").\nТАКТИКА "+f.name+":\n"+tactic;
          let response:any;
          try {
            response=await env.AI.run("@cf/meta/llama-3.1-8b-instruct",{
              messages:[{role:"system",content:"Ты симулятор вымышленных спортивных боёв. Возвращай только корректный JSON. Не давай реальных советов по весогонке."},{role:"user",content:prompt}],
              response_format:{type:"json_object"},temperature:0.35,max_tokens:1200
            });
          } catch(error) {
            console.error("Fight simulation AI failed",error);
            return bad("ИИ временно не ответил. Повтори отправку позже.",502);
          }
          const payload=response?.response ?? response?.result?.response ?? response?.choices?.[0]?.message?.content ?? response?.result?.choices?.[0]?.message?.content;
          let simulation:any;
          try {
            if(payload && typeof payload==="object") simulation=payload;
            else {
              const match=String(payload||"").match(/\{[\s\S]*\}/);
              if(!match) throw new Error("empty model response");
              simulation=JSON.parse(match[0]);
            }
          } catch(error) {
            console.error("Invalid fight simulation payload",error);
            return bad("ИИ вернул некорректную симуляцию. Повтори отправку.",502);
          }
          simulation.score=Math.max(0,Math.min(100,Math.round(Number(simulation.score)||0)));
          simulation.winner_id=[Number(f.id),opponentId].includes(Number(simulation.winner_id))?Number(simulation.winner_id):(Number(f.strike)+Number(f.defence)+Number(f.grap)+Number(f.stam)>=Number(opponent.strike)+Number(opponent.defence)+Number(opponent.grap)+Number(opponent.stam)?Number(f.id):opponentId);
          simulation.method=["KO","TKO","SUB","DEC"].includes(String(simulation.method).toUpperCase())?String(simulation.method).toUpperCase():"DEC";
          simulation.round=Math.max(1,Math.min(5,Math.round(Number(simulation.round)||3)));
          for(const key of ["weight_cut","condition","recovery","simulation"]) simulation[key]=String(simulation[key]||"").slice(0,key==="simulation"?2500:700);
          const winner=simulation.winner_id===Number(f.id)?f:opponent;
          const report={...simulation,fighter:f.name,opponent:opponent.name};
          await db.prepare("INSERT INTO camp_ai_reviews(fighter_id,bout_id,username,tactic,plan,result) VALUES(?,?,?,?,?,?) ON CONFLICT(fighter_id,bout_id) DO UPDATE SET tactic=excluded.tactic,plan='',result=excluded.result,created_at=datetime('now')").bind(f.id,bout.id,me.username,tactic,"",JSON.stringify(report)).run();
          const admins=(await db.prepare("SELECT tg_id FROM users WHERE username IN (SELECT username FROM admin_roles WHERE role IN ('owner','chief_admin','admin')) AND tg_id IS NOT NULL").all()).results as any[];
          const textReport="VTTK KOMBAT · ГОТОВАЯ СИМУЛЯЦИЯ\n"+f.name+" — "+opponent.name+"\n\nПобедитель: "+winner.name+"\nМетод: "+simulation.method+" · Раунд: "+simulation.round+"\nОценка тактики: "+simulation.score+"/100\nВесогонка: "+simulation.weight_cut+"\nСостояние: "+simulation.condition+"\nВосстановление: "+simulation.recovery+"\n\nХОД БОЯ\n"+simulation.simulation+"\n\nОтправил: @"+me.username;
          let delivered=0;
          for(const a of admins) {
            try {
              const sent=await fetch("https://api.telegram.org/bot"+env.BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:a.tg_id,text:textReport.slice(0,4000)})});
              const payload:any=await sent.json().catch(()=>null);
              if(sent.ok && payload?.ok) delivered++;
              else console.error("Telegram simulation delivery failed",a.tg_id,payload);
            } catch(error) { console.error("Telegram simulation delivery failed",a.tg_id,error); }
          }
          return json({ok:true,simulation:report,sent_to_admins:delivered});
        }
        case "/api/camp/draft": {
          const f=await myFighter(env,me.username);
          const bout=await db.prepare("SELECT id FROM bouts WHERE page=0 AND cancelled=0 AND winner_id IS NULL AND method IS NULL AND (a_id=? OR b_id=?) ORDER BY id DESC LIMIT 1").bind(f.id,f.id).first<any>();
          if (!bout) return bad("Весогонка откроется после назначения активного боя");
          const plan=Array.isArray(body.plan)?body.plan:[], sections=["training","nutrition","recovery","rest"];
          if (plan.length>4 || new Set(plan.map((x:any)=>x.section)).size!==plan.length || plan.some((x:any)=>!sections.includes(x.section) || typeof x.choice!=="string")) return bad("Некорректный черновик плана");
          await db.prepare("INSERT INTO fighter_camp_plans(fighter_id,bout_id,plan,status,result) VALUES (?,?,?,'draft',NULL) ON CONFLICT(fighter_id) DO UPDATE SET bout_id=excluded.bout_id,plan=excluded.plan,status='draft',result=NULL,updated_at=datetime('now')").bind(f.id,bout.id,JSON.stringify(plan)).run();
          return json({ok:true});
        }
        case "/api/camp/plan": {
          const f=await myFighter(env,me.username);
          const bout=await db.prepare("SELECT id FROM bouts WHERE page=0 AND cancelled=0 AND winner_id IS NULL AND method IS NULL AND (a_id=? OR b_id=?) ORDER BY id DESC LIMIT 1").bind(f.id,f.id).first<any>();
          if (!bout) return bad("Весогонка откроется после назначения боя");
          const plan=Array.isArray(body.plan)?body.plan:[], sections=["training","nutrition","recovery","rest"];
          if (plan.length!==4 || new Set(plan.map((x:any)=>x.section)).size!==4 || sections.some(s=>!plan.some((x:any)=>x.section===s && typeof x.choice==="string"))) return bad("Составьте план из четырёх разных разделов");
          await db.prepare("INSERT INTO fighter_camp_plans(fighter_id,bout_id,plan,status,result) VALUES (?,?,?,'planned',NULL) ON CONFLICT(fighter_id) DO UPDATE SET bout_id=excluded.bout_id,plan=excluded.plan,status='planned',result=NULL,updated_at=datetime('now')").bind(f.id,bout.id,JSON.stringify(plan)).run();
          return json({ok:true});
        }
        case "/api/camp/start-run": {
          const f=await myFighter(env,me.username);
          const plan=await db.prepare("SELECT * FROM fighter_camp_plans WHERE fighter_id=?").bind(f.id).first<any>();
          const bout=await db.prepare("SELECT id FROM bouts WHERE id=? AND page=0 AND winner_id IS NULL AND method IS NULL AND cancelled=0 AND (a_id=? OR b_id=?)").bind(plan?.bout_id,f.id,f.id).first<any>();
          if (!plan || !bout || plan.status!=="planned") return bad("Сначала сохраните план весогонки");
          await db.prepare("UPDATE fighter_camp_plans SET status='in_progress',progress=?,updated_at=datetime('now') WHERE fighter_id=?").bind(JSON.stringify({stage:0,results:[]}),f.id).run();
          return json({ok:true});
        }
        case "/api/camp/progress": {
          const f=await myFighter(env,me.username);
          const plan=await db.prepare("SELECT * FROM fighter_camp_plans WHERE fighter_id=?").bind(f.id).first<any>();
          if (!plan || plan.status!=="in_progress") return bad("Активная весогонка не найдена");
          const stage=Math.max(0,Math.min(3,Math.floor(Number(body.stage)||0)));
          const results=Array.isArray(body.results)?body.results:[];
          if (results.length!==stage || results.some((x:any)=>!["excellent","average","poor"].includes(x.grade) || !["training","nutrition","recovery","rest"].includes(x.section))) return bad("Некорректный прогресс весогонки");
          await db.prepare("UPDATE fighter_camp_plans SET progress=?,updated_at=datetime('now') WHERE fighter_id=?").bind(JSON.stringify({stage,results}),f.id).run();
          return json({ok:true});
        }
        case "/api/camp/finish": {
          const f=await myFighter(env,me.username), plan=await db.prepare("SELECT * FROM fighter_camp_plans WHERE fighter_id=?").bind(f.id).first<any>();
          const bout=await db.prepare("SELECT * FROM bouts WHERE id=? AND winner_id IS NULL AND method IS NULL AND cancelled=0").bind(plan?.bout_id).first<any>();
          if (!plan || !bout || !["planned","in_progress"].includes(plan.status)) return bad("Сначала составьте план весогонки");
          const results=Array.isArray(body.results)?body.results:[];
          if (results.length!==4) return bad("Нужно пройти все четыре игровых этапа");
          const counts:any={excellent:0,average:0,poor:0};
          for (const x of results) if (x.grade in counts) counts[x.grade]++;
          const outcome=counts.poor>counts.average && counts.poor>counts.excellent?"poor":counts.excellent>counts.average && counts.excellent>counts.poor?"excellent":"average";
          await db.prepare("UPDATE fighter_camp_plans SET status='completed',result=?,progress=?,updated_at=datetime('now') WHERE fighter_id=?") .bind(JSON.stringify({counts,outcome}),JSON.stringify({stage:4,results}),f.id).run();
          const side=bout.a_id===f.id?"a":"b";
          await db.prepare("UPDATE bouts SET weighin_status=?,weighin_"+side+"=? WHERE id=?").bind(outcome,outcome==="average"?"1.5kg":outcome==="poor"?"3kg":"ok",bout.id).run();
          return json({ok:true,outcome,counts});
        }


        case "/api/camp/ready": {
          const f=await myFighter(env,me.username);
          const plan=await db.prepare("SELECT * FROM fighter_camp_plans WHERE fighter_id=?").bind(f.id).first<any>();
          if (!plan || plan.status!=="completed") return bad("Сначала завершите весогонку");
          const bout=await db.prepare("SELECT * FROM bouts WHERE id=? AND winner_id IS NULL AND cancelled=0").bind(plan.bout_id).first<any>();
          if (!bout) return bad("Бой уже недоступен");
          const side=bout.a_id===f.id?"a":"b";
          if (body.ready===false) {
            await db.prepare("UPDATE bouts SET cancelled=1,weighin_"+side+"='not_ready' WHERE id=?").bind(bout.id).run();
            await db.prepare("INSERT INTO notifications(text) VALUES (?)").bind("Боец "+f.name+" отказался выходить на бой после плохой весогонки. Бой отменён.").run();
            return json({ok:true,cancelled:true});
          }
          await db.prepare("UPDATE bouts SET weighin_"+side+"='poor_ready' WHERE id=?").bind(bout.id).run();
          return json({ok:true,ready:true});
        }
        case "/api/admin/weighin/approve": {
          need(admin);
          const bout=await db.prepare("SELECT * FROM bouts WHERE id=?").bind(Number(body.bout_id)).first<any>();
          if (!bout) return bad("Бой не найден");
          const side=Number(body.fighter_id)===bout.a_id?"a":Number(body.fighter_id)===bout.b_id?"b":null;
          if (!side) return bad("Боец не участвует в этом бою");
          await db.prepare("UPDATE bouts SET weighin_"+side+"='admin_approved' WHERE id=?").bind(bout.id).run();
          const fighter=await db.prepare("SELECT owner,name FROM fighters WHERE id=?").bind(Number(body.fighter_id)).first<any>();
          const user=fighter?.owner ? await db.prepare("SELECT tg_id FROM users WHERE username=?").bind(fighter.owner).first<any>() : null;
          if(user?.tg_id) await tg(env,"sendMessage",{chat_id:user.tg_id,text:"Администратор подтвердил твой допуск к бою без прохождения игровой весогонки."});
          return json({ok:true});
        }
        case "/api/camp/start": {
          const f = await myFighter(env, me.username);
          const active = await db.prepare("SELECT id FROM fighter_camps WHERE fighter_id=? AND status IN ('active','admitted')").bind(f.id).first();
          if (active) return bad("У бойца уже есть активный лагерь");
          await db.prepare("INSERT INTO fighter_camps (fighter_id,div,stage,status) VALUES (?,?,0,'active')").bind(f.id,f.div).run();
          return json({ok:true});
        }
        case "/api/camp/advance": {
          const f = await myFighter(env, me.username);
          const camp = await db.prepare("SELECT * FROM fighter_camps WHERE fighter_id=? AND status='active' ORDER BY id DESC LIMIT 1").bind(f.id).first<any>();
          if (!camp) return bad("Сначала начните лагерь");
          if (camp.stage >= 3) return bad("Все этапы завершены. Пройдите взвешивание");
          await db.prepare("UPDATE fighter_camps SET stage=stage+1,updated_at=datetime('now') WHERE id=?").bind(camp.id).run();
          return json({ok:true,stage:camp.stage+1});
        }
        case "/api/camp/weighin": {
          const f = await myFighter(env, me.username);
          const camp = await db.prepare("SELECT * FROM fighter_camps WHERE fighter_id=? AND status='active' ORDER BY id DESC LIMIT 1").bind(f.id).first<any>();
          if (!camp || camp.stage < 3) return bad("Сначала завершите три этапа лагеря");
          if (camp.div !== f.div) return bad("Категория бойца изменилась. Начните новый лагерь");
          await db.prepare("UPDATE fighter_camps SET status='admitted',weighed_at=datetime('now'),updated_at=datetime('now') WHERE id=?").bind(camp.id).run();
          return json({ok:true,status:"admitted"});
        }
        case "/api/history": {
          const r = await db.prepare("SELECT * FROM history WHERE fighter_id=? ORDER BY id DESC").bind(body.id).all();
          return json(r.results);
        }

        case "/api/admin/history/add": {
          need(admin);
          const fighter = await db.prepare("SELECT id FROM fighters WHERE id=?").bind(body.id).first();
          if (!fighter || !String(body.opponent || "").trim()) return bad("Укажите бойца и соперника");
          if (!["Победа", "Поражение", "Ничья"].includes(body.result)) return bad("Неверный итог");
          if (!["TKO", "KO", "SUB", "DEC", "SQ", "DRAW"].includes(body.method)) return bad("Неверный способ");
          await db.prepare(
            "INSERT INTO history (fighter_id,opponent,win,method,round,time) VALUES (?,?,?,?,?,?)"
          ).bind(body.id, String(body.opponent).trim(), body.result === "Победа" ? 1 : body.result === "Поражение" ? 0 : 2,
            body.method, String(body.round || ""), String(body.time || "")).run();
          return json({ ok: true });
        }

        case "/api/admin/history/update": {
          need(admin);
          const id=Number(body.id);
          if (!Number.isInteger(id) || !String(body.opponent||"").trim()) return bad("Укажите запись и соперника");
          if (!["Победа","Поражение","Ничья"].includes(body.result)) return bad("Неверный итог");
          if (!["TKO","KO","SUB","DEC","SQ","DRAW"].includes(body.method)) return bad("Неверный способ");
          await db.prepare("UPDATE history SET opponent=?,win=?,method=?,round=?,time=? WHERE id=?")
            .bind(String(body.opponent).trim(),body.result==="Победа"?1:body.result==="Поражение"?0:2,body.method,String(body.round||""),String(body.time||""),id).run();
          return json({ok:true});
        }
        case "/api/admin/history/delete": {
          need(admin);
          await db.prepare("DELETE FROM history WHERE id=?").bind(body.id).run();
          return json({ ok: true });
        }

        case "/api/quests/claim": {
          const q = await db.prepare("SELECT * FROM quests WHERE username=? AND day=? AND key=?")
            .bind(me.username, today(), body.key).first<any>();
          if (!q?.done || q.claimed) return bad("Недоступно");
          const reward = QUESTS.find(x => x[0] === body.key)![2];
          const f = await myFighter(env, me.username);
          await db.batch([
            db.prepare("UPDATE quests SET claimed=1 WHERE username=? AND day=? AND key=?").bind(me.username, today(), body.key),
            db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(reward, f.id)
          ]);
          return json({ ok: true, reward });
        }

        case "/api/hall": return json((await db.prepare("SELECT * FROM hall ORDER BY id DESC").all()).results);
        case "/api/hall/add": {
          need(admin);
          await db.prepare("INSERT INTO hall (username,dossier) VALUES (?,?)").bind(body.username, body.dossier).run();
          return json({ ok: true });
        }

        case "/api/admin/bonus": {
          need(admin);
          await db.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(Math.floor(body.amount), body.id).run();
          return json({ ok: true });
        }

        case "/api/admin/injury": {
          need(admin);
          const map: Record<string, [number, number]> = { light: [1, 20000], medium: [2, 25000], heavy: [3, 50000] };
          const [miss, price] = map[body.severity] || map.light;
          await db.prepare(
            "INSERT INTO injuries (fighter_id,type,severity,miss,price) VALUES (?,?,?,?,?) " +
            "ON CONFLICT(fighter_id) DO UPDATE SET type=excluded.type,severity=excluded.severity,miss=excluded.miss,price=excluded.price"
          ).bind(body.id, body.type, body.severity, miss, price).run();
          return json({ ok: true });
        }

        case "/api/injury/heal": {
          const f = await myFighter(env, me.username);
          const target = admin && body.id ? body.id : f.id;
          const inj = await db.prepare("SELECT * FROM injuries WHERE fighter_id=?").bind(target).first<any>();
          if (!inj) return bad("Нет травмы");
          if (!admin) {
            if (inj.automatic) return bad("Эту травму можно снять только после автоматического срока пропуска турниров");
            if (f.balance < inj.price) return bad("Недоступно: недостаточно средств");
            await db.prepare("UPDATE fighters SET balance=balance-? WHERE id=?").bind(inj.price, f.id).run();
          }
          await db.prepare("DELETE FROM injuries WHERE fighter_id=?").bind(target).run();
          return json({ ok: true });
        }

        case "/api/admin/settings": {
          need(admin);
          await db.prepare("UPDATE settings SET value=? WHERE key=?").bind(body.value, body.key).run();
          return json({ ok: true });
        }

        case "/api/notifications": {
          need(admin);
          return json((await db.prepare("SELECT * FROM notifications ORDER BY id DESC LIMIT 50").all()).results);
        }
        case "/api/notifications/read": {
          need(admin);
          await db.prepare("DELETE FROM notifications").run();
          return json({ok:true});
        }

        case "/api/invite": {
          const to = String(body.to || "").replace(/^@/,"").trim().toLowerCase();
          if (!to || to === me.username) return bad("Укажите другого пользователя");
          if (!["grap","spar"].includes(body.mode)) return bad("Выберите режим боя");
          const target = await db.prepare("SELECT username,tg_id,fighter_id FROM users WHERE username=?").bind(to).first<any>();
          if (!target || !target.fighter_id || !target.tg_id) return bad("Пользователь не найден или ещё не запускал бота VTTK");
          const mine = await db.prepare("SELECT fighter_id FROM users WHERE username=?").bind(me.username).first<any>();
          if (!mine?.fighter_id) return bad("Сначала выберите бойца");
          const id = crypto.randomUUID();
          const modeName = body.mode === "spar" ? "спарринг" : "схватку";
          await db.prepare("INSERT INTO challenges (id,from_user,to_user,mode,status) VALUES (?,?,?,?, 'pending')")
            .bind(id,me.username,target.username,body.mode).run();
          const sent = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
            method:"POST", headers:{"content-type":"application/json"},
            body:JSON.stringify({chat_id:target.tg_id,
              text:`🥊 @${me.username} вызывает вас на ${modeName} в VTTK KOMBAT.`,
              reply_markup:{inline_keyboard:[[
                {text:"Принять бой",callback_data:"challenge:accept:"+id},
                {text:"Отклонить",callback_data:"challenge:decline:"+id}
              ]]}})
          });
          const result:any=await sent.json().catch(()=>({}));
          if (!result.ok) {
            await db.prepare("DELETE FROM challenges WHERE id=?").bind(id).run();
            return bad("Не удалось отправить приглашение. Пользователь должен сначала открыть бота VTTK в Telegram.");
          }
          return json({ok:true,message:"Приглашение отправлено в Telegram"});
        }

        case "/api/challenge/pending": {
          const rows=await db.prepare("SELECT * FROM challenges WHERE status='accepted' AND (from_user=? OR to_user=?) ORDER BY created_at DESC")
            .bind(me.username,me.username).all<any>();
          const id=env.ROOM.idFromName("global");
          const room=env.ROOM.get(id);
          const results=[];
          for (const ch of rows.results as any[]) {
            const res=await room.fetch("https://do/start-match",{method:"POST",body:JSON.stringify(ch)});
            const data=await res.json<any>();
            if(data.started) await db.prepare("UPDATE challenges SET status='started' WHERE id=? AND status='accepted'").bind(ch.id).run();
            results.push({id:ch.id,...data});
          }
          return json(results);
        }

        case "/api/fight/bot": {
          if (!["grap","spar"].includes(body.mode)) return bad("Выберите режим");
          const f=await myFighter(env,me.username);
          const id=env.ROOM.idFromName("global");
          const res=await env.ROOM.get(id).fetch("https://do/bot-start",{method:"POST",body:JSON.stringify({username:me.username,mode:body.mode})});
          return new Response(res.body,{status:res.status,headers:{"content-type":"application/json"}});
        }

        case "/api/fight/done": {   // итог боя пришёл из Durable Object через клиента
          await markQuest(env, me.username, body.mode === "spar" ? "spar" : "grap");
          if (body.opponentFighterId && body.rate) {
            const col = body.rate === "up" ? "rep_up" : "rep_down";
            await db.prepare(`UPDATE fighters SET ${col}=${col}+1 WHERE id=?`).bind(body.opponentFighterId).run();
          }
          return json({ ok: true });
        }

        case "/api/quest/visit": { await markQuest(env, me.username, body.key); return json({ ok: true }); }
      }
      return bad("Not found", 404);
    } catch (e: any) {
      return bad(e.message === "forbidden" ? "Недоступно" : String(e.message), e.message === "forbidden" ? 403 : 500);
    }
  }
};

async function myFighter(env: Env, username: string) {
  const u = await env.DB.prepare("SELECT fighter_id FROM users WHERE username=?").bind(username).first<any>();
  const f = await env.DB.prepare("SELECT * FROM fighters WHERE id=?").bind(u?.fighter_id).first<any>();
  if (!f) throw new Error("Боец не выбран");
  return f;
}

async function markQuest(env: Env, username: string, key: string) {
  await env.DB.prepare(
    "INSERT INTO quests (username,day,key,done) VALUES (?,?,?,1) " +
    "ON CONFLICT(username,day,key) DO UPDATE SET done=1"
  ).bind(username, today(), key).run();
}

async function questState(env: Env, username: string) {
  const rows = (await env.DB.prepare("SELECT * FROM quests WHERE username=? AND day=?")
    .bind(username, today()).all()).results as any[];
  return QUESTS.map(([key, title, reward]) => {
    const r = rows.find(x => x.key === key);
    return { key, title, reward, done: !!r?.done, claimed: !!r?.claimed };
  });
}

async function dailyBonus(env: Env, user: any) {
  const d = today();
  if (!user || user.last_login === d || !user.fighter_id) return null;
  const prev = user.last_login ? (Date.parse(d) - Date.parse(user.last_login)) / 86400000 : 99;
  const streak = prev === 1 ? user.streak + 1 : 1;
  const f = await env.DB.prepare("SELECT rep_up,rep_down FROM fighters WHERE id=?").bind(user.fighter_id).first<any>();
  const rep = f.rep_up > f.rep_down ? 100 : f.rep_down > f.rep_up ? -100 : 0;
  const amount = (streak >= 7 ? 1500 : 500) + rep;
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET last_login=?, streak=? WHERE username=?").bind(d, streak, user.username),
    env.DB.prepare("UPDATE fighters SET balance=balance+? WHERE id=?").bind(amount, user.fighter_id)
  ]);
  return { amount, streak };
}

async function onWebhook(req: Request, env: Env) {
  const upd = await req.json<any>().catch(() => null);
  const text = upd?.message?.text || "";
  const chat = upd?.message?.chat?.id;
  if (chat && text.startsWith("/start")) {
    await tg(env, "sendMessage", { chat_id:chat, text:"Добро пожаловать в VTTK KOMBAT. Откройте приложение кнопкой меню." });
  }
  const cb=upd?.callback_query;
  if(cb?.data?.startsWith("challenge:")) {
    const [,action,id]=cb.data.split(":");
    const q=await env.DB.prepare("SELECT * FROM challenges WHERE id=? AND status='pending'").bind(id).first<any>();
    if(!q || String(cb.from?.username||"").toLowerCase()!==q.to_user) {
      await tg(env,"answerCallbackQuery",{callback_query_id:cb.id,text:"Приглашение уже недоступно"});
      return;
    }
    const accepted=action==="accept";
    await env.DB.prepare("UPDATE challenges SET status=? WHERE id=? AND status='pending'").bind(accepted?"accepted":"declined",id).run();
    await tg(env,"answerCallbackQuery",{callback_query_id:cb.id,text:accepted?"Бой принят":"Приглашение отклонено"});
    await tg(env,"sendMessage",{chat_id:chat||cb.message?.chat?.id,text:accepted
      ?"Вы приняли вызов. Откройте VTTK KOMBAT, чтобы начать бой."
      :"Вы отклонили приглашение."});
    const from=await env.DB.prepare("SELECT tg_id FROM users WHERE username=?").bind(q.from_user).first<any>();
    if(from?.tg_id) await tg(env,"sendMessage",{chat_id:from.tg_id,text:accepted
      ?`@ ${q.to_user} принял ваш вызов. Откройте VTTK KOMBAT вместе, чтобы начать.`.replace("@ ","@")
      :`@${q.to_user} отклонил ваш вызов.`});
  }
}

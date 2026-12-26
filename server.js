const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const QRCode = require("qrcode");

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PIN = process.env.DEVRIYE_ADMIN_PIN || "2468";
const SESSION_DAYS = 7;
const db = new DatabaseSync(path.join(ROOT, "devriye.sqlite"));

db.exec(`
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS watch_sites (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  area_id TEXT,
  latitude REAL,
  longitude REAL,
  qr_token TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS watch_assignments (
  user_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  assigned_at TEXT NOT NULL,
  PRIMARY KEY(user_id, site_id),
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(site_id) REFERENCES watch_sites(id)
);
CREATE TABLE IF NOT EXISTS verifications (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  verified_at TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  source_ip TEXT,
  user_agent TEXT,
  FOREIGN KEY(site_id) REFERENCES watch_sites(id),
  FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS patrol_runs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'started',
  started_at TEXT NOT NULL,
  finished_at TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS patrol_progress (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  sequence_number INTEGER NOT NULL,
  checked_at TEXT NOT NULL,
  FOREIGN KEY(run_id) REFERENCES patrol_runs(id),
  FOREIGN KEY(site_id) REFERENCES watch_sites(id),
  UNIQUE(run_id, site_id)
);
CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  record_number TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  location TEXT,
  site_id TEXT,
  photo_name TEXT,
  photo_type TEXT,
  photo_data TEXT,
  status TEXT NOT NULL DEFAULT 'Yeni',
  review_note TEXT,
  reported_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY(user_id) REFERENCES users(id),
  FOREIGN KEY(site_id) REFERENCES watch_sites(id)
);
CREATE INDEX IF NOT EXISTS idx_verifications_site ON verifications(site_id, verified_at);
CREATE INDEX IF NOT EXISTS idx_verifications_user ON verifications(user_id, verified_at);
`);

const watchSiteColumns = db.prepare(`PRAGMA table_info(watch_sites)`).all();
if (!watchSiteColumns.some(column => column.name === "type")) {
  db.exec(`ALTER TABLE watch_sites ADD COLUMN type TEXT NOT NULL DEFAULT 'icer-kusak'`);
}

const adminId = "admin";
db.prepare(`INSERT OR IGNORE INTO users(id,name,role,active,created_at) VALUES(?,?,?,?,?)`)
  .run(adminId, "Yonetici", "admin", 1, new Date().toISOString());

function json(res, status, value) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(value));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 7_000_000) {
        req.destroy();
        reject(new Error("Request too large"));
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch { reject(new Error("Invalid JSON")); }
    });
  });
}

function parseCookies(req) {
  const cookies = {};
  for (const part of (req.headers.cookie || "").split(";")) {
    const index = part.indexOf("=");
    if (index > -1) cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return cookies;
}

function auth(req) {
  const token = parseCookies(req).devriye_session;
  if (!token) return null;
  const row = db.prepare(`
    SELECT s.token,s.role,s.expires_at,u.id,u.name,u.active
    FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token=? AND s.expires_at>?
  `).get(token, new Date().toISOString());
  if (!row || !row.active) return null;
  return { token: row.token, role: row.role, id: row.id, name: row.name };
}

function requireAuth(req, res) {
  const actor = auth(req);
  if (!actor) {
    json(res, 401, { error: "Oturum bulunamadı veya süresi dolmuş." });
    return null;
  }
  return actor;
}

function requireAdmin(req, res) {
  const actor = requireAuth(req, res);
  if (!actor) return null;
  if (actor.role !== "admin") {
    json(res, 403, { error: "Yönetici yetkisi gereklidir." });
    return null;
  }
  return actor;
}

function siteForUser(userId, siteId) {
  return db.prepare(`
    SELECT s.* FROM watch_sites s
    JOIN watch_assignments a ON a.site_id=s.id
    WHERE s.id=? AND s.active=1 AND a.user_id=?
  `).get(siteId, userId);
}

function getUserSites(userId) {
  return db.prepare(`
    SELECT s.* FROM watch_sites s
    WHERE s.active=1
    ORDER BY s.name
  `).all();
}

function safeFile(file) {
  const resolved = path.resolve(ROOT, file);
  return resolved.startsWith(ROOT + path.sep) ? resolved : null;
}

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".PNG": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json"
};

async function handleApi(req, res, url) {
  const method = req.method;

  if (url.pathname === "/api/auth/login" && method === "POST") {
    const body = await readBody(req);
    if (body.role === "admin") {
      if (String(body.pin || "") !== ADMIN_PIN) return json(res, 401, { error: "PIN hatalı." });
      const token = crypto.randomBytes(32).toString("hex");
      const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
      db.prepare(`INSERT INTO sessions(token,user_id,role,expires_at,created_at) VALUES(?,?,?,?,?)`)
        .run(token, adminId, "admin", expires, new Date().toISOString());
      res.setHeader("Set-Cookie", `devriye_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`);
      return json(res, 200, { role: "admin", name: "Yonetici" });
    }

    const name = String(body.name || "").trim().replace(/\s+/g, " ");
    if (!name) return json(res, 400, { error: "Ad soyad gereklidir." });
    let user = db.prepare(`SELECT * FROM users WHERE lower(name)=lower(?) AND role='user' AND active=1`).get(name);
    if (!user) return json(res, 403, { error: "Bu kullanıcı sisteme kayıtlı değil." });

    const token = crypto.randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + SESSION_DAYS * 86400000).toISOString();
    db.prepare(`INSERT INTO sessions(token,user_id,role,expires_at,created_at) VALUES(?,?,?,?,?)`)
      .run(token, user.id, "user", expires, new Date().toISOString());
    res.setHeader("Set-Cookie", `devriye_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`);
    return json(res, 200, { role: "user", id: user.id, name: user.name });
  }

  if (url.pathname === "/api/auth/me" && method === "GET") {
    const actor = auth(req);
    return actor ? json(res, 200, actor) : json(res, 401, { error: "Oturum yok." });
  }

  if (url.pathname === "/api/auth/logout" && method === "POST") {
    const actor = auth(req);
    if (actor) db.prepare(`DELETE FROM sessions WHERE token=?`).run(actor.token);
    res.setHeader("Set-Cookie", "devriye_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
    return json(res, 200, { ok: true });
  }

  if (url.pathname === "/api/bootstrap" && method === "POST") {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const body = await readBody(req);
    const insertUser = db.prepare(`INSERT OR IGNORE INTO users(id,name,role,active,created_at) VALUES(?,?,?,?,?)`);
    db.exec("BEGIN");
    try {
      for (const roster of (body.roster || [])) {
        const name = String(roster.name || "").trim();
        if (!name) continue;
        const id = "user-" + crypto.createHash("sha256").update(name.toLocaleLowerCase("tr-TR")).digest("hex").slice(0, 16);
        insertUser.run(id, name, "user", 1, new Date().toISOString());
      }
      for (const area of (body.areas || [])) {
        for (const checkpoint of (area.checkpoints || [])) {
          const token = crypto.randomBytes(18).toString("base64url");
          db.prepare(`
            INSERT INTO watch_sites(id,name,area_id,latitude,longitude,qr_token,active,created_at,updated_at)
            VALUES(?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET name=excluded.name,area_id=excluded.area_id,latitude=excluded.latitude,
              longitude=excluded.longitude,active=1,updated_at=excluded.updated_at
          `).run(String(checkpoint.id), String(checkpoint.name || "Kontrol noktası"),
            String(area.id), Number(checkpoint.lat || 0), Number(checkpoint.lng || 0),
            token, 1, new Date().toISOString(), new Date().toISOString());
        }
      }
      for (const [normalizedName, siteAreaId] of Object.entries(body.assignments || {})) {
        const roster = (body.roster || []).find(item => String(item.name || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR") === normalizedName);
        if (!roster) continue;
        const userId = "user-" + crypto.createHash("sha256").update(roster.name.trim().toLocaleLowerCase("tr-TR")).digest("hex").slice(0, 16);
        const area = (body.areas || []).find(item => item.id === siteAreaId);
        if (!area) continue;
        db.prepare(`DELETE FROM watch_assignments WHERE user_id=?`).run(userId);
        for (const checkpoint of (area.checkpoints || [])) {
          db.prepare(`INSERT OR IGNORE INTO watch_assignments(user_id,site_id,assigned_at) VALUES(?,?,?)`)
            .run(userId, String(checkpoint.id), new Date().toISOString());
        }
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return json(res, 200, { ok: true });
  }

  if (url.pathname === "/api/watch-sites" && method === "GET") {
    const actor = requireAuth(req, res);
    if (!actor) return;
    if (actor.role === "admin") {
      const sites = db.prepare(`SELECT * FROM watch_sites WHERE active=1 ORDER BY name`).all();
      return json(res, 200, { sites });
    }
    return json(res, 200, { sites: getUserSites(actor.id) });
  }

  const qrMatch = url.pathname.match(/^\/api\/watch-sites\/([^/]+)\/qr\.png$/);
  if (qrMatch && method === "GET") {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const site = db.prepare(`SELECT * FROM watch_sites WHERE id=? AND active=1`).get(qrMatch[1]);
    if (!site) return json(res, 404, { error: "Nöbet yeri bulunamadı." });
    const origin = `${req.headers["x-forwarded-proto"] || "http"}://${req.headers.host}`;
    const payload = `${origin}/verify.html?token=${encodeURIComponent(site.qr_token)}`;
    const png = await QRCode.toBuffer(payload, { type: "png", width: 320, margin: 2, errorCorrectionLevel: "M" });
    res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" });
    return res.end(png);
  }

  if (url.pathname === "/api/watch-sites" && method === "POST") {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const body = await readBody(req);
    const name = String(body.name || "").trim();
    if (!name) return json(res, 400, { error: "Nöbet yeri adı gereklidir." });
    const type = body.type === "dis-kusak" ? "dis-kusak" : "icer-kusak";
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    if (!Number.isFinite(latitude) || latitude < -85 || latitude > 85 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return json(res, 400, { error: "Geçerli nöbet yeri konumu gereklidir." });
    }
    const id = body.id || "site-" + crypto.randomUUID();
    const token = crypto.randomBytes(18).toString("base64url");
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO watch_sites(id,name,area_id,latitude,longitude,qr_token,type,active,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,1,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,area_id=excluded.area_id,latitude=excluded.latitude,
        longitude=excluded.longitude,type=excluded.type,active=1,updated_at=excluded.updated_at
    `).run(id, name, body.area_id || null, latitude, longitude, token, type, now, now);
    return json(res, 201, db.prepare(`SELECT * FROM watch_sites WHERE id=?`).get(id));
  }

  const watchSiteMatch = url.pathname.match(/^\/api\/watch-sites\/([^/]+)$/);
  if (watchSiteMatch && method === "PUT") {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const body = await readBody(req);
    const existing = db.prepare(`SELECT * FROM watch_sites WHERE id=? AND active=1`).get(watchSiteMatch[1]);
    if (!existing) return json(res, 404, { error: "Nöbet yeri bulunamadı." });
    const name = String(body.name || existing.name).trim();
    if (!name) return json(res, 400, { error: "Nöbet yeri adı gereklidir." });
    const type = body.type === "dis-kusak" ? "dis-kusak" : body.type === "icer-kusak" ? "icer-kusak" : existing.type;
    const latitude = body.latitude === undefined ? existing.latitude : Number(body.latitude);
    const longitude = body.longitude === undefined ? existing.longitude : Number(body.longitude);
    if (!Number.isFinite(latitude) || latitude < -85 || latitude > 85 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return json(res, 400, { error: "Geçerli nöbet yeri konumu gereklidir." });
    }
    db.prepare(`UPDATE watch_sites SET name=?,latitude=?,longitude=?,type=?,updated_at=? WHERE id=?`)
      .run(name, latitude, longitude, type, new Date().toISOString(), watchSiteMatch[1]);
    return json(res, 200, db.prepare(`SELECT * FROM watch_sites WHERE id=?`).get(watchSiteMatch[1]));
  }

  if (watchSiteMatch && method === "DELETE") {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const existing = db.prepare(`SELECT * FROM watch_sites WHERE id=? AND active=1`).get(watchSiteMatch[1]);
    if (!existing) return json(res, 404, { error: "Nöbet yeri bulunamadı." });
    db.prepare(`UPDATE watch_sites SET active=0,updated_at=? WHERE id=?`)
      .run(new Date().toISOString(), watchSiteMatch[1]);
    db.prepare(`DELETE FROM watch_assignments WHERE site_id=?`).run(watchSiteMatch[1]);
    return json(res, 200, { ok: true });
  }

  if (url.pathname === "/api/patrols" && method === "GET") {
    const actor = requireAuth(req, res);
    if (!actor) return;
    if (actor.role === "admin") {
      const runs = db.prepare(`
        SELECT r.*,u.name AS user_name,
        (SELECT COUNT(*) FROM patrol_progress p WHERE p.run_id=r.id) AS checked_count
        FROM patrol_runs r JOIN users u ON u.id=r.user_id
        ORDER BY r.started_at DESC
      `).all();
      return json(res, 200, { runs });
    }
    const runs = db.prepare(`
      SELECT r.*,(SELECT COUNT(*) FROM patrol_progress p WHERE p.run_id=r.id) AS checked_count
      FROM patrol_runs r WHERE r.user_id=? ORDER BY r.started_at DESC
    `).all(actor.id);
    return json(res, 200, { runs });
  }

  if (url.pathname === "/api/patrols" && method === "POST") {
    const actor = requireAuth(req, res);
    if (!actor || actor.role !== "user") return json(res, actor ? 403 : 401, { error: actor ? "Normal kullanıcı oturumu gereklidir." : "Oturum bulunamadı." });
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO patrol_runs(id,user_id,status,started_at,finished_at) VALUES(?,?,?,?,NULL)`)
      .run(id, actor.id, "started", now);
    return json(res, 201, { run: db.prepare(`SELECT * FROM patrol_runs WHERE id=?`).get(id) });
  }

  const patrolMatch = url.pathname.match(/^\/api\/patrols\/([^/]+)$/);
  if (patrolMatch && method === "POST") {
    const actor = requireAuth(req, res);
    if (!actor || actor.role !== "user") return json(res, actor ? 403 : 401, { error: actor ? "Normal kullanıcı oturumu gereklidir." : "Oturum bulunamadı." });
    const run = db.prepare(`SELECT * FROM patrol_runs WHERE id=? AND user_id=?`).get(patrolMatch[1], actor.id);
    if (!run) return json(res, 404, { error: "Tur bulunamadı." });
    if (run.status === "finished") return json(res, 409, { error: "Bu tur zaten tamamlanmış." });
    const body = await readBody(req);
    if (body.action === "check") {
      const siteId = String(body.site_id || "");
      const site = db.prepare(`SELECT * FROM watch_sites WHERE id=? AND active=1`).get(siteId);
      if (!site) return json(res, 404, { error: "Nöbet yeri bulunamadı." });
      const existing = db.prepare(`SELECT * FROM patrol_progress WHERE run_id=? AND site_id=?`).get(run.id, siteId);
      if (existing) return json(res, 200, { duplicate: true, progress: existing });
      const count = db.prepare(`SELECT COUNT(*) AS count FROM patrol_progress WHERE run_id=?`).get(run.id).count;
      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      db.prepare(`INSERT INTO patrol_progress(id,run_id,site_id,sequence_number,checked_at) VALUES(?,?,?,?,?)`)
        .run(id, run.id, siteId, count + 1, now);
      const progress = db.prepare(`SELECT * FROM patrol_progress WHERE run_id=? ORDER BY sequence_number`).all(run.id);
      return json(res, 201, { duplicate: false, progress });
    }
    if (body.action === "finish") {
      const now = new Date().toISOString();
      db.prepare(`UPDATE patrol_runs SET status='finished',finished_at=? WHERE id=?`).run(now, run.id);
      return json(res, 200, { run: db.prepare(`SELECT * FROM patrol_runs WHERE id=?`).get(run.id) });
    }
    return json(res, 400, { error: "Geçersiz tur işlemi." });
  }

  if (url.pathname === "/api/incidents" && method === "POST") {
    const actor = requireAuth(req, res);
    if (!actor || actor.role !== "user") return json(res, actor ? 403 : 401, { error: actor ? "Normal kullanıcı oturumu gereklidir." : "Oturum bulunamadı." });
    const body = await readBody(req);
    const type = String(body.type || "").trim();
    const severity = String(body.severity || "").trim();
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    if (!type || !severity || !title || !description) {
      return json(res, 400, { error: "Olay türü, önem derecesi, başlık ve açıklama gereklidir." });
    }
    if (body.photo_data && String(body.photo_data).length > 6_000_000) {
      return json(res, 413, { error: "Fotoğraf boyutu çok büyük." });
    }
    const id = crypto.randomUUID();
    const recordNumber = "OLY-" + new Date().toISOString().slice(0,10).replace(/-/g,"") + "-" + crypto.randomBytes(3).toString("hex").toUpperCase();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO incidents(id,record_number,user_id,type,severity,title,description,location,site_id,photo_name,photo_type,photo_data,status,review_note,reported_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `).run(id, recordNumber, actor.id, type, severity, title, description,
      body.location || null, body.site_id || null, body.photo_name || null,
      body.photo_type || null, body.photo_data || null, "Yeni", null, now, now);
    return json(res, 201, { incident: db.prepare(`
      SELECT i.*,u.name AS user_name,s.name AS site_name
      FROM incidents i JOIN users u ON u.id=i.user_id LEFT JOIN watch_sites s ON s.id=i.site_id
      WHERE i.id=?
    `).get(id) });
  }

  if (url.pathname === "/api/incidents" && method === "GET") {
    const actor = requireAuth(req, res);
    if (!actor) return;
    if (actor.role === "admin") {
      const rows = db.prepare(`
        SELECT i.*,u.name AS user_name,s.name AS site_name
        FROM incidents i JOIN users u ON u.id=i.user_id LEFT JOIN watch_sites s ON s.id=i.site_id
        ORDER BY i.reported_at DESC
      `).all();
      return json(res, 200, { incidents: rows });
    }
    const rows = db.prepare(`
      SELECT i.*,u.name AS user_name,s.name AS site_name
      FROM incidents i JOIN users u ON u.id=i.user_id LEFT JOIN watch_sites s ON s.id=i.site_id
      WHERE i.user_id=? ORDER BY i.reported_at DESC
    `).all(actor.id);
    return json(res, 200, { incidents: rows });
  }

  const incidentMatch = url.pathname.match(/^\/api\/incidents\/([^/]+)$/);
  if (incidentMatch && method === "PUT") {
    const actor = requireAdmin(req, res);
    if (!actor) return;
    const body = await readBody(req);
    const existing = db.prepare(`SELECT * FROM incidents WHERE id=?`).get(incidentMatch[1]);
    if (!existing) return json(res, 404, { error: "Bildirim bulunamadı." });
    const allowedStatus = ["Yeni","İnceleniyor","Sonuçlandırıldı"].includes(body.status);
    if (!allowedStatus) return json(res, 400, { error: "Geçersiz bildirim durumu." });
    db.prepare(`UPDATE incidents SET status=?,review_note=?,updated_at=? WHERE id=?`)
      .run(body.status, body.review_note || null, new Date().toISOString(), incidentMatch[1]);
    return json(res, 200, { incident: db.prepare(`SELECT * FROM incidents WHERE id=?`).get(incidentMatch[1]) });
  }

  if (url.pathname === "/api/verifications" && method === "POST") {
    const actor = requireAuth(req, res);
    if (!actor || actor.role !== "user") return;
    const body = await readBody(req);
    const token = String(body.token || "").trim();
    const idempotencyKey = String(body.idempotency_key || "").trim();
    if (!token || !idempotencyKey) return json(res, 400, { error: "QR tokeni ve işlem anahtarı gereklidir." });
    const site = db.prepare(`SELECT * FROM watch_sites WHERE qr_token=? AND active=1`).get(token);
    if (!site) return json(res, 404, { error: "Geçersiz veya pasif QR kodu." });

    const existingKey = db.prepare(`SELECT * FROM verifications WHERE idempotency_key=?`).get(idempotencyKey);
    if (existingKey) return json(res, 200, { ok: true, duplicate: true, verification: existingKey });
    const existingRecent = db.prepare(`
      SELECT * FROM verifications
      WHERE site_id=? AND user_id=? AND verified_at>=?
      ORDER BY verified_at DESC LIMIT 1
    `).get(site.id, actor.id, new Date(Date.now() - 5 * 60 * 1000).toISOString());
    if (existingRecent) return json(res, 200, { ok: true, duplicate: true, verification: existingRecent });

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
      db.prepare(`
        INSERT INTO verifications(id,site_id,user_id,verified_at,idempotency_key,source_ip,user_agent)
        VALUES(?,?,?,?,?,?,?)
      `).run(id, site.id, actor.id, now, idempotencyKey,
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "",
        req.headers["user-agent"] || "");
    } catch (error) {
      if (String(error.message).includes("UNIQUE")) {
        const existing = db.prepare(`SELECT * FROM verifications WHERE idempotency_key=?`).get(idempotencyKey);
        return json(res, 200, { ok: true, duplicate: true, verification: existing });
      }
      throw error;
    }
    return json(res, 201, { ok: true, duplicate: false, verification: db.prepare(`SELECT * FROM verifications WHERE id=?`).get(id) });
  }

  if (url.pathname === "/api/verifications" && method === "GET") {
    const actor = requireAuth(req, res);
    if (!actor) return;
    if (actor.role === "admin") {
      const rows = db.prepare(`
        SELECT v.*,u.name AS user_name,s.name AS site_name
        FROM verifications v JOIN users u ON u.id=v.user_id JOIN watch_sites s ON s.id=v.site_id
        ORDER BY v.verified_at DESC
      `).all();
      return json(res, 200, { verifications: rows });
    }
    const rows = db.prepare(`
      SELECT v.*,u.name AS user_name,s.name AS site_name
      FROM verifications v JOIN users u ON u.id=v.user_id JOIN watch_sites s ON s.id=v.site_id
      JOIN watch_assignments a ON a.site_id=s.id AND a.user_id=?
      WHERE v.user_id=?
      ORDER BY v.verified_at DESC
    `).all(actor.id, actor.id);
    return json(res, 200, { verifications: rows });
  }

  json(res, 404, { error: "API endpoint bulunamadı." });
}

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || "localhost";
    const url = new URL(req.url, `http://${host}`);
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);

    let relative = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
    if (url.pathname === "/verify.html" || url.pathname === "/verify") relative = "verify.html";
    const file = safeFile(relative);
    if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("Not found");
    }
    res.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    fs.createReadStream(file).pipe(res);
  } catch (error) {
    console.error(error);
    json(res, 500, { error: "Sunucu hatası." });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Devriye sistemi http://0.0.0.0:${PORT}`);
});

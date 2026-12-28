import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { readFileSync, mkdirSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { taipeiDay, dayStatus, weekDates } from "./domain.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export function createApp(options = {}) {
  const production = process.env.NODE_ENV === "production";
  const demo = options.demo ?? (!production && process.env.ENABLE_DEMO === "1");
  const today = () => options.today ?? (demo ? "2027-01-07" : taipeiDay());
  const dbPath =
    options.dbPath ??
    resolve(root, "data", demo ? "demo.sqlite" : "reading.sqlite");
  if (dbPath !== ":memory:") mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE,name TEXT NOT NULL,password TEXT,line_id TEXT UNIQUE,avatar TEXT,role TEXT NOT NULL DEFAULT 'member',joined TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id TEXT REFERENCES users(id) ON DELETE CASCADE,expires INTEGER);
 CREATE TABLE IF NOT EXISTS checks(user_id TEXT REFERENCES users(id) ON DELETE CASCADE,date TEXT,part INTEGER,completed_at TEXT,PRIMARY KEY(user_id,date,part));
 CREATE TABLE IF NOT EXISTS groups(id TEXT PRIMARY KEY,name TEXT NOT NULL,leader TEXT REFERENCES users(id),code TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS members(group_id TEXT REFERENCES groups(id) ON DELETE CASCADE,user_id TEXT REFERENCES users(id) ON DELETE CASCADE,status TEXT NOT NULL DEFAULT 'pending',PRIMARY KEY(group_id,user_id));
 CREATE TABLE IF NOT EXISTS oauth(state TEXT PRIMARY KEY,nonce TEXT,expires INTEGER);`);
  const plan = JSON.parse(
    readFileSync(resolve(root, "public/plan-2027.json"), "utf8"),
  );
  const byDate = new Map(plan.map((d) => [d.date, d]));
  const id = () => randomBytes(16).toString("hex");
  const hash = (s) => createHash("sha256").update(s).digest("hex");
  const publicUser = (u) =>
    u
      ? {
          id: u.id,
          name: u.name,
          avatar: u.avatar,
          role: u.role,
          joined: u.joined,
        }
      : null;
  const user = (id) => db.prepare("SELECT * FROM users WHERE id=?").get(id);
  const fail = (code, msg) => Object.assign(new Error(msg), { status: code });
  function session(res, uid) {
    const token = id() + id();
    db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
      hash(token),
      uid,
      Date.now() + 30 * 86400000,
    );
    res.cookie("dw_session", token, {
      httpOnly: true,
      secure: production,
      sameSite: "lax",
      maxAge: 30 * 86400000,
      path: "/",
    });
  }
  if (
    demo &&
    !db.prepare("SELECT id FROM users WHERE id='demo-member'").get()
  ) {
    for (const [uid, name, role] of [
      ["demo-member", "以恩", "member"],
      ["demo-leader", "恩慈", "leader"],
      ["demo-friend", "柏翰", "member"],
    ])
      db.prepare("INSERT INTO users(id,name,role,joined) VALUES(?,?,?,?)").run(
        uid,
        name,
        role,
        "2027-01-01",
      );
    db.prepare("INSERT INTO groups VALUES(?,?,?,?)").run(
      "demo-group",
      "恩典小組",
      "demo-leader",
      "GRACE27",
    );
    for (const uid of ["demo-member", "demo-friend"])
      db.prepare("INSERT INTO members VALUES(?,?,?)").run(
        "demo-group",
        uid,
        "active",
      );
  }
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet({ contentSecurityPolicy: production ? undefined : false }));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin &&
      req.headers.origin !== `${req.protocol}://${req.headers.host}` &&
      !(
        !production &&
        ["http://127.0.0.1:5190", "http://localhost:5190"].includes(
          req.headers.origin,
        )
      )
    )
      return res.status(403).json({ error: "請從本站操作" });
    const cookie = req.headers.cookie
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith("dw_session="))
      ?.slice(11);
    const saved = cookie
      ? db
          .prepare("SELECT * FROM sessions WHERE token=? AND expires>?")
          .get(hash(cookie), Date.now())
      : null;
    req.user = saved ? user(saved.user_id) : null;
    req.token = cookie;
    next();
  });
  const auth = (req, res, next) =>
    req.user ? next() : res.status(401).json({ error: "請先登入" });
  const limiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "嘗試次數較多，請稍後再試" },
  });
  app.get("/api/config", (req, res) =>
    res.json({
      demo,
      previewDate: demo,
      lineEnabled: !!(
        process.env.LINE_CHANNEL_ID &&
        process.env.LINE_CHANNEL_SECRET &&
        process.env.LINE_CALLBACK_URL
      ),
      today: today(),
    }),
  );
  app.get("/api/me", (req, res) => res.json({ user: publicUser(req.user) }));
  app.post("/api/demo", limiter, (req, res) => {
    if (!demo) throw fail(404, "找不到此功能");
    session(res, req.body.role === "leader" ? "demo-leader" : "demo-member");
    res.json({ ok: true });
  });
  app.post("/api/register", limiter, (req, res) => {
    const { name, username, password, leaderCode } = req.body;
    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 60 ||
      typeof username !== "string" ||
      !/^[a-zA-Z0-9_]{4,32}$/.test(username) ||
      typeof password !== "string" ||
      password.length < 10 ||
      password.length > 128
    )
      throw fail(400, "請填寫姓名、4–32 字元英數帳號及至少 10 字元密碼");
    if (
      db
        .prepare("SELECT id FROM users WHERE username=?")
        .get(username.toLowerCase())
    )
      throw fail(409, "帳號已使用，請改用其他帳號或登入");
    let role = "member";
    if (leaderCode) {
      if (
        !process.env.LEADER_SETUP_CODE ||
        hash(String(leaderCode)) !== hash(process.env.LEADER_SETUP_CODE)
      )
        throw fail(403, "小組長授權碼不正確");
      role = "leader";
    }
    const salt = id(),
      uid = id();
    db.prepare(
      "INSERT INTO users(id,username,name,password,role,joined) VALUES(?,?,?,?,?,?)",
    ).run(
      uid,
      username.toLowerCase(),
      name.trim(),
      salt + ":" + scryptSync(password, salt, 64).toString("hex"),
      role,
      taipeiDay(),
    );
    session(res, uid);
    res.json({ ok: true });
  });
  app.post("/api/login", limiter, (req, res) => {
    const { username, password } = req.body;
    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      password.length > 128
    )
      throw fail(400, "請填寫帳號與密碼");
    const u = db
      .prepare("SELECT * FROM users WHERE username=?")
      .get(username.toLowerCase());
    const [salt, digest] = (u?.password ?? "dummy:").split(":");
    const input = scryptSync(password, salt, 64);
    if (!digest || !timingSafeEqual(input, Buffer.from(digest, "hex")))
      throw fail(401, "帳號或密碼不正確");
    session(res, u.id);
    res.json({ ok: true });
  });
  app.post("/api/logout", (req, res) => {
    if (req.token)
      db.prepare("DELETE FROM sessions WHERE token=?").run(hash(req.token));
    res.clearCookie("dw_session", { path: "/" });
    res.json({ ok: true });
  });
  app.get("/api/line/start", limiter, (req, res) => {
    if (
      !process.env.LINE_CHANNEL_ID ||
      !process.env.LINE_CHANNEL_SECRET ||
      !process.env.LINE_CALLBACK_URL
    )
      throw fail(503, "LINE 尚未設定，請使用帳號登入或本機體驗");
    const state = id(),
      nonce = id();
    db.prepare("DELETE FROM oauth WHERE expires<?").run(Date.now());
    db.prepare("INSERT INTO oauth VALUES(?,?,?)").run(
      hash(state),
      nonce,
      Date.now() + 600000,
    );
    res.cookie("dw_oauth", state, {
      httpOnly: true,
      secure: production,
      sameSite: "lax",
      maxAge: 600000,
      path: "/",
    });
    const q = new URLSearchParams({
      response_type: "code",
      client_id: process.env.LINE_CHANNEL_ID,
      redirect_uri: process.env.LINE_CALLBACK_URL,
      state,
      nonce,
      scope: "openid profile",
    });
    res.redirect("https://access.line.me/oauth2/v2.1/authorize?" + q);
  });
  app.get("/api/line/callback", async (req, res) => {
    const state = String(req.query.state ?? "");
    const cookie = req.headers.cookie
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith("dw_oauth="))
      ?.slice(9);
    const record = db
      .prepare("SELECT * FROM oauth WHERE state=? AND expires>?")
      .get(hash(state), Date.now());
    db.prepare("DELETE FROM oauth WHERE state=?").run(hash(state));
    res.clearCookie("dw_oauth", { path: "/" });
    if (!record || cookie !== state || !req.query.code)
      return res.redirect(
        "/?authError=" +
          encodeURIComponent("LINE 登入已取消或過期，請再試一次"),
      );
    try {
      const tokenResponse = await fetch(
        "https://api.line.me/oauth2/v2.1/token",
        {
          method: "POST",
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code: String(req.query.code),
            redirect_uri: process.env.LINE_CALLBACK_URL,
            client_id: process.env.LINE_CHANNEL_ID,
            client_secret: process.env.LINE_CHANNEL_SECRET,
          }),
          signal: AbortSignal.timeout(15000),
        },
      );
      if (!tokenResponse.ok) throw new Error("token failed");
      const token = await tokenResponse.json();
      const verify = await fetch("https://api.line.me/oauth2/v2.1/verify", {
        method: "POST",
        body: new URLSearchParams({
          id_token: token.id_token,
          client_id: process.env.LINE_CHANNEL_ID,
          nonce: record.nonce,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!verify.ok) throw new Error("verification failed");
      const profile = await verify.json();
      if (!profile.sub || profile.nonce !== record.nonce)
        throw new Error("invalid identity");
      let u = db
        .prepare("SELECT * FROM users WHERE line_id=?")
        .get(profile.sub);
      if (!u) {
        const uid = id();
        db.prepare(
          "INSERT INTO users(id,name,line_id,avatar,joined) VALUES(?,?,?,?,?)",
        ).run(
          uid,
          profile.name || "同行者",
          profile.sub,
          profile.picture || null,
          taipeiDay(),
        );
        u = user(uid);
      }
      session(res, u.id);
      res.redirect("/");
    } catch {
      res.redirect(
        "/?authError=" + encodeURIComponent("LINE 驗證失敗，請重新登入"),
      );
    }
  });
  app.get("/api/checks", auth, (req, res) =>
    res.json(
      db
        .prepare("SELECT date,part,completed_at FROM checks WHERE user_id=?")
        .all(req.user.id),
    ),
  );
  app.put("/api/checks", auth, (req, res) => {
    const { date, part, done } = req.body;
    const day = byDate.get(date);
    if (
      !day ||
      !Number.isInteger(part) ||
      part < 0 ||
      part >= day.references.length ||
      typeof done !== "boolean"
    )
      throw fail(400, "進度資料不正確");
    if (date > today()) throw fail(400, "未來進度尚未開放勾選");
    if (done)
      db.prepare(
        "INSERT INTO checks VALUES(?,?,?,?) ON CONFLICT(user_id,date,part) DO NOTHING",
      ).run(req.user.id, date, part, new Date().toISOString());
    else
      db.prepare(
        "DELETE FROM checks WHERE user_id=? AND date=? AND part=?",
      ).run(req.user.id, date, part);
    res.json({ ok: true });
  });
  app.get("/api/groups", auth, (req, res) => {
    const groups = db
      .prepare(
        "SELECT DISTINCT g.*,m.status FROM groups g LEFT JOIN members m ON m.group_id=g.id AND m.user_id=? WHERE g.leader=? OR m.user_id=?",
      )
      .all(req.user.id, req.user.id, req.user.id);
    res.json(
      groups.map((g) => ({
        ...g,
        isLeader: g.leader === req.user.id,
        code: g.leader === req.user.id ? g.code : undefined,
        members:
          g.leader === req.user.id
            ? db
                .prepare(
                  "SELECT u.id,u.name,u.avatar,u.joined,m.status FROM members m JOIN users u ON u.id=m.user_id WHERE m.group_id=?",
                )
                .all(g.id)
                .map((m) => {
                  if (m.status !== "active") return m;
                  const checks = db
                    .prepare("SELECT date,part FROM checks WHERE user_id=?")
                    .all(m.id);
                  const days = plan.filter(
                    (p) =>
                      weekDates(today()).includes(p.date) &&
                      p.date >= m.joined &&
                      p.date <= today(),
                  );
                  return {
                    ...m,
                    todayStatus: byDate.has(today())
                      ? dayStatus(byDate.get(today()), checks)
                      : "outside",
                    weekDone: days.filter(
                      (p) => dayStatus(p, checks) === "complete",
                    ).length,
                    weekTotal: days.length,
                  };
                })
            : [],
      })),
    );
  });
  app.post("/api/leader", auth, limiter, (req, res) => {
    if (
      !process.env.LEADER_SETUP_CODE ||
      hash(String(req.body.code ?? "")) !== hash(process.env.LEADER_SETUP_CODE)
    )
      throw fail(403, "小組長授權碼不正確");
    db.prepare("UPDATE users SET role='leader' WHERE id=?").run(req.user.id);
    res.json({ ok: true });
  });
  app.post("/api/groups", auth, (req, res) => {
    if (req.user.role !== "leader") throw fail(403, "需要小組長資格");
    if (
      typeof req.body.name !== "string" ||
      !req.body.name.trim() ||
      req.body.name.length > 60
    )
      throw fail(400, "請填寫小組名稱");
    db.prepare("INSERT INTO groups VALUES(?,?,?,?)").run(
      id(),
      req.body.name.trim(),
      req.user.id,
      randomBytes(5).toString("hex").toUpperCase(),
    );
    res.json({ ok: true });
  });
  app.post("/api/groups/join", auth, limiter, (req, res) => {
    const g = db.prepare("SELECT * FROM groups WHERE code=?").get(
      String(req.body.code ?? "")
        .trim()
        .toUpperCase(),
    );
    if (!g) throw fail(404, "邀請碼不正確");
    if (g.leader === req.user.id) throw fail(400, "你已是這個小組的小組長");
    db.prepare(
      "INSERT INTO members VALUES(?,?,'pending') ON CONFLICT DO NOTHING",
    ).run(g.id, req.user.id);
    res.json({ ok: true });
  });
  app.get("/api/groups/:id/directory", auth, (req, res) => {
    if (
      req.user.role !== "leader" ||
      !db
        .prepare("SELECT id FROM groups WHERE id=? AND leader=?")
        .get(req.params.id, req.user.id)
    )
      throw fail(403, "只有此組小組長可查看使用者名單");
    const q = String(req.query.q ?? "")
      .trim()
      .slice(0, 60);
    const page = Math.max(
      1,
      Math.min(100000, parseInt(String(req.query.page ?? "1"), 10) || 1),
    );
    const count = db
      .prepare(
        "SELECT count(*) AS count FROM users WHERE id<>? AND instr(lower(name),lower(?))>0",
      )
      .get(req.user.id, q).count;
    const users = db
      .prepare(
        `SELECT u.id,u.name,u.avatar,COALESCE(m.status,'none') AS membership
      FROM users u LEFT JOIN members m ON m.user_id=u.id AND m.group_id=?
      WHERE u.id<>? AND instr(lower(u.name),lower(?))>0 ORDER BY u.name,u.id LIMIT 20 OFFSET ?`,
      )
      .all(req.params.id, req.user.id, q, (page - 1) * 20);
    res.json({ users, total: count, page });
  });
  app.post("/api/groups/:id/members", auth, limiter, (req, res) => {
    if (
      req.user.role !== "leader" ||
      !db
        .prepare("SELECT id FROM groups WHERE id=? AND leader=?")
        .get(req.params.id, req.user.id)
    )
      throw fail(403, "無法管理其他小組");
    const uid = req.body.userId;
    if (typeof uid !== "string" || !user(uid))
      throw fail(404, "找不到這位使用者");
    if (uid === req.user.id) throw fail(400, "你已是小組長");
    db.prepare(
      "INSERT INTO members VALUES(?,?,'active') ON CONFLICT(group_id,user_id) DO UPDATE SET status='active'",
    ).run(req.params.id, uid);
    res.json({ ok: true });
  });
  app.put("/api/groups/:id/members/:uid", auth, (req, res) => {
    const g = db
      .prepare("SELECT * FROM groups WHERE id=? AND leader=?")
      .get(req.params.id, req.user.id);
    if (!g) throw fail(403, "無法管理其他小組");
    if (!["active", "remove"].includes(req.body.status))
      throw fail(400, "狀態不正確");
    if (req.body.status === "remove")
      db.prepare("DELETE FROM members WHERE group_id=? AND user_id=?").run(
        g.id,
        req.params.uid,
      );
    else
      db.prepare(
        "UPDATE members SET status='active' WHERE group_id=? AND user_id=?",
      ).run(g.id, req.params.uid);
    res.json({ ok: true });
  });
  app.delete("/api/groups/:id/membership", auth, (req, res) => {
    db.prepare("DELETE FROM members WHERE group_id=? AND user_id=?").run(
      req.params.id,
      req.user.id,
    );
    res.json({ ok: true });
  });
  app.get("/api/groups/:id/progress/:uid", auth, (req, res) => {
    if (
      !db
        .prepare(
          "SELECT g.id FROM groups g JOIN members m ON m.group_id=g.id WHERE g.id=? AND g.leader=? AND m.user_id=? AND m.status='active'",
        )
        .get(req.params.id, req.user.id, req.params.uid)
    )
      throw fail(403, "只有該組小組長能查看已加入成員的進度");
    res.json(
      db
        .prepare("SELECT date,part,completed_at FROM checks WHERE user_id=?")
        .all(req.params.uid),
    );
  });
  app.get("/api/text/:version", auth, (req, res) => {
    if (!["cuv", "nlt"].includes(req.params.version))
      throw fail(400, "譯本不存在");
    const file = resolve(root, "content", req.params.version + ".json");
    res.json(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});
  });
  app.use("/api", (req, res) =>
    res.status(404).json({ error: "找不到此功能" }),
  );
  app.use(express.static(resolve(root, "dist")));
  app.get("/{*path}", (req, res) => {
    if (existsSync(resolve(root, "dist/index.html")))
      res.sendFile(resolve(root, "dist/index.html"));
    else res.status(404).send("Run npm run build or npm run dev");
  });
  app.use((err, req, res, next) =>
    res
      .status(err.status ?? 500)
      .json({ error: err.status ? err.message : "暫時無法完成，請稍後再試" }),
  );
  return { app, db };
}

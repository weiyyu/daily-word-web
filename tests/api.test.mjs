import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createApp } from "../server/app.mjs";
import { dayStatus, taipeiDay, weekDates } from "../server/domain.mjs";
test("date and completion boundaries", () => {
  assert.equal(taipeiDay(new Date("2026-12-31T16:00:00Z")), "2027-01-01");
  assert.equal(
    dayStatus({ date: "x", references: ["a", "b"] }, [{ date: "x", part: 0 }]),
    "partial",
  );
  assert.equal(weekDates("2027-01-01")[0], "2026-12-28");
});
test("local API sessions, isolation, group approval, idempotent checks and logout", async () => {
  const { app, db } = createApp({
    dbPath: ":memory:",
    demo: false,
    today: "2027-01-07",
  });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const call = async (
    path,
    body,
    cookie = "",
    method = body ? "POST" : "GET",
  ) => {
    const r = await fetch(base + "/api" + path, {
      method,
      headers: { "Content-Type": "application/json", cookie },
      body: body ? JSON.stringify(body) : undefined,
    });
    return {
      status: r.status,
      data: await r.json(),
      cookie: r.headers.get("set-cookie")?.split(";")[0],
    };
  };
  try {
    assert.equal((await call("/checks")).status, 401);
    assert.equal((await call("/bible/manifest")).status, 401);
    assert.equal((await call("/bible/books/Gen")).status, 401);
    assert.equal((await call("/demo", { role: "leader" })).status, 404);
    assert.equal((await call("/register", { username: "removed" })).status, 404);
    assert.equal((await call("/login", { username: "removed" })).status, 404);
    const fixture = (id, name, role) => {
      db.prepare("INSERT INTO users(id,name,role,joined) VALUES(?,?,?,?)").run(id, name, role, "2027-01-01");
      const token = `test-${id}`;
      db.prepare("INSERT INTO sessions(token,user_id,expires) VALUES(?,?,?)").run(
        createHash("sha256").update(token).digest("hex"), id, Date.now() + 86400000,
      );
      return { cookie: `dw_session=${token}` };
    };
    const leader = fixture("leader-1", "小組長", "leader");
    const member = fixture("member-1", "同名", "member");
    const outsider = fixture("outsider-1", "同名", "member");
    const uid = "member-1";
    assert.equal(
      (await call("/groups", { name: "illegal" }, member.cookie)).status,
      403,
    );
    assert.equal(
      (
        await call(
          "/checks",
          { date: "2027-01-08", part: 0, done: true },
          member.cookie,
          "PUT",
        )
      ).status,
      400,
    );
    for (let i = 0; i < 2; i++)
      assert.equal(
        (
          await call(
            "/checks",
            { date: "2027-01-01", part: 0, done: true },
            member.cookie,
            "PUT",
          )
        ).status,
        200,
      );
    assert.equal((await call("/checks", null, member.cookie)).data.length, 1);
    assert.equal((await call("/checks", null, outsider.cookie)).data.length, 0);
    await call("/groups", { name: "測試小組" }, leader.cookie);
    const group = (await call("/groups", null, leader.cookie)).data[0];
    assert.equal((await call(`/groups/${group.id}`, { name: "越權" }, member.cookie, "PUT")).status, 403);
    assert.equal((await call(`/groups/${group.id}`, null, member.cookie, "DELETE")).status, 403);
    assert.equal((await call(`/groups/${group.id}`, { name: "  新名稱  " }, leader.cookie, "PUT")).status, 200);
    assert.equal((await call("/groups", null, leader.cookie)).data[0].name, "新名稱");
    await call("/groups/join", { code: group.code }, member.cookie);
    assert.equal(
      (await call(`/groups/${group.id}/progress/${uid}`, null, leader.cookie))
        .status,
      403,
    );
    await call(
      `/groups/${group.id}/members/${uid}`,
      { status: "active" },
      leader.cookie,
      "PUT",
    );
    assert.equal(
      (await call(`/groups/${group.id}/progress/${uid}`, null, leader.cookie))
        .data.length,
      1,
    );
    assert.equal(
      (await call(`/groups/${group.id}/progress/${uid}`, null, outsider.cookie))
        .status,
      403,
    );
    assert.equal(
      (
        await call(
          `/groups/${group.id}/members/${uid}`,
          { status: "active" },
          outsider.cookie,
          "PUT",
        )
      ).status,
      403,
    );
    await call(`/groups/${group.id}/membership`, null, member.cookie, "DELETE");
    assert.equal(
      (await call(`/groups/${group.id}/progress/${uid}`, null, leader.cookie))
        .status,
      403,
    );
    assert.equal((await call("/checks", null, member.cookie)).data.length, 1);
    // Leader can directly add a registered user; members cannot enumerate users.
    assert.equal(
      (await call(`/groups/${group.id}/directory`, null, member.cookie)).status,
      403,
    );
    const directory = await call(
      `/groups/${group.id}/directory`,
      null,
      leader.cookie,
    );
    assert.equal(directory.status, 200);
    assert.ok(directory.data.users.some((u) => u.id === uid));
    assert.ok(
      directory.data.users.every((u) =>
        Object.keys(u).every((k) =>
          ["id", "name", "avatar", "membership"].includes(k),
        ),
      ),
    );
    assert.equal(
      (
        await call(
          `/groups/${group.id}/members`,
          { userId: uid },
          outsider.cookie,
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await call(
          `/groups/${group.id}/members`,
          { userId: "unknown" },
          leader.cookie,
        )
      ).status,
      404,
    );
    for (let i = 0; i < 2; i++)
      assert.equal(
        (
          await call(
            `/groups/${group.id}/members`,
            { userId: uid },
            leader.cookie,
          )
        ).status,
        200,
      );
    assert.equal(
      (await call(`/groups/${group.id}/progress/${uid}`, null, leader.cookie))
        .data.length,
      1,
    );
    assert.equal(
      (await call("/groups", null, leader.cookie)).data[0].members.filter(
        (m) => m.id === uid,
      ).length,
      1,
    );
    assert.equal((await call(`/groups/${group.id}`, null, leader.cookie, "DELETE")).status, 200);
    assert.equal((await call("/groups", null, leader.cookie)).data.length, 0);
    assert.equal((await call("/checks", null, member.cookie)).data.length, 1);
    await call("/logout", {}, member.cookie);
    assert.equal((await call("/checks", null, member.cookie)).status, 401);
  } finally {
    await new Promise((r) => server.close(r));
    db.close();
  }
});

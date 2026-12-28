import test from "node:test";
import assert from "node:assert/strict";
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
test("real API auth, isolation, group approval, idempotent checks and logout", async () => {
  process.env.LEADER_SETUP_CODE = "test-private-setup";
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
    assert.equal((await call("/demo", { role: "leader" })).status, 404);
    const leader = await call("/register", {
      username: "leader01",
      name: "小組長",
      password: "test-pass-12345",
      leaderCode: "test-private-setup",
    });
    assert.equal(leader.status, 200);
    const member = await call("/register", {
      username: "member01",
      name: "同名",
      password: "test-pass-12345",
      role: "leader",
    });
    const outsider = await call("/register", {
      username: "outsider01",
      name: "同名",
      password: "test-pass-12345",
    });
    const uid = (await call("/me", null, member.cookie)).data.user.id;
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
    await call("/logout", {}, member.cookie);
    assert.equal((await call("/checks", null, member.cookie)).status, 401);
    assert.equal(
      (await call("/login", { username: "member01", password: "wrong" }))
        .status,
      401,
    );
    assert.equal(
      (
        await call("/login", {
          username: "member01",
          password: "test-pass-12345",
        })
      ).status,
      200,
    );
  } finally {
    await new Promise((r) => server.close(r));
    db.close();
    delete process.env.LEADER_SETUP_CODE;
  }
});

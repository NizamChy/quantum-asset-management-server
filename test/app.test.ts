import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test, type TestContext } from "node:test";
import { createApp } from "../src/app";
import { fakeCollection } from "./fakeCollection";

const people = {
  owner: { uid: "o", email: "Boss@example.test", emailVerified: true, name: "Boss" },
  impostor: { uid: "i", email: "boss@example.test", emailVerified: false },
  alice: { uid: "u1", email: "alice@example.test", emailVerified: true, name: "Alice" },
  bob: { uid: "u2", email: "bob@example.test", emailVerified: true },
  unproven: { uid: "u3", email: "carol@example.test", emailVerified: false },
};
type Person = keyof typeof people;

const laptop = {
  name: "Laptop",
  image: "https://example.test/laptop.png",
  quantity: 2,
  type: "Returnable",
  date: "2026-01-31",
};
const UNKNOWN_ID = "653507b10b38dacbb5184022";

async function start(t: TestContext) {
  const db = {
    assets: fakeCollection(),
    requests: fakeCollection(),
    users: fakeCollection(),
    limits: fakeCollection(),
  };
  const app = createApp({
    ...db,
    ping: async () => 1,
    adminEmails: ["boss@example.test"],
    verifyToken: async (token) => {
      const user = people[token as Person];
      if (!user) throw new Error("bad token");
      return user;
    },
  });
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const call = async (method: string, path: string, as?: string, body?: unknown) => {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(as && { authorization: `Bearer ${as}` }),
        ...(body !== undefined && { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text,
    };
  };
  const addAsset = async (extra = {}) =>
    String((await db.assets.insertOne({ ...laptop, ...extra })).insertedId);
  const addUser = async (doc: object) => String((await db.users.insertOne(doc)).insertedId);
  const request = async (who: Person, assetId: string) =>
    (await call("POST", "/requests", who, { assetId })).body._id as string;
  const decide = (id: string, status: string, who: Person = "owner") =>
    call("PATCH", `/requests/${id}`, who, { status });
  return { db, call, addAsset, addUser, request, decide, base };
}

test("every private address refuses visitors and forged tokens", async (t) => {
  const { db, call, addAsset } = await start(t);
  const id = await addAsset();
  for (const who of [undefined, "forged"]) {
    for (const [method, path] of [
      ["GET", "/assets"],
      ["GET", `/assets/${id}`],
      ["POST", "/assets"],
      ["PUT", `/assets/${id}`],
      ["DELETE", `/assets/${id}`],
      ["GET", "/requests"],
      ["GET", "/requests/mine"],
      ["POST", "/requests"],
      ["PATCH", `/requests/${id}`],
      ["DELETE", `/requests/${id}`],
      ["GET", "/me"],
      ["GET", "/users"],
      ["PATCH", `/users/${id}/role`],
      ["DELETE", `/users/${id}`],
    ]) {
      assert.equal((await call(method, path, who)).status, 401, `${method} ${path}`);
    }
  }
  assert.equal(db.assets.docs.length, 1);
});

test("the old ways to become an admin are gone", async (t) => {
  const { db, call } = await start(t);
  assert.equal((await call("POST", "/jwt", undefined, { email: "boss@example.test" })).status, 404);
  assert.equal((await call("POST", "/users", undefined, { email: "x@y.z", role: "admin" })).status, 404);
  assert.equal(db.users.docs.length, 0);
});

test("only a verified admin can manage assets, requests and users", async (t) => {
  const { db, call, addAsset, addUser, request, decide } = await start(t);
  const id = await addAsset();
  const userId = await addUser({ email: "dan@example.test" });
  const requestId = await request("alice", id);
  for (const who of ["alice", "impostor"] as const) {
    assert.equal((await call("POST", "/assets", who, laptop)).status, 403);
    assert.equal((await call("PUT", `/assets/${id}`, who, laptop)).status, 403);
    assert.equal((await call("DELETE", `/assets/${id}`, who)).status, 403);
    assert.equal((await call("GET", "/requests", who)).status, 403);
    assert.equal((await decide(requestId, "approved", who)).status, 403);
    assert.equal((await call("GET", "/users", who)).status, 403);
    assert.equal((await call("PATCH", `/users/${userId}/role`, who, { role: "admin" })).status, 403);
    assert.equal((await call("DELETE", `/users/${userId}`, who)).status, 403);
  }
  assert.equal(db.assets.docs.length, 1);
  assert.equal(db.requests.docs[0].status, "pending");
});

test("old text values come out clean", async (t) => {
  const { call, addAsset } = await start(t);
  const id = await addAsset({ name: " Sofa set ", quantity: "10", type: "non-returnable" });
  assert.deepEqual((await call("GET", "/assets", "alice")).body, [
    { ...laptop, _id: id, name: "Sofa set", quantity: 10, available: 10, type: "Non-returnable" },
  ]);
});

test("an admin adds, edits and deletes an asset", async (t) => {
  const { db, call } = await start(t);
  const created = await call("POST", "/assets", "owner", { ...laptop, extra: "ignored" });
  assert.equal(created.status, 201);
  assert.equal("extra" in db.assets.docs[0], false);
  const path = `/assets/${created.body._id}`;
  assert.equal((await call("PUT", path, "owner", { ...laptop, name: "Mac" })).body.name, "Mac");
  assert.equal((await call("DELETE", path, "owner")).status, 204);
  assert.equal((await call("DELETE", path, "owner")).status, 404);
  assert.equal((await call("PUT", path, "owner", laptop)).status, 404);
  assert.equal(db.assets.docs.length, 0);
});

test("invalid assets and ids are refused", async (t) => {
  const { db, call } = await start(t);
  for (const bad of [
    { name: " " },
    { quantity: "5" },
    { quantity: -1 },
    { quantity: 1.5 },
    { type: "Other" },
    { date: "31/01/2026" },
    { image: "javascript:alert(1)" },
    { image: { $gt: "" } },
  ]) {
    const { status } = await call("POST", "/assets", "owner", { ...laptop, ...bad });
    assert.equal(status, 400, JSON.stringify(bad));
  }
  assert.equal(db.assets.docs.length, 0);
  assert.equal((await call("GET", "/assets/nope", "alice")).status, 400);
  assert.equal((await call("GET", `/assets/${UNKNOWN_ID}`, "alice")).status, 404);
  assert.equal((await call("POST", "/requests", "alice", { assetId: { $gt: "" } })).status, 400);
  assert.equal((await call("POST", "/requests", "alice", { assetId: UNKNOWN_ID })).status, 404);
});

test("a request goes from waiting to approved to returned, and stock follows", async (t) => {
  const { call, addAsset, request, decide } = await start(t);
  const id = await addAsset({ quantity: 1 });
  const stock = async () => (await call("GET", `/assets/${id}`, "alice")).body.available;

  const requestId = await request("alice", id);
  assert.equal(await stock(), 1);
  assert.equal((await decide(requestId, "approved")).body.status, "approved");
  assert.equal(await stock(), 0);
  assert.equal((await call("POST", "/requests", "bob", { assetId: id })).status, 409);
  assert.equal((await decide(requestId, "rejected")).status, 409);
  assert.equal((await decide(requestId, "returned")).body.status, "returned");
  assert.equal(await stock(), 1);
  assert.equal((await decide(requestId, "returned")).status, 409);
});

test("the last unit is approved only once", async (t) => {
  const { db, addAsset, request, decide } = await start(t);
  const id = await addAsset({ quantity: 1 });
  const requests = [await request("alice", id), await request("bob", id)];
  await Promise.all(requests.map((requestId) => decide(requestId, "approved")));
  assert.ok(db.requests.docs.filter(({ status }) => status === "approved").length <= 1);
});

test("a rejected request takes no stock and can be made again", async (t) => {
  const { call, addAsset, request, decide } = await start(t);
  const id = await addAsset();
  await decide(await request("alice", id), "rejected");
  assert.equal((await call("GET", `/assets/${id}`, "alice")).body.available, 2);
  assert.ok(await request("alice", id));
  assert.equal((await call("POST", "/requests", "alice", { assetId: id })).status, 409);
});

test("a non-returnable asset cannot be returned", async (t) => {
  const { addAsset, request, decide } = await start(t);
  const requestId = await request("alice", await addAsset({ type: "Non-returnable" }));
  await decide(requestId, "approved");
  assert.equal((await decide(requestId, "returned")).status, 400);
});

test("people see and cancel only their own requests, and only while waiting", async (t) => {
  const { call, addAsset, request, decide } = await start(t);
  const id = await addAsset();
  const requestId = await request("alice", id);
  const mine = (await call("GET", "/requests/mine", "alice")).body;
  assert.equal(mine.length, 1);
  assert.equal("uid" in mine[0], false);
  assert.deepEqual((await call("GET", "/requests/mine", "bob")).body, []);
  assert.equal((await call("DELETE", `/requests/${requestId}`, "bob")).status, 404);
  assert.equal((await call("DELETE", `/requests/${requestId}`, "alice")).status, 204);

  const second = await request("alice", id);
  await decide(second, "approved");
  assert.equal((await call("DELETE", `/requests/${second}`, "alice")).status, 404);
});

test("an asset in use cannot be deleted or counted below what is out", async (t) => {
  const { db, call, addAsset, request, decide } = await start(t);
  const id = await addAsset();
  const requestId = await request("alice", id);
  await request("bob", id);
  await decide(requestId, "approved");
  assert.equal((await call("PUT", `/assets/${id}`, "owner", { ...laptop, quantity: 0 })).status, 409);
  assert.equal((await call("DELETE", `/assets/${id}`, "owner")).status, 409);
  await decide(requestId, "returned");
  assert.equal((await call("DELETE", `/assets/${id}`, "owner")).status, 204);
  // The finished request is kept as history, the waiting one is gone.
  assert.deepEqual(
    db.requests.docs.map(({ status }) => status),
    ["returned"],
  );
});

test("signing in records the account once and keeps the old name", async (t) => {
  const { db, call, addUser } = await start(t);
  await addUser({ email: "bob@example.test", name: "Old Bob" });
  assert.deepEqual((await call("GET", "/me", "bob")).body, { email: "bob@example.test", isAdmin: false });
  await call("GET", "/me", "bob");
  assert.equal(db.users.docs.length, 1);
  assert.equal(db.users.docs[0].name, "Old Bob");
  assert.equal((await call("GET", "/me", "owner")).body.isAdmin, true);
  assert.equal((await call("GET", "/me", "impostor")).body.isAdmin, false);
});

test("an admin role from the first version is not trusted until it is given again", async (t) => {
  const { call, addUser } = await start(t);
  const id = await addUser({ email: "alice@example.test", name: "Alice", role: "admin" });
  assert.equal((await call("GET", "/me", "alice")).body.isAdmin, false);
  assert.equal((await call("GET", "/users", "owner")).body[0].role, "employee");

  assert.equal((await call("PATCH", `/users/${id}/role`, "owner", { role: "admin" })).status, 204);
  assert.equal((await call("GET", "/me", "alice")).body.isAdmin, true);
  assert.equal((await call("PATCH", `/users/${id}/role`, "owner", { role: "employee" })).status, 204);
  assert.equal((await call("GET", "/me", "alice")).body.isAdmin, false);
});

test("a promoted account still has to prove its email", async (t) => {
  const { call, addUser } = await start(t);
  const id = await addUser({ email: "carol@example.test" });
  await call("PATCH", `/users/${id}/role`, "owner", { role: "admin" });
  assert.equal((await call("GET", "/users", "unproven")).status, 403);
});

test("admins cannot change themselves or the owner", async (t) => {
  const { db, call, addUser } = await start(t);
  const alice = await addUser({ email: "alice@example.test", role: "admin", roleGrantedBy: "boss" });
  await call("GET", "/me", "owner");
  const owner = String(db.users.docs.find(({ uid }) => uid === "o")!._id);
  for (const id of [alice, owner]) {
    assert.equal((await call("PATCH", `/users/${id}/role`, "alice", { role: "employee" })).status, 400);
    assert.equal((await call("DELETE", `/users/${id}`, "alice")).status, 400);
  }
  assert.equal((await call("DELETE", `/users/${alice}`, "owner")).status, 204);
  assert.equal((await call("GET", "/me", "alice")).body.isAdmin, false);
});

test("too many writes are slowed down", async (t) => {
  const { call } = await start(t);
  const statuses = await Promise.all(
    Array.from({ length: 65 }, () => call("POST", "/requests", "alice", { assetId: UNKNOWN_ID })),
  );
  assert.ok(statuses.some(({ status }) => status === 429));
});

test("only the site's own pages may call from a browser", async (t) => {
  const { base } = await start(t);
  const allowed = async (origin: string) =>
    (await fetch(base, { headers: { origin } })).headers.get("access-control-allow-origin");
  assert.equal(await allowed("https://quantum-asset.web.app"), "https://quantum-asset.web.app");
  assert.equal(await allowed("https://evil.test"), null);
});

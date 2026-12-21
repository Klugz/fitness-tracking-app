import assert from "node:assert/strict";
import test from "node:test";
import { maxSyncBytes, type CloudCopy } from "../lib/cloud-protocol";
import { syncRequest, type SyncBackend } from "../lib/cloud-server";
import { program } from "../lib/program";
import { notebook } from "../lib/schedule";

const empty: CloudCopy = { revision: 0, updatedAt: null, changeId: null, payload: null };
const submission = () => ({ revision: 0, changeId: crypto.randomUUID(), payload: notebook(program) });

function fixture() {
  const copies = new Map<string, CloudCopy>();
  const backend: SyncBackend = {
    authenticate: async token => token === "expired" ? null : token,
    read: async id => copies.get(id) ?? empty,
    async compareAndSave(id, upload) {
      const current = copies.get(id) ?? empty;
      if (current.revision !== upload.revision || current.changeId === upload.changeId) return current;
      const saved = { ...upload, revision: current.revision + 1, updatedAt: new Date().toISOString() };
      copies.set(id, saved);
      return saved;
    },
  };
  function sync(body?: unknown, token = "one", expected = token) {
    return syncRequest(new Request("https://example.invalid/api/sync", {
      method: body === undefined ? "GET" : "PUT",
      body: JSON.stringify(body),
      headers: {
        ...(token && { Authorization: "Bearer " + token }),
        "X-Crux-User": expected,
        "Content-Type": "application/json",
      },
    }), backend);
  }
  return { backend, sync, copies };
}

test("sync scopes reads and writes to the verified owner, including account switches", async () => {
  const { sync, copies } = fixture();
  assert.equal((await sync(undefined, "")).status, 401);
  assert.equal((await sync(submission(), "expired")).status, 401);
  assert.equal((await sync(submission(), "two", "one")).status, 403);
  assert.equal(copies.size, 0);
  const first = submission();
  assert.equal((await sync(first)).status, 200);
  const result = await sync();
  assert.match(result.headers.get("Cache-Control")!, /no-store/);
  assert.deepEqual((await result.json()).payload, first.payload);
  assert.deepEqual(await (await sync(undefined, "two")).json(), empty);
  assert.equal((await sync(undefined, "two", "one")).status, 403);
});

test("retrying a lost response does not advance a revision or overwrite newer work", async () => {
  const { sync } = fixture();
  const first = submission();
  const stored = await (await sync(first)).json();
  assert.equal(stored.revision, 1);
  const retry = await sync(first);
  assert.equal(retry.status, 200);
  assert.deepEqual(await retry.json(), stored);
  assert.equal((await sync({ ...first, payload: notebook(program) })).status, 409);
  const second = { ...submission(), revision: 1 };
  const latest = await (await sync(second)).json();
  assert.equal(latest.revision, 2);
  const stale = await sync(first);
  assert.equal(stale.status, 409);
  assert.deepEqual(await stale.json(), latest);
});

test("invalid, incompatible and oversized notebooks never reach storage", async () => {
  const { sync, copies } = fixture();
  const valid = submission();
  assert.equal((await sync({ ...valid, revision: -1 })).status, 400);
  assert.equal((await sync({ ...valid, payload: {} })).status, 400);
  assert.equal((await sync({ ...valid, payload: { ...valid.payload, futureField: true } })).status, 400);
  assert.equal((await sync("x".repeat(maxSyncBytes))).status, 413);
  assert.equal(copies.size, 0);
});

test("backend errors never look like an empty account or expose internals", async () => {
  const { sync, backend } = fixture();
  backend.read = async () => { throw new Error("private database details"); };
  const failure = await sync();
  assert.equal(failure.status, 503);
  assert.doesNotMatch(await failure.text(), /private database details/);
});

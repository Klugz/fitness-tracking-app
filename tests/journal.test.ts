import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { JournalFile } from "../lib/journal";
import type { CloudCopy } from "../lib/cloud";
import { dataSchema, type Data } from "../lib/model";

const user = { id: "user-a", email: "a@example.invalid" };
function edit(data: Data, reflection: string): Data {
  return { ...data, blocks: data.blocks.map(block => ({ ...block, reflection })) };
}
function server() {
  let current: CloudCopy = { revision: 0, payload: null, changeId: null, updatedAt: null };
  return {
    async pullCloud() { return current; },
    async pushCloud(_id: string, data: unknown, revision: number, changeId: string) {
      if (current.revision === revision) current = {
        revision: revision + 1, changeId, payload: dataSchema.parse(data), updatedAt: new Date().toISOString(),
      };
      return { ok: current.changeId === changeId, copy: current };
    },
  };
}

test("rapid device edits persist in order and survive a reopen", async () => {
  const name = crypto.randomUUID();
  const file = await JournalFile.open(null, name);
  const initial = file.current.data;
  assert.equal(initial.blocks[0].slots.length, 36);
  assert.equal(initial.blocks[0].paused, true);
  for (let i = 0; i < 12; i++) file.replace(edit(file.current.data, String(i)));
  await file.flush();
  assert.equal(file.status, "On this device");
  file.close();
  const reloaded = await JournalFile.open(null, name);
  assert.deepEqual(reloaded.current.data, edit(initial, "11"));
  assert.equal(reloaded.current.pending, null);
  reloaded.close();
});

test("device, signed-in and second account notebooks remain separate", async () => {
  const name = crypto.randomUUID();
  const guest = await JournalFile.open(null, name);
  guest.replace(edit(guest.current.data, "guest"));
  await guest.flush();
  const first = await JournalFile.open(user, name);
  assert.equal(first.current.data.blocks[0].reflection, "");
  first.replace(edit(first.current.data, "private"));
  await first.flush();
  first.close();
  const second = await JournalFile.open({ ...user, id: "user-b" }, name);
  assert.equal(second.current.data.blocks[0].reflection, "");
  const again = await JournalFile.open(user, name);
  assert.equal(again.current.data.blocks[0].reflection, "private");
  assert.equal(guest.current.data.blocks[0].reflection, "guest");
  for (const f of [second, again, guest]) f.close();
});

test("a stale tab warns without overwriting newer durable data", async () => {
  const name = crypto.randomUUID();
  const primary = await JournalFile.open(null, name);
  const stale = await JournalFile.open(null, name);
  primary.replace(edit(primary.current.data, "durable"));
  await primary.flush();
  stale.replace(edit(stale.current.data, "can still export this"));
  await assert.rejects(stale.flush(), /Another tab/);
  assert.equal(stale.status, "Save failed");
  assert.equal(stale.current.data.blocks[0].reflection, "can still export this");
  const again = await JournalFile.open(null, name);
  assert.equal(again.current.data.blocks[0].reflection, "durable");
  for (const f of [primary, stale, again]) f.close();
});

test("a lost response retries the same durable change after a reload", async () => {
  const name = crypto.randomUUID();
  const cloud = server();
  const file = await JournalFile.open(user, name, {
    ...cloud, async pushCloud(...args) {
      await cloud.pushCloud(...args);
      throw new Error("Offline");
    },
  });
  file.replace(edit(file.current.data, "offline"));
  const id = file.current.pending;
  await file.sync();
  assert.equal(file.status, "Sync pending");
  assert.equal(file.error, "Offline");
  file.close();
  const reloaded = await JournalFile.open(user, name, cloud);
  assert.equal(reloaded.current.pending, id);
  await reloaded.sync();
  assert.equal(reloaded.current.revision, 1);
  assert.equal(reloaded.status, "Synced");
  assert.equal(reloaded.current.pending, null);
  reloaded.close();
});

test("typing during upload queues a second revision and preserves newer edits", async () => {
  const remote = server();
  const file: JournalFile = await JournalFile.open(user, crypto.randomUUID(), {
    ...remote, async pushCloud(...args) {
      if (!args[2]) file.replace(edit(file.current.data, "last set"));
      return remote.pushCloud(...args);
    },
  });
  file.replace(edit(file.current.data, "first set"));
  await file.sync();
  assert.equal(file.current.revision, 1);
  assert.ok(file.current.pending);
  assert.equal(file.current.data.blocks[0].reflection, "last set");
  await file.sync();
  assert.equal(file.current.revision, 2);
  assert.equal((await remote.pullCloud()).payload?.blocks[0].reflection, "last set");
  file.close();
});

test("conflicting copies survive reload and require a decision", async () => {
  const name = crypto.randomUUID();
  const remote = server();
  const a = await JournalFile.open(user, name, remote);
  const b = await JournalFile.open(user, crypto.randomUUID(), remote);
  a.replace(edit(a.current.data, "from A"));
  await a.sync();
  b.replace(edit(b.current.data, "from B"));
  await b.sync();
  assert.equal(b.status, "Review sync");
  b.resolve("cloud");
  await b.flush();
  assert.deepEqual(b.current.data, a.current.data);
  b.replace(edit(b.current.data, "B revision 2"));
  await b.sync();
  a.replace(edit(a.current.data, "A revision 2"));
  await a.sync();
  a.close();
  const reopened = await JournalFile.open(user, name, remote);
  assert.equal(reopened.current.conflict?.payload?.blocks[0].reflection, "B revision 2");
  assert.equal(reopened.current.data.blocks[0].reflection, "A revision 2");
  reopened.resolve("device");
  await reopened.sync();
  assert.equal(reopened.status, "Synced");
  assert.equal((await remote.pullCloud()).payload?.blocks[0].reflection, "A revision 2");
  reopened.close();
  b.close();
});

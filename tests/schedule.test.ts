import test from "node:test";
import assert from "node:assert/strict";
import { program } from "../lib/program";
import { notebook, startBlock, repeatWeek, newVisit } from "../lib/schedule";
import { dataSchema, type Attempt } from "../lib/model";
import { summarize } from "../lib/metrics";
test("repeat preserves slots and moves upcoming unlogged visits forward", () => {
  const data = notebook(program);
  assert.equal(data.blocks[0].paused, true);
  const b = startBlock(data.blocks[0], "2026-12-29");
  const updated = repeatWeek(b, 1);
  assert.equal(updated.slots.length, 39);
  assert.equal(updated.slots[3].scheduled, "2027-01-05");
  assert.equal(updated.slots[6].scheduled, "2027-01-12");
  assert.equal(updated.slots[6].id, b.slots[3].id);
  dataSchema.parse({ ...data, blocks: [updated] });
});
test("V6 groups by first week, counts isolated moves, stops on send, excludes unreported days", () => {
  const b = notebook(program).blocks[0];
  const a: Attempt = {
    id: "1",
    name: "Green",
    time: 1,
    problemId: "p",
    angle: "Vertical",
    grade: "V6",
    outcome: "isolated",
    reason: "",
    hard: true,
  };
  const log = (i: number, attempts: Attempt[]) => {
    const slot = b.slots[i];
    slot.visit = { ...newVisit(slot, "guided"), startedAt: i, status: "complete", attempts };
  };
  log(0, [a, a, a, a]);
  log(1, []);
  log(12, [{ ...a, outcome: "send" }, a, { ...a, problemId: "q" }]);
  let s = summarize(b);
  assert.equal(s.weeks[1].hard, null);
  assert.equal(s.weeks[0].hard, 4);
  assert.equal(s.cohorts[0].quick, 1);
  assert.equal(s.v6.pending, 1);
  assert.equal(s.problems[0].tries, 5);
  log(0, [a, a, a, a, a]);
  s = summarize(b);
  assert.equal(s.v6.quick, 0);
});

test("the earliest date is up next after rescheduling, unless there is a draft", async () => {
  const { nextSlot } = await import("../lib/schedule");
  const block = startBlock(notebook(program).blocks[0], "2026-12-22");
  block.slots[0].scheduled = "2026-12-25";
  assert.equal(nextSlot(block)?.day, "Thursday");
  block.slots[0].visit = newVisit(block.slots[0], "guided");
  assert.equal(nextSlot(block)?.day, "Tuesday");
});

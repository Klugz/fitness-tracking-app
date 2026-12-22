import test from "node:test";
import assert from "node:assert/strict";
import { program } from "../lib/program";
import {
  notebook,
  startBlock,
  repeatWeek,
  newVisit,
  todaySlot,
  currentPeriod,
  displayWeeks,
  ensureSchedule,
  prescription,
  shift,
} from "../lib/schedule";
import { dataSchema, planSchema, weekdays, type Plan, type Attempt } from "../lib/model";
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

const monday = "2026-12-21";
test("Monday is a rest day in preview and after Monday activation, without pulling Tuesday forward", () => {
  const fresh = notebook(program).blocks[0];
  assert.equal(todaySlot(fresh, monday), undefined);
  assert.equal(todaySlot(fresh, shift(monday, 1))?.day, "Tuesday");
  const block = startBlock(fresh, monday);
  assert.deepEqual(
    block.slots.slice(0, 3).map((s) => s.scheduled),
    ["2026-12-22", "2026-12-24", "2026-12-26"],
  );
  assert.equal(todaySlot(block, monday), undefined);
  assert.equal(todaySlot(block, "2026-12-22")?.day, "Tuesday");
  assert.equal(todaySlot(block, "2026-12-28"), undefined);
  assert.equal(currentPeriod(block, "2026-12-28").week, 2);
  assert.equal(todaySlot(block, "2026-12-29")?.week, 2);
  assert.equal(currentPeriod(block, shift(monday, 84)).ended, true);
  assert.equal(todaySlot(block, shift(monday, 85)), undefined);
});

test("past drafts, skips, and rescheduling never promote another day's workout", () => {
  const block = startBlock(notebook(program).blocks[0], monday);
  block.slots[0].scheduled = "2026-12-25";
  assert.equal(todaySlot(block, "2026-12-22"), undefined);
  assert.equal(todaySlot(block, "2026-12-25")?.day, "Tuesday");
  const first = block.slots[0];
  first.visit = { ...newVisit(first, "guided"), date: "2026-12-23" };
  assert.equal(todaySlot(block, "2026-12-23")?.id, first.id);
  assert.equal(todaySlot(block, "2026-12-24")?.day, "Thursday");
  assert.equal(todaySlot(block, "2026-12-25"), undefined);
  block.slots[1].visit = { ...newVisit(block.slots[1], "recap"), status: "skipped" };
  assert.equal(todaySlot(block, "2026-12-24"), undefined);
});

test("all seven weekdays keep their names across year boundaries, regardless of start weekday", () => {
  const w = program.weeks[0];
  const plan: Plan = {
    ...program,
    weeks: [{ ...w, sessions: weekdays.map((day) => ({ ...w.sessions[0], day })) }],
  };
  planSchema.parse(plan);
  for (let i = 0; i < 7; i++) {
    const start = shift(monday, i + 5);
    const block = startBlock(notebook(plan).blocks[0], start);
    for (let j = 0; j < 7; j++)
      assert.equal(todaySlot(block, shift(start, j))?.day, weekdays[(i + 5 + j) % 7]);
    assert.equal(todaySlot(block, shift(start, 7)), undefined);
  }
  plan.weeks[0].sessions[1].day = "Monday";
  assert.equal(planSchema.safeParse(plan).success, false);
});

test("ongoing cycles preserve rest weeks and actual week numbers without mutating visits or templates", () => {
  const w = program.weeks[0];
  const plan: Plan = { ...program, duration: "open", weeks: [w, { ...w, number: 2, sessions: [] }] };
  const data = notebook(plan);
  const b = startBlock(data.blocks[0], monday);
  const s = b.slots[0];
  s.visit = { ...newVisit(s, "recap"), status: "complete", date: "2026-12-22" };
  const date = shift(monday, 57);
  const expanded = ensureSchedule(b, date);
  assert.equal(displayWeeks(expanded).length, 10);
  assert.equal(expanded.plan.weeks.length, 2);
  assert.equal(expanded.slots[0], s);
  assert.equal(todaySlot(expanded, shift(monday, 8)), undefined);
  assert.equal(todaySlot(expanded, date)?.week, 9);
  assert.equal(prescription(expanded, todaySlot(expanded, date)!).title, w.sessions[0].title);
  assert.equal(ensureSchedule(expanded, date), expanded);
  assert.equal(repeatWeek(expanded, 1), expanded);
  assert.equal(dataSchema.safeParse({ ...data, blocks: [expanded] }).success, true);
  assert.equal(planSchema.safeParse({ ...plan, weeks: [{ ...w, sessions: [] }] }).success, false);
});

test("legacy fixed plans repair only auto-shifted dates, retaining manual changes, repeats and visits", () => {
  const b = repeatWeek(startBlock(notebook(program).blocks[0], monday), 1);
  delete b.plan.duration;
  delete b.plan.sport;
  for (const s of b.slots) s.scheduled = shift(s.scheduled!, -1);
  b.slots[1].scheduled = "2026-12-30";
  b.slots[2].visit = newVisit(b.slots[2], "recap");
  const fixed = ensureSchedule(b, monday);
  assert.equal(fixed.slots[0].scheduled, "2026-12-22");
  assert.equal(fixed.slots[1].scheduled, "2026-12-30");
  assert.equal(fixed.slots[2], b.slots[2]);
  assert.equal(fixed.slots[3].scheduled, "2026-12-29");
  assert.equal(currentPeriod(fixed, "2026-12-29").repeat, 1);
  assert.equal(fixed.slots[6].scheduled, "2027-01-05");
  assert.equal(ensureSchedule(fixed, monday), fixed);
});

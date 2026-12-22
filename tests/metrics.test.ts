import { strict as assert } from "node:assert";
import test from "node:test";
import { type Plan, type Prescription, type Slot, type Visit } from "../lib/model";
import { ensureSchedule, newBlock, newVisit, repeatWeek, startBlock } from "../lib/schedule";
import { summarize } from "../lib/metrics";

const workout: Prescription = {
  day: "Sunday",
  title: "Legs",
  subtitle: "Squats",
  minutes: "30 min",
  effort: "6",
  cap: 0,
  rounds: 0,
  moves: 0,
  starts: 0,
  steps: [
    { kind: "exercise", title: "Warm up", duration: "5 min", detail: "Walk", rest: 0 },
    { kind: "strength", title: "Strength", duration: "25 min", detail: "Squat", rest: 60 },
  ],
  lifts: [{ name: "Squat", sets: 2, reps: "8", rest: 60, note: "" }],
};
const template: Plan = {
  version: "1",
  title: "General",
  sport: "general",
  duration: "open",
  weeks: [
    { number: 1, phase: "Base", focus: "", light: false, sessions: [workout, { ...workout, day: "Monday" }] },
    { number: 2, phase: "Rest", focus: "", light: true, sessions: [] },
  ],
};

function log(slot: Slot, detail: Partial<Visit>) {
  slot.visit = { ...newVisit(slot, "recap"), date: slot.scheduled!, status: "complete", ...detail };
}

test("open plans keep each cycle's volume, respect rest weeks and exclude drafts", () => {
  const block = ensureSchedule(startBlock(newBlock(template), "2026-02-02"), "2026-02-16");
  const [sunday, monday, nextSunday, draft] = block.slots;
  log(sunday, { minutes: 30, rpe: 4 });
  log(monday, { minutes: 45, rpe: 6 });
  log(nextSunday, {
    minutes: 60,
    rpe: 8,
    sets: [
      { exercise: "Squat", index: 1, load: "20 kg", reps: 8, rir: 2 },
      { exercise: "Squat", index: 2, load: "20 kg", reps: null, rir: null },
    ],
  });
  log(draft, { minutes: 50, rpe: 10, status: "draft" });
  const summary = summarize(block);
  assert.deepEqual(
    summary.weeks.map((w) => w.week),
    [1, 2, 3, 4],
  );
  assert.deepEqual(
    summary.weeks.map((w) => w.scheduled),
    [2, 0, 2, 0],
  );
  assert.deepEqual(
    summary.weeks.map((w) => w.load),
    [390, null, 480, null],
  );
  assert.deepEqual(
    summary.weeks.map((w) => w.hard),
    [null, null, null, null],
  );
  assert.deepEqual(
    summary.weeks.map((w) => w.sets),
    [0, 0, 1, 0],
  );
  assert.equal(summary.minutes, 135);
  assert.equal(summary.averageRpe, 6);
  assert.equal(summary.reps, 8);
  assert.equal(summary.sets, 1);
});

test("zero-cap days depend on the actual prescription, including repeats", () => {
  const plan: Plan = {
    version: "1",
    title: "Custom climbing",
    weeks: [
      {
        number: 1,
        light: false,
        phase: "Base",
        focus: "",
        sessions: [
          { ...workout, day: "Tuesday", cap: 0 },
          { ...workout, day: "Sunday", cap: 4 },
        ],
      },
    ],
  };
  const block = repeatWeek(startBlock(newBlock(plan), "2026-02-02"), 1);
  log(block.slots[0], { extraHard: 2 });
  log(block.slots[1], { extraHard: 3 });
  log(block.slots[2], { extraHard: 1 });
  log(block.slots[3], { extraHard: 6 });
  const [week] = summarize(block).weeks;
  assert.equal(week.hard, 12);
  assert.equal(week.cap, 8);
  assert.equal(week.outside, 3);
});

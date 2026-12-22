import assert from "node:assert/strict";
import test from "node:test";
import { planSchema } from "../lib/model";
import { program } from "../lib/program";

test("all 36 planned visits survive plan export and import", () => {
  const restored = planSchema.parse(JSON.parse(JSON.stringify(program)));
  assert.deepEqual(restored, program);
  assert.equal(restored.weeks.length, 12);
  for (const week of restored.weeks) {
    assert.deepEqual(week.sessions.map(s => s.day), ["Tuesday", "Thursday", "Saturday"]);
    for (const { steps, lifts } of week.sessions) {
      assert.equal(steps.filter(s => s.kind === "strength").length, lifts.length ? 1 : 0);
      assert.ok(steps.slice(0, 3).every(s => s.kind === "warmup"));
      assert.ok(steps.every(s => s.title && s.detail && s.duration));
    }
  }
});

test("weekly ceilings and reduced sessions match the 12-week training guide", () => {
  const weeks = program.weeks;
  assert.deepEqual(weeks.map(w => w.sessions[0].cap), [0,4,5,0,5,6,6,0,5,6,5,4]);
  assert.deepEqual(weeks.map(w => w.sessions[1].rounds), [2,2,3,1,3,3,3,1,3,3,2,1]);
  assert.deepEqual(weeks.map(w => w.sessions[1].moves), [12,14,12,12,12,14,16,14,12,14,12,12]);
  assert.deepEqual(weeks.map(w => w.sessions[2].starts), [4,5,6,3,5,6,6,3,5,5,4,3]);
  assert.deepEqual(weeks.filter(w => w.light).map(w => w.number), [1,4,8,12]);
  assert.deepEqual(weeks.filter(w => w.phase === "Deload").map(w => w.number), [4,8]);
  assert.equal(weeks[11].phase, "Taper");
  for (const { light, sessions: [tue, thu, sat] } of weeks) {
    assert.equal(tue.steps.some(s => s.kind === "project"), tue.cap > 0);
    assert.deepEqual([tue.rounds, tue.moves, tue.starts, thu.cap, thu.starts, sat.cap, sat.rounds, sat.moves], Array(8).fill(0));
    const benchmark = thu.steps.findIndex(s => s.kind === "benchmark");
    assert.ok(benchmark > 0 && benchmark < thu.steps.findIndex(s => s.kind === "circuit"));
    assert.ok(sat.steps.some(s => s.kind === "sequence"));
    assert.deepEqual(tue.lifts.map(l => l.sets), light ? [1,1,1,1,1] : [3,2,2,2,2]);
    assert.deepEqual(sat.lifts.map(l => l.sets), light ? [1,1,1,1,1] : [3,2,2,2,2,2]);
    assert.deepEqual(thu.lifts, []);
  }
});

test("the reset, deload and taper keep their distinct skill and effort prescriptions", () => {
  const [reset, , , deload, , build, , , , , , taper] = program.weeks;
  assert.ok(reset.sessions.every(s => s.effort.endsWith("6")));
  assert.ok(reset.sessions[2].steps.some(s => s.detail.includes("slow reaches")));
  assert.ok(deload.sessions[2].steps.some(s => s.duration === "1 traverse"));
  assert.equal(build.sessions[0].steps.find(s => s.kind === "project")?.rest, 240);
  assert.equal(build.sessions[1].steps.find(s => s.kind === "circuit")?.rest, 180);
  assert.ok(taper.sessions[0].steps.some(s => s.kind === "project"));
  assert.ok(taper.sessions[1].steps.some(s => s.kind === "benchmark"));
  assert.ok(taper.sessions[2].steps.some(s => s.duration === "1 traverse"));
});

test("the example template imports as an open cycle including its rest week", async () => {
  const { readFile } = await import("node:fs/promises");
  const { previewImport } = await import("../lib/transfer");
  const { newBlock, startBlock, ensureSchedule, todaySlot } = await import("../lib/schedule");
  const source = await readFile("examples/strength-cycle.json", "utf8");
  const preview = previewImport(source, "plan");
  assert.ok(preview.kind === "plan");
  assert.equal(preview.plan.sport, "general");
  const b = ensureSchedule(startBlock(newBlock(preview.plan), "2026-12-21"), "2027-01-04");
  assert.equal(todaySlot(b, "2026-12-21")?.week, 1);
  assert.equal(todaySlot(b, "2026-12-28"), undefined);
  assert.equal(todaySlot(b, "2027-01-04")?.week, 3);
});

import assert from "node:assert/strict";
import test from "node:test";
import { program } from "../lib/program";
import { newVisit, notebook, repeatWeek, startBlock } from "../lib/schedule";
import { applyImport, backup, coachingReport, csvTables, markdownReport, previewImport } from "../lib/transfer";

function sample() {
  const data = notebook(program);
  const block = startBlock(data.blocks[0], "2026-12-22");
  const [easy, test, skipped, project, draft] = block.slots;
  block.reflection = "Private reflection";
  easy.visit = {
    ...newVisit(easy, "recap"), status: "complete", minutes: 55, rpe: 4,
    symptom: "Private symptoms", morning: "Private check", notes: '=note,"Private"\nnew line',
    sets: [
      { exercise: "Ring dip", index: 0, load: "Private setup", reps: 5, rir: 3 },
      { exercise: "Split squat", index: 0, load: "12.5 kg", reps: 10, rir: 2 },
    ],
  };
  test.visit = {
    ...newVisit(test, "guided"), status: "complete", minutes: 60, rpe: 5,
    benchmark: "Private location", clean: 0, cuts: null, fall: 2, circuits: [12, 10],
  };
  skipped.visit = { ...newVisit(skipped, "recap"), status: "skipped" };
  project.visit = {
    ...newVisit(project, "guided"), status: "complete", minutes: 90, rpe: 8,
    extraHard: 2, attempts: [
      { id: "1", problemId: "p", name: "Private name", angle: "Slab", grade: "V6", time: 12, hard: true, outcome: "isolated", reason: "Feet cut" },
      { id: "2", problemId: "p", name: "Private name", angle: "Slab", grade: "V6", time: 16, hard: true, outcome: "send", reason: "" },
    ],
  };
  draft.visit = newVisit(draft, "guided");
  data.blocks[0] = block;
  return data;
}

test("report retains metrics and aliases across attempts without disclosing personal notes", () => {
  const block = sample().blocks[0];
  const report = coachingReport(block);
  assert.doesNotMatch(JSON.stringify(report), /Private/);
  assert.doesNotMatch(JSON.stringify(csvTables(report)), /Private/);
  assert.doesNotMatch(markdownReport(report), /Private/);
  assert.equal(report.sessions[0].visit?.sets[1].load, "12.5 kg");
  assert.equal(report.summary.completed, 3);
  assert.equal(report.summary.minutes, 205);
  assert.deepEqual(report.summary.v6, { tried: 1, quick: 1, pending: 0, angles: 1 });
  assert.equal(report.summary.problems[0].tries, 2);
  assert.equal(report.sessions[3].hard, 4);
  assert.equal(report.sessions[1].visit?.clean, 0);
  assert.equal(report.sessions[1].visit?.cuts, null);
  assert.deepEqual(report.sessions.slice(0, 6).map(s => s.hard), [0, 0, null, 4, null, null]);
  assert.equal(block.slots[0].visit?.symptom, "Private symptoms");
});

test("recovery and notes are separate choices and spreadsheets quote untrusted text", () => {
  const block = sample().blocks[0];
  const notes = coachingReport(block, { notes: true, symptoms: false });
  const tables = csvTables(notes);
  assert.equal(tables.recovery, undefined);
  assert.ok(tables.sessions.includes('"\'=note,""Private""\nnew line"'));
  assert.ok(tables["climbing-attempts"].includes("Private name"));
  assert.match(markdownReport(notes), /Private reflection/);
  assert.doesNotMatch(JSON.stringify(notes), /Private symptoms|Private check/);
  const recovery = coachingReport(block, { notes: false, symptoms: true });
  assert.ok(csvTables(recovery).recovery?.includes("Private symptoms"));
  assert.doesNotMatch(JSON.stringify(recovery), /Private name|Private reflection/);
});

test("a plan creates a fresh paused block only on confirmation, and backups preserve every block", () => {
  const current = sample();
  current.blocks[0] = repeatWeek(current.blocks[0], 1);
  const preview = previewImport(JSON.stringify(program), "plan");
  const updated = applyImport(current, preview);
  assert.equal(current.blocks.length, 1);
  assert.deepEqual(updated.blocks[0], current.blocks[0]);
  assert.equal(updated.activeId, updated.blocks[1].id);
  assert.equal(updated.blocks[1].paused, true);
  assert.ok(updated.blocks[1].slots.every(s => !s.visit && !s.scheduled));
  const full = previewImport(JSON.stringify(backup(updated)), "backup");
  assert.deepEqual(applyImport(notebook(program), full), updated);
});

test("invalid or incomplete files cannot replace the notebook", () => {
  const current = sample();
  assert.throws(() => previewImport("bad", "plan"), /JSON/);
  assert.throws(() => previewImport(JSON.stringify({ ...program, weeks: [] }), "plan"), /Invalid/);
  assert.throws(() => previewImport(JSON.stringify(coachingReport(current.blocks[0])), "backup"), /backup/);
  const file = backup(current);
  assert.throws(() => previewImport(JSON.stringify({ ...file, version: 2 }), "backup"), /backup/);
  file.data.blocks[0].slots.pop();
  assert.throws(() => previewImport(JSON.stringify(file), "backup"), /missing/);
  assert.equal(current.blocks[0].slots.length, 36);
});

test("conditioning is separate from climbing totals and keeps notes private by default", () => {
  const data = sample();
  const block = data.blocks[0];
  assert.equal(csvTables(coachingReport(block)).conditioning, undefined);
  block.conditioning = [
    { id: "sun", week: 1, date: "2026-12-27", kind: "Cycling", minutes: 20, rpe: 3, notes: "Private ride" },
  ];
  const report = coachingReport(block);
  assert.equal(report.summary.completed, 3);
  assert.equal(report.summary.minutes, 205);
  assert.equal(report.sessions.length, 36);
  assert.equal(report.conditioning[0].minutes, 20);
  assert.match(markdownReport(report), /conditioning totalled 20 minutes/);
  assert.doesNotMatch(JSON.stringify(report), /Private ride/);
  assert.match(csvTables(report).conditioning!, /"Cycling",20,3,""/);
  const optedIn = coachingReport(block, { notes: true, symptoms: false });
  assert.match(csvTables(optedIn).conditioning!, /Private ride/);
  assert.deepEqual(backup(data).data.blocks[0].conditioning, block.conditioning);
});

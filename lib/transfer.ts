import { z } from "zod";
import { summarize } from "./metrics";
import {
  dataSchema,
  hardTries,
  planSchema,
  templateIndex,
  type Block,
  type Data,
  type Plan,
  type Visit,
} from "./model";
import { displayWeeks, newBlock, prescription } from "./schedule";

const backupSchema = z.strictObject({
  format: z.literal("crux-backup"),
  version: z.literal(1),
  data: dataSchema,
});

export function backup(data: Data) {
  return backupSchema.parse({ format: "crux-backup", version: 1, data });
}

export type Preview = { kind: "plan"; plan: Plan } | { kind: "backup"; data: Data };

function completeSchedule(block: Block) {
  // An open plan stores a short template but can have many full cycles of slots.
  // A scheduled rest week has no slots. Each manual repeat needs a complete set.
  const occurrences = new Map<number, Map<number, Set<string>>>();
  for (const slot of block.slots) {
    if (block.plan.duration === "open" && slot.repeat !== 0) return false;
    const week = occurrences.get(slot.week) ?? new Map<number, Set<string>>();
    const days = week.get(slot.repeat) ?? new Set<string>();
    if (days.has(slot.day)) return false;
    days.add(slot.day);
    week.set(slot.repeat, days);
    occurrences.set(slot.week, week);
  }
  return displayWeeks(block).every(({ number, sessions }) => {
    const week = occurrences.get(number);
    if (!sessions.length) return !week;
    if (!week) return false;
    for (let i = 0; i < week.size; i++) {
      const days = week.get(i);
      if (!days || days.size !== sessions.length || !sessions.every((s) => days.has(s.day))) return false;
    }
    return true;
  });
}

/** Parsing never mutates the active block. Only applyImport commits a preview. */
export function previewImport(source: string, kind: Preview["kind"]): Preview {
  let input: unknown;
  try {
    input = JSON.parse(source.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("Choose a valid JSON file.");
  }
  if (kind === "plan") {
    const result = planSchema.safeParse(input);
    if (!result.success) {
      const field = result.error.issues[0]?.path.join(".");
      throw new Error(`Invalid training plan${field ? ` at ${field}` : ""}. Check the plan template.`);
    }
    return { kind, plan: result.data };
  }
  const result = backupSchema.safeParse(input);
  if (!result.success)
    throw new Error("Choose a complete Crux backup, version 1. Coaching reports cannot restore a log.");
  if (!result.data.data.blocks.every(completeSchedule)) {
    throw new Error("The backup has missing or duplicate sessions.");
  }
  return { kind, data: result.data.data };
}

export function applyImport(current: Data, preview: Preview): Data {
  if (preview.kind === "backup") return preview.data;
  const block = newBlock(preview.plan);
  return { ...current, activeId: block.id, blocks: [...current.blocks, block] };
}

export type Disclosure = { notes: boolean; symptoms: boolean };

function alias(names: Map<string, string>, prefix: string, key: string) {
  if (!key) return "";
  if (!names.has(key)) names.set(key, `${prefix} ${names.size + 1}`);
  return names.get(key)!;
}

export function coachingReport(block: Block, include: Disclosure = { notes: false, symptoms: false }) {
  const sport = block.plan.sport ?? "climbing";
  const duration = block.plan.duration ?? "fixed";
  const climbing = sport === "climbing";
  const templateWeek = (week: number) => templateIndex(block.plan, week) + 1;
  const benchmarks = new Map<string, string>();
  const problems = new Map<string, string>();
  const setups = new Map<string, string>();
  // Redact before aggregation so a project label cannot resurface in a chart.
  const redact = (visit: Visit): Visit => ({
    ...visit,
    notes: include.notes ? visit.notes : "",
    symptom: include.symptoms ? visit.symptom : "",
    morning: include.symptoms ? visit.morning : "",
    benchmark: include.notes ? visit.benchmark : alias(benchmarks, "Benchmark", visit.benchmark),
    attempts: visit.attempts.map((a) => ({
      ...a,
      name: include.notes || !a.name ? a.name : alias(problems, "Problem", a.problemId),
    })),
    sets: visit.sets.map((s) => ({
      ...s,
      load:
        include.notes || /^\s*(?:[+-]?\d+(?:[.,]\d+)?\s*(?:kg)?|bw|bodyweight)\s*$/i.test(s.load)
          ? s.load
          : alias(setups, "Setup", s.load),
    })),
  });
  const slots = block.slots.map((s) => ({ ...s, visit: s.visit ? redact(s.visit) : null }));
  const conditioning = (block.conditioning ?? []).map((entry) => ({
    ...entry,
    notes: include.notes ? entry.notes : "",
  }));
  const {
    weeks,
    problems: projects,
    failures,
    attempts,
    sends,
    v6,
    cohorts,
    ...totals
  } = summarize({ ...block, slots, conditioning });
  const summary = {
    ...totals,
    weeks: weeks.map(({ hard, cap, outside, ...week }) => ({
      ...week,
      templateWeek: templateWeek(week.week),
      ...(climbing && { hard, cap, outside }),
    })),
    ...(climbing && { problems: projects, failures, attempts, sends, v6, cohorts }),
  };
  function result(v: Visit) {
    const {
      attempts,
      extraHard,
      hardConfirmed,
      benchmark,
      clean,
      cuts,
      fall,
      circuits,
      starts,
      ...training
    } = v;
    return {
      ...training,
      ...(climbing && { attempts, extraHard, hardConfirmed, benchmark, clean, cuts, fall, circuits, starts }),
    };
  }
  return {
    format: "crux-coaching",
    version: 1,
    include,
    sport,
    duration,
    plan: block.plan,
    start: block.start,
    conditioning,
    reflection: include.notes ? block.reflection : "",
    units: {
      minutes: "min",
      rest: "s",
      time: "Unix ms",
      load: "kg or setup",
      rpe: "1–10",
      rir: "reps in reserve",
    },
    definitions: {
      summary:
        "Completed visits only. Null means unrecorded. A week with zero scheduled visits is a rest week.",
      week:
        duration === "open"
          ? "Week counts from the start. Template week repeats each cycle. Totals cover scheduled cycles so far."
          : "Repeated visits count toward the same numbered week.",
      load: "Sum of completed session minutes multiplied by each session’s effort rating. Conditioning is separate.",
      steps: "Completed step indices start at zero and refer to the session in the template week.",
      ...(climbing && {
        hard: "All hard attempts plus extraHard. A cap is a maximum, never a quota.",
        quick:
          "Distinct named V6s sent in five tries or fewer, grouped by first-try week. Pending means unfinished with fewer than five tries.",
        feet: "Clean contacts out of ten. Compare cuts only on the same six moves. A fall leaves cuts blank.",
      }),
    },
    summary,
    sessions: slots.map((slot) => {
      const plan = prescription(block, slot);
      const v = slot.visit;
      const counted =
        v && v.status !== "skipped" && (v.status === "complete" || v.hardConfirmed || hardTries(v) > 0);
      return {
        ...slot,
        templateWeek: templateWeek(slot.week),
        title: plan.title,
        plannedSteps: plan.steps.length,
        visit: v && result(v),
        ...(climbing && {
          cap: plan.cap,
          hard: counted ? hardTries(v) : null,
          plannedRounds: plan.rounds,
          plannedMoves: plan.moves,
          plannedStarts: plan.starts,
        }),
      };
    }),
  };
}

export type Report = ReturnType<typeof coachingReport>;
type Cell = string | number | boolean | null | undefined;

function csvCell(cell: Cell) {
  if (cell == null) return "";
  if (typeof cell !== "string") return String(cell);
  // Quoting delimits fields. An apostrophe also stops spreadsheet formula evaluation.
  const prefix = /^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(cell) ? "'" : "";
  return '"' + prefix + cell.replaceAll('"', '""') + '"';
}

function csv(rows: Cell[][]) {
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function csvTables(report: Report) {
  const climbing = report.sport === "climbing";
  const weeks: Cell[][] = [
    [
      "week",
      "template_week",
      "light",
      "scheduled",
      "completed",
      "minutes",
      "mean_rpe",
      "load",
      "sets",
      "reps",
      ...(climbing ? ["hard", "cap", "outside"] : []),
    ],
  ];
  for (const w of report.summary.weeks) {
    weeks.push([
      w.week,
      w.templateWeek,
      w.light,
      w.scheduled,
      w.completed,
      w.minutes,
      w.rpe,
      w.load,
      w.sets,
      w.reps,
      ...(climbing ? [w.hard, w.cap, w.outside] : []),
    ]);
  }
  const common = ["visit_id", "week", "repeat", "day", "date", "status", "template_week", "session"];
  const sessions: Cell[][] = [
    [
      ...common,
      "scheduled",
      "minutes",
      "rpe",
      "planned_steps",
      "completed_steps",
      ...(climbing
        ? [
            "cap",
            "hard",
            "unassigned_hard",
            "benchmark",
            "clean_of_10",
            "cuts",
            "fall_move",
            "planned_rounds",
            "planned_moves",
            "round_moves",
            "planned_starts",
            "starts",
          ]
        : []),
      "notes",
    ],
  ];
  const attempts: Cell[][] = [
    [
      ...common,
      "attempt_id",
      "time_ms",
      "problem_id",
      "problem",
      "grade",
      "angle",
      "hold",
      "outcome",
      "hard",
      "reason",
    ],
  ];
  const sets: Cell[][] = [[...common, "exercise", "set_index", "load_kg_or_setup", "reps", "rir"]];
  const recovery: Cell[][] = [[...common, "during", "next_morning"]];
  for (const s of report.sessions) {
    const v = s.visit;
    const row = [s.id, s.week, s.repeat, s.day, v?.date, v?.status ?? "unlogged", s.templateWeek, s.title];
    sessions.push([
      ...row,
      s.scheduled,
      v?.minutes,
      v?.rpe,
      s.plannedSteps,
      v?.completedSteps?.length,
      ...(climbing
        ? [
            s.cap,
            s.hard,
            s.hard === null ? null : v?.extraHard,
            v?.benchmark,
            v?.clean,
            v?.cuts,
            v?.fall,
            s.plannedRounds,
            s.plannedMoves,
            v?.circuits?.join("|"),
            s.plannedStarts,
            v?.starts,
          ]
        : []),
      v?.notes,
    ]);
    if (!v) continue;
    for (const a of v.attempts ?? [])
      attempts.push([
        ...row,
        a.id,
        a.time,
        a.problemId,
        a.name,
        a.grade,
        a.angle,
        a.hold,
        a.outcome,
        a.hard,
        a.reason,
      ]);
    for (const set of v.sets) sets.push([...row, set.exercise, set.index, set.load, set.reps, set.rir]);
    if (report.include.symptoms) recovery.push([...row, v.symptom, v.morning]);
  }
  return {
    weeks: csv(weeks),
    sessions: csv(sessions),
    "strength-training": csv(sets),
    ...(climbing ? { "climbing-attempts": csv(attempts) } : {}),
    ...(report.conditioning.length
      ? {
          conditioning: csv([
            ["activity_id", "week", "date", "kind", "minutes", "rpe", "notes"],
            ...report.conditioning.map((e) => [e.id, e.week, e.date, e.kind, e.minutes, e.rpe, e.notes]),
          ]),
        }
      : {}),
    ...(report.include.symptoms ? { recovery: csv(recovery) } : {}),
  };
}

export function markdownReport({
  summary,
  sessions,
  conditioning,
  reflection,
  duration,
  plan,
  sport,
}: Report) {
  const { v6, weeks } = summary;
  const open = duration === "open";
  const climbing = sport === "climbing";
  const columns = [
    "Week",
    ...(open ? ["Template week"] : []),
    "Visits",
    "Minutes",
    "Mean effort",
    "Load",
    ...(climbing ? ["Hard tries", "Limit"] : ["Sets", "Reps"]),
  ];
  const row = (cells: (string | number)[]) => "| " + cells.join(" | ") + " |";
  return [
    climbing ? "# Climbing progress" : "# Training progress",
    "",
    ...(open
      ? [
          `Open-ended plan with a ${plan.weeks.length}-week cycle. This report covers the first ${weeks.length} scheduled ${weeks.length === 1 ? "week" : "weeks"}.`,
          "",
        ]
      : []),
    `${summary.completed} ${open ? "" : "of " + sessions.length + " scheduled "}sessions completed, totalling ${summary.minutes} minutes.`,
    ...(conditioning.length
      ? ["", `Additional conditioning totalled ${conditioning.reduce((n, e) => n + e.minutes, 0)} minutes.`]
      : []),
    "",
    v6
      ? `You sent ${v6.quick} of ${v6.tried} named V6s in five tries or fewer, covering ${v6.angles} wall angles. ${v6.pending} still have fewer than five attempts without a send.`
      : `You logged ${summary.sets} working sets and ${summary.reps} reps.`,
    "",
    "## Weekly results",
    "",
    row(columns),
    row(columns.map(() => "---")),
    ...weeks.map((w) =>
      row([
        `${w.week}${w.light ? " (light)" : ""}`,
        ...(open ? [w.templateWeek] : []),
        w.scheduled ? `${w.completed}/${w.scheduled}` : "Rest",
        w.completed ? w.minutes : "–",
        w.rpe ?? "–",
        w.load ?? "–",
        ...(climbing
          ? [w.hard ?? "–", w.scheduled ? (w.cap ?? "–") : "–"]
          : [w.completed ? w.sets : "–", w.completed ? w.reps : "–"]),
      ]),
    ),
    "",
    "Only completed visits contribute to results. Weekly load sums minutes × effort for each rated visit.",
    open ? "Each cycle continues the week count." : "Repeated weeks count toward the same week number.",
    ...(reflection
      ? ["", "## Reflection", "", ...reflection.split(/\r\n?|\n/).map((line) => "    " + line)]
      : []),
    "",
  ].join("\n");
}

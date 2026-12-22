import { z } from "zod";

const id = z.string().min(1).max(128);
const text = z.string().max(5000);
const count = z.int().min(0).max(10000);
export const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
const day = z.enum(weekdays);
const stepSchema = z.object({
  title: text,
  detail: text,
  duration: text,
  kind: z.enum(["warmup", "drill", "project", "benchmark", "circuit", "sequence", "strength", "exercise"]),
  rest: count,
});
const liftSchema = z.object({ name: text, sets: count.min(1).max(20), reps: text, rest: count, note: text });
const prescriptionSchema = z.object({
  day,
  title: text,
  subtitle: text,
  minutes: text,
  effort: text,
  cap: count,
  rounds: count.max(50),
  moves: count,
  starts: count,
  steps: z.array(stepSchema).min(1).max(40),
  lifts: z.array(liftSchema).max(24),
});
const weekSchema = z
  .object({
    number: count.min(1),
    phase: text,
    focus: text,
    light: z.boolean(),
    sessions: z.array(prescriptionSchema).max(7),
  })
  .refine((w) => new Set(w.sessions.map((s) => s.day)).size === w.sessions.length, "Duplicate day in week");
export const planSchema = z
  .object({
    version: id,
    title: text.min(1),
    // Legacy notebooks omit both fields. Keep them optional for lossless sync and restore.
    duration: z.enum(["fixed", "open"]).optional(),
    sport: z.enum(["climbing", "general"]).optional(),
    weeks: z.array(weekSchema).min(1).max(520),
  })
  .refine((p) => p.weeks.some((w) => w.sessions.length > 0), "Include at least one session")
  .refine((p) => p.weeks.every((w, i) => w.number === i + 1), "Number weeks consecutively from 1");
export function templateIndex(plan: Plan, week: number) {
  return plan.duration === "open" ? (week - 1) % plan.weeks.length : week - 1;
}
const attemptSchema = z.object({
  id,
  time: z.number(),
  problemId: text,
  name: text,
  angle: text,
  grade: text,
  hold: text.optional(),
  hard: z.boolean(),
  outcome: z.enum(["send", "fall", "isolated"]),
  reason: text,
  assigned: z.boolean().optional(),
});
const setSchema = z.object({
  exercise: text,
  index: count,
  load: text,
  reps: count.nullable(),
  rir: z.number().min(0).max(20).nullable(),
});
export const visitSchema = z.object({
  id,
  week: count.min(1),
  day,
  date: z.iso.date(),
  status: z.enum(["draft", "complete", "skipped"]),
  mode: z.enum(["guided", "recap"]),
  step: count,
  startedAt: z.number(),
  restUntil: z.number(),
  minutes: count.min(1).max(1440).nullable(),
  rpe: z.number().min(1).max(10).nullable(),
  completedSteps: z.array(count).optional(),
  hardConfirmed: z.boolean().optional(),
  extraHard: count,
  symptom: text,
  morning: text,
  notes: text,
  attempts: z.array(attemptSchema),
  sets: z.array(setSchema),
  clean: count.max(10).nullable(),
  cuts: count.nullable(),
  fall: count.max(6).nullable(),
  benchmark: text,
  circuits: z.array(count),
  starts: count,
});
const slotSchema = z.object({
  id,
  week: count.min(1),
  repeat: count,
  day,
  scheduled: z.iso.date().nullable(),
  visit: visitSchema.nullable(),
});
const blockSchema = z
  .object({
    conditioning: z
      .array(
        z.object({
          id,
          week: count.min(1),
          date: z.iso.date(),
          kind: text,
          minutes: count.min(1).max(1440),
          rpe: count.min(1).max(10),
          notes: text,
        }),
      )
      .optional(),
    id,
    plan: planSchema,
    start: z.iso.date().nullable(),
    paused: z.boolean(),
    timezone: text,
    slots: z.array(slotSchema).min(1),
    reflection: text,
  })
  .refine(
    (b) =>
      b.slots.every((s) => {
        const p = b.plan.weeks[templateIndex(b.plan, s.week)]?.sessions.find((a) => a.day === s.day);
        return (
          !!p &&
          (!s.visit ||
            (s.id === s.visit.id &&
              s.day === s.visit.day &&
              s.week === s.visit.week &&
              s.visit.step < p.steps.length))
        );
      }) && new Set(b.slots.map((s) => s.id)).size === b.slots.length,
    "Invalid visit or schedule",
  );
export const dataSchema = z
  .object({
    schemaVersion: z.literal(1),
    blocks: z.array(blockSchema).min(1),
    activeId: id,
  })
  .refine(
    (d) =>
      d.blocks.some((b) => b.id === d.activeId) &&
      new Set(d.blocks.map((b) => b.id)).size === d.blocks.length,
    "Invalid training block",
  );
export type Plan = z.infer<typeof planSchema>;
export type Week = z.infer<typeof weekSchema>;
export type Prescription = z.infer<typeof prescriptionSchema>;
export type Lift = z.infer<typeof liftSchema>;
export type Step = z.infer<typeof stepSchema>;
export type Visit = z.infer<typeof visitSchema>;
export type Attempt = z.infer<typeof attemptSchema>;
export type WorkSet = z.infer<typeof setSchema>;
export type Slot = z.infer<typeof slotSchema>;
export type Block = z.infer<typeof blockSchema>;
export type Data = z.infer<typeof dataSchema>;
export const hardTries = (v: Visit) => v.attempts.filter((a) => a.hard).length + v.extraHard;

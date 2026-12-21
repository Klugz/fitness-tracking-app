import type { Block, Data, Plan, Slot, Visit } from "./model";

export const localDay = (d = new Date()) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join(
    "-",
  );
export function shift(date: string, days: number) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + days);
  return localDay(d);
}
export function dateLabel(date: string, weekday = false) {
  return new Date(date + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    weekday: weekday ? "short" : undefined,
  });
}
const offset = { Tuesday: 0, Thursday: 2, Saturday: 4 };
export function newBlock(plan: Plan): Block {
  return {
    id: crypto.randomUUID(),
    plan,
    start: null,
    paused: true,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    reflection: "",
    slots: plan.weeks.flatMap((w) =>
      w.sessions.map((s) => ({
        id: crypto.randomUUID(),
        week: w.number,
        day: s.day,
        scheduled: null,
        visit: null,
        repeat: 0,
      })),
    ),
  };
}
export function notebook(plan: Plan): Data {
  const b = newBlock(plan);
  return { schemaVersion: 1, blocks: [b], activeId: b.id };
}
export const prescription = (b: Block, s: Slot) =>
  b.plan.weeks[s.week - 1].sessions.find((p) => p.day === s.day)!;
export const nextSlot = (b: Block) =>
  b.slots.find((s) => s.visit?.status === "draft") ??
  b.slots
    .filter((s) => !s.visit)
    .sort((a, b) => (a.scheduled ?? "9999").localeCompare(b.scheduled ?? "9999"))[0];
export function startBlock(b: Block, date: string): Block {
  return {
    ...b,
    paused: false,
    start: date,
    slots: b.slots.map((s) => ({ ...s, scheduled: shift(date, 7 * (s.week - 1) + offset[s.day]) })),
  };
}
export function repeatWeek(b: Block, week: number): Block {
  const slots = b.slots.filter((s) => s.week === week);
  const end = b.slots.indexOf(slots.at(-1)!) + 1;
  const occurrence = slots.at(-1)!.repeat + 1;
  const copies = slots
    .filter((s) => s.repeat === occurrence - 1)
    .map((s) => ({
      ...s,
      id: crypto.randomUUID(),
      visit: null,
      repeat: occurrence,
      scheduled: s.scheduled ? shift(s.scheduled, 7) : null,
    }));
  return {
    ...b,
    slots: [
      ...b.slots.slice(0, end),
      ...copies,
      ...b.slots
        .slice(end)
        .map((s) => (s.visit || !s.scheduled ? s : { ...s, scheduled: shift(s.scheduled, 7) })),
    ],
  };
}
export function newVisit(s: Slot, mode: Visit["mode"]): Visit {
  return {
    id: s.id,
    week: s.week,
    day: s.day,
    date: localDay(),
    status: "draft",
    mode,
    step: 0,
    startedAt: Date.now(),
    restUntil: 0,
    minutes: null,
    rpe: null,
    extraHard: 0,
    symptom: "",
    morning: "",
    notes: "",
    attempts: [],
    sets: [],
    clean: null,
    cuts: null,
    fall: null,
    benchmark: "",
    circuits: [],
    starts: 0,
  };
}
export const patchSlot = (b: Block, slotId: string, patch: Partial<Slot>): Block => ({
  ...b,
  slots: b.slots.map((s) => (s.id === slotId ? { ...s, ...patch } : s)),
});
export const visits = (b: Block) =>
  b.slots
    .flatMap((s) => (s.visit?.status === "complete" ? [s.visit] : []))
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt - b.startedAt);

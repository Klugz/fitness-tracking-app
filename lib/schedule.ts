import { templateIndex, weekdays } from "./model";
import type { Block, Data, Plan, Slot, Visit, Week } from "./model";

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
const dayIndex = (date: string) => (new Date(date + "T12:00:00").getDay() + 6) % 7;
const elapsedWeeks = (start: string, date: string) =>
  Math.max(0, Math.floor((Date.parse(date) - Date.parse(start)) / (7 * 86400000)));

// A week spans seven local dates beginning on the chosen start day. Never
// translate the first workout onto the start date if its weekday differs.
function plannedDate(start: string, week: number, day: Slot["day"]) {
  const offset = (weekdays.indexOf(day) - dayIndex(start) + 7) % 7;
  return shift(start, 7 * (week - 1) + offset);
}

export function weekFor(plan: Plan, n: number): Week {
  const template = plan.weeks[templateIndex(plan, n)];
  return template.number === n ? template : { ...template, number: n };
}

function weekCount(b: Block) {
  const length = b.plan.weeks.length;
  if (b.plan.duration !== "open") return length;
  const last = b.slots.reduce((max, s) => Math.max(max, s.week), 1);
  // Whole cycles include any empty weeks at the end of the template.
  return Math.ceil(last / length) * length;
}

export function displayWeeks(b: Block): Week[] {
  if (b.plan.duration !== "open") return b.plan.weeks;
  return Array.from({ length: weekCount(b) }, (_, i) => weekFor(b.plan, i + 1));
}

function makeSlots(plan: Plan, first: number, last: number, start: string | null): Slot[] {
  const slots: Slot[] = [];
  for (let week = first; week <= last; week++) {
    for (const { day } of weekFor(plan, week).sessions) {
      slots.push({
        id: crypto.randomUUID(),
        week,
        day,
        scheduled: start ? plannedDate(start, week, day) : null,
        visit: null,
        repeat: 0,
      });
    }
  }
  return slots;
}

export function newBlock(plan: Plan): Block {
  return {
    id: crypto.randomUUID(),
    plan: { ...plan, duration: plan.duration ?? "fixed" },
    start: null,
    paused: true,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    reflection: "",
    slots: makeSlots(plan, 1, plan.weeks.length, null),
  };
}
export function notebook(plan: Plan): Data {
  const b = newBlock(plan);
  return { schemaVersion: 1, blocks: [b], activeId: b.id };
}
export const prescription = (b: Block, s: Slot) =>
  weekFor(b.plan, s.week).sessions.find((p) => p.day === s.day)!;
export const byDate = (a: Slot, b: Slot) =>
  a.repeat - b.repeat ||
  (a.scheduled ?? "9999").localeCompare(b.scheduled ?? "9999") ||
  weekdays.indexOf(a.day) - weekdays.indexOf(b.day);

function repeats(b: Block) {
  const counts = new Map<number, number>();
  for (const s of b.slots) {
    if (s.repeat) counts.set(s.week, Math.max(counts.get(s.week) ?? 0, s.repeat));
  }
  return counts;
}

// The calendar moves even when a workout was missed or a draft is unfinished.
export function currentPeriod(b: Block, date: string) {
  const count = weekCount(b),
    extra = repeats(b);
  let index = b.start ? elapsedWeeks(b.start, date) : 0;
  for (let week = 1; week <= count; week++) {
    const repeat = extra.get(week) ?? 0;
    if (index <= repeat) return { week, repeat: index, ended: false };
    index -= 1 + repeat;
  }
  return { week: count, repeat: extra.get(count) ?? 0, ended: b.plan.duration !== "open" };
}

export function todaySlot(b: Block, date: string): Slot | undefined {
  // Include an explicitly started session even if it was opened from a different week.
  return (
    b.slots.find((s) => s.visit?.status === "draft" && s.visit.date === date) ??
    b.slots.find(
      (s) =>
        !s.visit &&
        (b.start ? s.scheduled === date : s.week === 1 && !s.repeat && s.day === weekdays[dayIndex(date)]),
    ) ??
    b.slots.find((s) => s.visit?.status === "complete" && s.visit.date === date)
  );
}

export function startBlock(b: Block, date: string): Block {
  return {
    ...b,
    plan: { ...b.plan, duration: b.plan.duration ?? "fixed" },
    paused: false,
    start: date,
    slots: b.slots.map((s) => ({ ...s, scheduled: plannedDate(date, s.week, s.day) })),
  };
}

// Earlier releases shifted Tue/Thu/Sat by a fixed offset. Only repair untouched
// generated dates. Preserve every visit, manual reschedule and cleared date.
function upgradeDates(b: Block): Block {
  const start = b.start;
  const legacy = { Tuesday: 0, Thursday: 2, Saturday: 4 };
  const extra = repeats(b);
  let skipped = 0;
  const shifts = b.plan.weeks.map((w) => {
    const n = skipped;
    skipped += extra.get(w.number) ?? 0;
    return n;
  });
  const slots = !start
    ? b.slots
    : b.slots.map((slot) => {
        if (slot.visit || !slot.scheduled || !(slot.day in legacy)) return slot;
        const week = slot.week + shifts[slot.week - 1] + slot.repeat;
        const offset = legacy[slot.day as keyof typeof legacy];
        if (slot.scheduled !== shift(start, 7 * (week - 1) + offset)) return slot;
        return { ...slot, scheduled: plannedDate(start, week, slot.day) };
      });
  return { ...b, plan: { ...b.plan, duration: "fixed" }, slots };
}

export function ensureSchedule(b: Block, date: string): Block {
  if (!b.plan.duration) return upgradeDates(b);
  if (!b.start || b.paused || b.plan.duration !== "open") return b;
  const length = b.plan.weeks.length;
  const last = weekCount(b);
  // Materialize through next week in complete cycles, without cloning the plan.
  const needed = Math.ceil((elapsedWeeks(b.start, date) + 2) / length) * length;
  if (last >= needed) return b;
  return { ...b, slots: [...b.slots, ...makeSlots(b.plan, last + 1, needed, b.start)] };
}
export function repeatWeek(b: Block, week: number): Block {
  const slots = b.slots.filter((s) => s.week === week);
  if (b.plan.duration === "open" || !slots.length) return b;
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

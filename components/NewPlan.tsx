"use client";

import { useState, type FormEvent } from "react";
import { Check, ChevronDown, CopyPlus, Dumbbell, Plus, Trash2 } from "lucide-react";
import { planSchema, weekdays, type Plan, type Prescription, type Step, type Week } from "../lib/model";
import styles from "./NewPlan.module.css";

type Props = { plan: Plan; onCreate: (plan: Plan) => void; onCancel: () => void };
type Day = Prescription["day"];
type Draft = {
  title: string;
  minutes: string;
  effort: string;
  cap: string;
  steps: { title: string; detail: string; duration: string; rest: string }[];
  lifts: { name: string; sets: string; reps: string; rest: string; note: string }[];
};
type WeekDraft = {
  selected: Day[];
  editing: Day | null;
  drafts: Partial<Record<Day, Draft>>;
};

// Only the current week's inputs are mounted, so validate every draft before expanding the pattern.
function sessionError(draft: Draft, climbing: boolean) {
  const integer = (value: string, min = 0, max = 10000) =>
    value.trim() && Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;
  if (!draft.title.trim()) return "Enter a session name.";
  if (!integer(draft.minutes, 1, 1440) || !integer(draft.effort, 1, 10))
    return "Check the session minutes and effort.";
  if (climbing && !integer(draft.cap)) return "Check the hard try limit.";
  if (draft.steps.length + Number(climbing) + Number(draft.lifts.length > 0) > 40)
    return "Remove a step to make room for the climbing or strength section.";
  if (draft.steps.some((s) => !s.title.trim() || !integer(s.rest)))
    return "Check the step titles and rest times.";
  if (
    draft.lifts.some((l) => !l.name.trim() || !integer(l.sets, 1, 20) || !l.reps.trim() || !integer(l.rest))
  )
    return "Check the lift names, sets, reps and rest times.";
  const names = draft.lifts.map((l) => l.name.trim().toLowerCase());
  if (new Set(names).size !== names.length)
    return "Give each lift a different name to keep its sets separate.";
}

function blank(day: Day): Draft {
  return { title: day + " training", minutes: "45", effort: "6", cap: "0", steps: [], lifts: [] };
}

function session(day: Day, draft: Draft, climbing: boolean): Prescription {
  const title = draft.title.trim();
  const cap = climbing ? Number(draft.cap) : 0;
  const minutes = draft.minutes + " min";
  const lifts = draft.lifts.map((l) => ({
    ...l,
    name: l.name.trim(),
    sets: Number(l.sets),
    reps: l.reps.trim(),
    rest: Number(l.rest),
  }));
  const steps: Step[] = draft.steps.map((s) => ({
    kind: "exercise",
    title: s.title.trim(),
    detail: s.detail.trim(),
    rest: Number(s.rest),
    duration: s.duration.trim(),
  }));
  if (climbing) {
    steps.push({
      kind: "project",
      title: "Climbing attempts",
      duration: "On the wall",
      detail: cap
        ? `Up to ${cap} hard attempts, including isolated moves.`
        : "Keep it easy. No hard attempts planned.",
      rest: cap ? 240 : 0,
    });
  }
  if (lifts.length) {
    steps.push({
      kind: "strength",
      title: "Strength",
      detail: "Record your working sets.",
      duration: `${lifts.length} ${lifts.length === 1 ? "lift" : "lifts"}`,
      rest: 0,
    });
  }
  if (!steps.length) {
    steps.push({
      kind: "exercise",
      title,
      detail: "Work at your planned effort, then record your session.",
      duration: minutes,
      rest: 0,
    });
  }
  return {
    day,
    title,
    minutes,
    effort: draft.effort,
    cap,
    rounds: 0,
    moves: 0,
    starts: 0,
    steps,
    lifts,
    subtitle:
      draft.steps[0]?.title.trim() ||
      lifts[0]?.name.trim() ||
      (climbing ? "Climbing practice" : "Weekly training"),
  };
}

function Editor({
  day,
  draft,
  change,
  climbing,
}: {
  day: Day;
  draft: Draft;
  change: (d: Partial<Draft>) => void;
  climbing: boolean;
}) {
  const { steps, lifts } = draft;
  return (
    <div className={styles.editor}>
      <label className="field">
        Session name
        <input
          required
          aria-label={day + " session name"}
          maxLength={100}
          value={draft.title}
          onChange={(e) => change({ title: e.target.value })}
        />
      </label>
      <div className={styles.row}>
        <label className="field">
          Minutes
          <input
            required
            type="number"
            min="1"
            max="1440"
            value={draft.minutes}
            onChange={(e) => change({ minutes: e.target.value })}
          />
        </label>
        <label className="field">
          Effort / 10
          <input
            required
            type="number"
            min="1"
            max="10"
            value={draft.effort}
            onChange={(e) => change({ effort: e.target.value })}
          />
        </label>
        {climbing && (
          <label className="field">
            Hard try limit
            <input
              required
              type="number"
              min="0"
              max="10000"
              value={draft.cap}
              onChange={(e) => change({ cap: e.target.value })}
            />
          </label>
        )}
      </div>
      {steps.map((step, i) => {
        const label = "Step " + (i + 1);
        const update = (patch: Partial<typeof step>) =>
          change({ steps: steps.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
        return (
          <div key={i} className={styles.item}>
            <div className="split">
              <span className="eyebrow">{label}</span>
              <button
                type="button"
                className="iconbtn"
                aria-label={"Remove step " + (i + 1)}
                onClick={() => change({ steps: steps.filter((_, j) => j !== i) })}
              >
                <Trash2 />
              </button>
            </div>
            <label className="field">
              Title
              <input
                aria-label={label + " title"}
                required
                maxLength={100}
                placeholder="e.g. Easy warm-up"
                value={step.title}
                onChange={(e) => update({ title: e.target.value })}
              />
            </label>
            <label className="field">
              Instructions
              <textarea
                aria-label={label + " instructions"}
                rows={2}
                maxLength={5000}
                placeholder="Cues or exercise details"
                value={step.detail}
                onChange={(e) => update({ detail: e.target.value })}
              />
            </label>
            <div className={styles.row}>
              <label className="field">
                Duration or reps
                <input
                  aria-label={label + " duration"}
                  maxLength={60}
                  value={step.duration}
                  placeholder="10 min"
                  onChange={(e) => update({ duration: e.target.value })}
                />
              </label>
              <label className="field">
                Rest (seconds)
                <input
                  aria-label={label + " rest (seconds)"}
                  type="number"
                  required
                  min="0"
                  max="10000"
                  value={step.rest}
                  onChange={(e) => update({ rest: e.target.value })}
                />
              </label>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        className="textlink"
        disabled={steps.length + Number(climbing) + Number(lifts.length > 0) >= 40}
        onClick={() => change({ steps: [...steps, { title: "", detail: "", duration: "", rest: "0" }] })}
      >
        <Plus /> Add step
      </button>
      {climbing && <p className={styles.help}>The attempt counter follows your guided steps.</p>}
      {lifts.map((lift, i) => {
        const label = "Lift " + (i + 1);
        const update = (patch: Partial<typeof lift>) =>
          change({ lifts: lifts.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
        return (
          <div key={i} className={styles.item}>
            <div className="split">
              <span className="eyebrow">{label}</span>
              <button
                type="button"
                className="iconbtn"
                aria-label={"Remove lift " + (i + 1)}
                onClick={() => change({ lifts: lifts.filter((_, j) => j !== i) })}
              >
                <Trash2 />
              </button>
            </div>
            <label className="field">
              Lift name
              <input
                required
                aria-label={label + " name"}
                maxLength={100}
                value={lift.name}
                placeholder="e.g. Goblet squat"
                onChange={(e) => update({ name: e.target.value })}
              />
            </label>
            <div className={styles.row}>
              <label className="field">
                Sets
                <input
                  aria-label={label + " sets"}
                  type="number"
                  required
                  min="1"
                  max="20"
                  value={lift.sets}
                  onChange={(e) => update({ sets: e.target.value })}
                />
              </label>
              <label className="field">
                Reps
                <input
                  aria-label={label + " reps"}
                  required
                  maxLength={60}
                  value={lift.reps}
                  onChange={(e) => update({ reps: e.target.value })}
                />
              </label>
              <label className="field">
                Rest (s)
                <input
                  aria-label={label + " rest (seconds)"}
                  type="number"
                  required
                  min="0"
                  max="10000"
                  value={lift.rest}
                  onChange={(e) => update({ rest: e.target.value })}
                />
              </label>
            </div>
            <label className="field">
              Notes
              <input
                aria-label={label + " notes"}
                maxLength={5000}
                placeholder="Optional setup or cues"
                value={lift.note}
                onChange={(e) => update({ note: e.target.value })}
              />
            </label>
          </div>
        );
      })}
      <button
        type="button"
        className="textlink"
        disabled={lifts.length >= 24 || steps.length + Number(climbing) >= 40}
        onClick={() =>
          change({ lifts: [...lifts, { name: "", sets: "3", reps: "8–12", rest: "90", note: "" }] })
        }
      >
        <Dumbbell /> Add lift
      </button>
    </div>
  );
}

export function NewPlan({ plan, onCreate, onCancel }: Props) {
  const [reuse, setReuse] = useState(false);
  const [title, setTitle] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState<string | null>(null);
  const [climbing, setClimbing] = useState(false);
  const [custom, setCustom] = useState<WeekDraft[]>([{ selected: [], editing: null, drafts: {} }]);
  const [index, setIndex] = useState(0);
  const { selected, editing, drafts } = custom[index];
  const [error, warn] = useState("");
  const days = weekdays.filter((day) => selected.includes(day));
  const name = title ?? (reuse ? plan.title : "");
  const length = count ?? (reuse ? String(plan.weeks.length) : "4");
  const tooLong = !reuse && !open && custom.length > Number(length);
  const canDuplicate = custom.length < 520 && (open || custom.length < Number(length));

  function updateWeek(patch: Partial<WeekDraft>, at = index) {
    setCustom((weeks) => weeks.map((week, i) => (i === at ? { ...week, ...patch } : week)));
  }

  function duplicateWeek() {
    const next = [...custom];
    next.splice(index + 1, 0, structuredClone(custom[index]));
    setCustom(next);
    setIndex(index + 1);
    warn("");
  }

  function removeWeek() {
    const next = custom.filter((_, i) => i !== index);
    setCustom(next);
    setIndex(Math.min(index, next.length - 1));
    warn("");
  }

  function toggle(day: Day) {
    const remove = selected.includes(day);
    const next = remove ? selected.filter((d) => d !== day) : [...selected, day];
    updateWeek({
      selected: next,
      drafts: drafts[day] ? drafts : { ...drafts, [day]: blank(day) },
      editing: !remove || day === editing ? (next.at(-1) ?? null) : editing,
    });
    warn("");
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (tooLong) return;
    const form = e.currentTarget;
    const invalid = form.querySelector<HTMLInputElement>("input:invalid, textarea:invalid");
    if (invalid) {
      const day = invalid.closest<HTMLElement>("[data-day]")?.dataset.day as Day | undefined;
      if (day) updateWeek({ editing: day });
      requestAnimationFrame(() => invalid.reportValidity());
      return;
    }
    if (!name.trim()) return warn("Enter a plan title.");
    let pattern = plan.weeks;
    if (!reuse) {
      if (!custom.some((week) => week.selected.length)) return warn("Select at least one training day.");
      pattern = [];
      for (const [i, week] of custom.entries()) {
        const sessions: Prescription[] = [];
        for (const day of weekdays) {
          if (!week.selected.includes(day)) continue;
          const draft = week.drafts[day]!;
          const issue = sessionError(draft, climbing);
          if (issue) {
            setIndex(i);
            updateWeek({ editing: day }, i);
            requestAnimationFrame(() => {
              const editor = form.querySelector(`[data-day="${day}"]`);
              editor?.scrollIntoView({ block: "nearest" });
              editor?.querySelector<HTMLInputElement>("input:invalid")?.reportValidity();
            });
            return warn(`Week ${i + 1}, ${day}. ${issue}`);
          }
          sessions.push(session(day, draft, climbing));
        }
        pattern.push({
          number: i + 1,
          phase: sessions.length ? "Training" : "Recovery",
          focus: sessions.length ? name.trim() : "Rest and recover.",
          light: sessions.length === 0,
          sessions,
        });
      }
    }
    const weeks: Week[] = open
      ? pattern
      : Array.from({ length: Number(length) }, (_, i) => ({
          ...pattern[i % pattern.length],
          number: i + 1,
        }));
    const parsed = planSchema.safeParse({
      title: name.trim(),
      version: reuse ? plan.version : "1.0.0",
      sport: reuse ? (plan.sport ?? "climbing") : climbing ? "climbing" : "general",
      duration: open ? "open" : "fixed",
      weeks,
    });
    if (!parsed.success) return warn(parsed.error.issues[0].message);
    onCreate(parsed.data);
  }

  return (
    <form className={styles.form} noValidate onSubmit={submit} onChange={() => warn("")}>
      <div className={styles.tabs} role="group" aria-label="Plan source">
        <button
          type="button"
          aria-pressed={!reuse}
          onClick={() => {
            setReuse(false);
            warn("");
          }}
        >
          Custom week
        </button>
        <button
          type="button"
          aria-pressed={reuse}
          onClick={() => {
            setReuse(true);
            warn("");
          }}
        >
          Use current plan
        </button>
      </div>
      <label className="field">
        Plan title
        <input
          value={name}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          required
          placeholder="e.g. Strength and mobility"
        />
      </label>
      <div className={styles.tabs} role="group" aria-label="Plan duration">
        <button type="button" aria-pressed={!open} onClick={() => setOpen(false)}>
          Fixed length
        </button>
        <button type="button" aria-pressed={open} onClick={() => setOpen(true)}>
          Open-ended
        </button>
      </div>
      {(!open || !reuse) && (
        <div className={styles.row}>
          {!open && (
            <label className="field">
              Number of weeks
              <input
                type="number"
                inputMode="numeric"
                min="1"
                max="520"
                required
                value={length}
                onChange={(e) => setCount(e.target.value)}
              />
            </label>
          )}
          {!reuse && (
            <label className="field">
              Training type
              <select
                value={climbing ? "climbing" : "general"}
                onChange={(e) => setClimbing(e.target.value === "climbing")}
              >
                <option value="general">General</option>
                <option value="climbing">Climbing</option>
              </select>
            </label>
          )}
        </div>
      )}
      {reuse ? (
        <div className={styles.item}>
          <strong>{plan.title}</strong>
          <p className={styles.help}>
            {plan.weeks.length} weeks of training, including the original sessions and progression.{" "}
            {open
              ? "The full pattern repeats until you stop."
              : Number(length) < plan.weeks.length
                ? "Only the first weeks you selected will be used."
                : Number(length) > plan.weeks.length
                  ? "Extra weeks repeat from week 1."
                  : "All weeks carry over."}
          </p>
        </div>
      ) : (
        <>
          <div className={styles.days}>
            <div className={styles.pattern}>
              <select
                className="control"
                aria-label="Pattern week"
                value={index + 1}
                onChange={(e) => setIndex(Number(e.target.value) - 1)}
                disabled={custom.length === 1}
              >
                {custom.map((_, i) => (
                  <option key={i} value={i + 1}>
                    Week {i + 1}
                  </option>
                ))}
              </select>
              <button type="button" className="textlink" onClick={duplicateWeek} disabled={!canDuplicate}>
                <CopyPlus /> Duplicate week
              </button>
              {custom.length > 1 && (
                <button
                  type="button"
                  aria-label="Remove week"
                  title="Remove week"
                  className="iconbtn"
                  onClick={removeWeek}
                >
                  <Trash2 />
                </button>
              )}
            </div>
            {tooLong ? (
              <p role="alert" className="error">
                Your pattern has {custom.length} weeks. Increase the plan length or remove a week.
              </p>
            ) : (
              <p className={styles.help}>
                {open
                  ? `This ${custom.length}-week pattern repeats until you stop.`
                  : custom.length === Number(length)
                    ? "Each week runs once."
                    : custom.length === 1
                      ? "This week repeats unless you duplicate it and edit the copy."
                      : `Weeks 1–${custom.length} repeat through week ${length}.`}
              </p>
            )}
          </div>
          <div className={styles.days}>
            <div className="split">
              <strong>Training days</strong>
              <small className="muted">{days.length} selected</small>
            </div>
            <div className={styles.dayButtons} role="group" aria-label="Training days">
              {weekdays.map((day) => (
                <button
                  type="button"
                  key={day}
                  aria-label={day}
                  aria-pressed={days.includes(day)}
                  onClick={() => toggle(day)}
                >
                  {day.slice(0, 2)}
                </button>
              ))}
            </div>
            {custom.length > 1 && (
              <p className={styles.help}>
                {days.length
                  ? "Clear all days for a recovery week."
                  : "Recovery week. No sessions scheduled."}
              </p>
            )}
          </div>
          {days.map((day) => {
            const draft = drafts[day]!;
            const expanded = editing === day;
            return (
              <div className={styles.session} key={index + day} data-day={day}>
                <button
                  type="button"
                  className={styles.heading}
                  aria-expanded={expanded}
                  aria-label={"Edit " + day}
                  onClick={() => updateWeek({ editing: expanded ? null : day })}
                >
                  <span>{day}</span>
                  <small>
                    {expanded
                      ? `${draft.steps.length} ${draft.steps.length === 1 ? "step" : "steps"} · ${draft.lifts.length} ${draft.lifts.length === 1 ? "lift" : "lifts"}`
                      : draft.title}
                  </small>
                  <ChevronDown />
                </button>
                <div hidden={!expanded}>
                  <Editor
                    day={day}
                    draft={draft}
                    climbing={climbing}
                    change={(patch) => updateWeek({ drafts: { ...drafts, [day]: { ...draft, ...patch } } })}
                  />
                </div>
              </div>
            );
          })}
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className={styles.footer}>
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={tooLong}>
          <Check /> Create plan
        </button>
      </div>
    </form>
  );
}

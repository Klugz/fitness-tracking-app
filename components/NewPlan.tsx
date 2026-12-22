"use client";

import { useState, type FormEvent } from "react";
import { Check, ChevronDown, Dumbbell, Plus, Trash2 } from "lucide-react";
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
  const [selected, select] = useState<Day[]>([]);
  const [editing, edit] = useState<Day | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<Day, Draft>>>({});
  const [error, warn] = useState("");
  const days = weekdays.filter((day) => selected.includes(day));
  const name = title ?? (reuse ? plan.title : "");
  const length = count ?? (reuse ? String(plan.weeks.length) : "4");

  function toggle(day: Day) {
    const remove = selected.includes(day);
    const next = remove ? selected.filter((d) => d !== day) : [...selected, day];
    if (!drafts[day]) setDrafts({ ...drafts, [day]: blank(day) });
    select(next);
    if (!remove || day === editing) edit(next.at(-1) ?? null);
    warn("");
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Expose a collapsed day before asking the browser to focus an invalid field.
    const invalid = e.currentTarget.querySelector<HTMLInputElement>("input:invalid, textarea:invalid");
    if (invalid) {
      const day = invalid.closest<HTMLElement>("[data-day]")?.dataset.day as Day | undefined;
      if (day) edit(day);
      requestAnimationFrame(() => invalid.reportValidity());
      return;
    }
    if (!name.trim()) return warn("Enter a plan title.");
    if (!reuse && !days.length) return warn("Select at least one training day.");
    let pattern = plan.weeks;
    if (!reuse) {
      const sessions = days.map((d) => session(d, drafts[d]!, climbing));
      for (const entry of sessions) {
        const names = entry.lifts.map((l) => l.name.toLowerCase());
        if (
          !entry.title ||
          entry.steps.some((s) => !s.title) ||
          entry.lifts.some((l) => !l.name || !l.reps)
        ) {
          edit(entry.day);
          return warn(`Check the session name, steps and lifts for ${entry.day}.`);
        }
        if (new Set(names).size !== names.length) {
          edit(entry.day);
          return warn(`Give each lift on ${entry.day} a different name to keep its sets separate.`);
        }
      }
      pattern = [{ number: 1, phase: "Training", focus: name.trim(), light: false, sessions }];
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
            <p className={styles.help}>
              {open ? "This week repeats until you stop." : "The same sessions repeat each week."} For a
              different progression across weeks, import a plan in Settings.
            </p>
          </div>
          {days.map((day) => {
            const draft = drafts[day]!;
            const expanded = editing === day;
            return (
              <div className={styles.session} key={day} data-day={day}>
                <button
                  type="button"
                  className={styles.heading}
                  aria-expanded={expanded}
                  aria-label={"Edit " + day}
                  onClick={() => edit(expanded ? null : day)}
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
                    change={(patch) => setDrafts({ ...drafts, [day]: { ...draft, ...patch } })}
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
        <button type="submit" className="btn primary">
          <Check /> Create plan
        </button>
      </div>
    </form>
  );
}

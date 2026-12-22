"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, CircleCheck,
  Flag, Minus, Pencil, Plus, RotateCcw, Timer, Undo2, X,
} from "lucide-react";
import { hardTries, type Attempt, type Lift, type Plan, type Prescription, type Visit, type WorkSet } from "../lib/model";
import "./session.css";

type Props = {
  sport?: Plan["sport"];
  prescription: Prescription;
  visit: Visit;
  history: Visit[];
  onChange: (visit: Visit) => void;
  onFinish: (visit: Visit) => void;
  onClose: () => void;
};

type SectionProps = Pick<Props, "visit" | "history" | "prescription"> & {
  climbing: boolean;
  patch: (updates: Partial<Visit>) => void;
};

function clock(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function NumberBox({ label, value, onValue, max = 10000, min = 0, hint = "–" }: {
  label: string;
  value: number | null;
  onValue: (n: number | null) => void;
  max?: number;
  min?: number;
  hint?: string;
}) {
  return (
    <input
      type="number" inputMode="numeric" aria-label={label}
      min={min} max={max} step={1} value={value ?? ""} placeholder={hint}
      onChange={e => {
        const n = e.currentTarget.valueAsNumber;
        if (e.currentTarget.value === "") onValue(null);
        else if (Number.isInteger(n) && n >= min && n <= max) onValue(n);
      }}
    />
  );
}

function Counter({ label, value, onValue, min = 0, max = 10000 }: {
  label: string; value: number | null; onValue: (value: number | null) => void;
  min?: number; max?: number;
}) {
  return (
    <div className="sx-counter">
      <button className="sx-btn sx-circle" aria-label={"Decrease " + label} disabled={(value ?? min) <= min}
        onClick={() => onValue((value ?? min) - 1)}><Minus /></button>
      <NumberBox label={label} value={value} min={min} max={max} onValue={onValue} />
      <button className="sx-btn sx-circle" aria-label={"Increase " + label} disabled={(value ?? min) >= max}
        onClick={() => onValue((value ?? min) + 1)}><Plus /></button>
    </div>
  );
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return <details className="sx-fold"><summary>{title}<ChevronDown /></summary>{children}</details>;
}

// Use a wall-clock deadline so locking the phone never pauses the rest.
function RestClock({ until, onSet }: { until: number; onSet: (deadline: number) => void }) {
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    if (until <= Date.now()) return;
    const tick = () => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(interval);
    };
    const interval = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [until]);

  return (
    <div className="sx-timer">
      <span className="sx-row">
        <Timer size={20} />
        <span className="sx-number" role="timer" aria-label="Rest remaining">{remaining ? clock(remaining) : "Rest over"}</span>
      </span>
      <div className="sx-row">
        <button className="sx-btn" disabled={!remaining} aria-label="Subtract 30 seconds" onClick={() => onSet(Math.max(Date.now(), until - 30000))}>−30s</button>
        <button className="sx-btn" aria-label="Add 30 seconds" onClick={() => onSet(Math.max(Date.now(), until) + 30000)}>+30s</button>
        <button className="sx-btn" aria-label="Dismiss timer" onClick={() => onSet(0)}><X /></button>
      </div>
    </div>
  );
}

const angles = ["Slab", "Vertical", "Overhang", "Steep/roof"];
const holds = ["Crimp", "Sloper", "Pinch", "Pocket", "Jug", "Volume", "Mixed"];
const reasons = ["Foot slipped", "Feet cut", "Grip opened", "Hesitation", "Reach", "Body tension", "Sequence", "Fatigue", "Other"];
const outcomes = { fall: "Fall", isolated: "Isolated", send: "Send" };
type Target = Pick<Attempt, "name" | "grade" | "angle">;

function sameProblem(a: Target, b: Target) {
  return a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && a.grade === b.grade && a.angle === b.angle;
}

function Attempts({ visit: v, history, prescription: p, patch }: SectionProps) {
  const guided = v.mode === "guided";
  const last = v.attempts.at(-1);
  const [target, setTarget] = useState<Target>({
    name: last?.name ?? "", grade: last?.grade ?? "V6", angle: last?.angle ?? "Overhang",
  });
  const [hard, setHard] = useState(last?.hard ?? (p.cap > 0));
  const [hold, setHold] = useState(last?.hold ?? "");
  const [editingId, setEditingId] = useState<string>();
  const current = v.attempts.find(item => item.id === editingId);
  const catalog = new Map<string, Attempt>();
  for (const a of [...history, v].flatMap(h => h.attempts)) {
    if (a.name && a.problemId) catalog.set(a.problemId, a);
  }
  const projects = Array.from(catalog.values()).reverse();
  const existing = projects.find(a => sameProblem(a, target));
  const used = hardTries(v);
  // A named entry in recap can explain a hard effort that was already
  // counted in the total. Preserve that relationship when editing/undoing.
  const assign = !guided && hard && !current?.hard && v.extraHard > 0;
  const rest = p.steps.find(s => s.kind === "project")?.rest ?? 0;

  function edit(item?: Attempt) {
    setEditingId(item?.id);
    const source = item ?? last;
    if (source) {
      setTarget({ name: source.name, grade: source.grade, angle: source.angle });
      setHard(source.hard);
      setHold(source.hold ?? "");
    }
  }

  function log(outcome: Attempt["outcome"]) {
    const name = target.name.trim();
    const attempt: Attempt = {
      ...target, name: existing?.name ?? name, problemId: name ? existing?.problemId ?? crypto.randomUUID() : "",
      id: current?.id ?? crypto.randomUUID(), time: current?.time ?? Date.now(), hard, hold, outcome,
      reason: outcome === "send" ? "" : (current?.reason ?? ""),
      assigned: assign || (hard && !!current?.assigned),
    };
    patch({
      attempts: current ? v.attempts.map(a => a === current ? attempt : a) : [...v.attempts, attempt],
      extraHard: v.extraHard - Number(assign) + Number(!hard && !!current?.assigned),
      hardConfirmed: v.hardConfirmed || hard,
      restUntil: guided && rest && !current ? Date.now() + rest * 1000 : v.restUntil,
    });
    setEditingId(undefined);
  }

  return (
    <div className="sx-stack sx-attempts">
      <div className="sx-row sx-between">
        <h3>Hard attempts</h3>
        <span className="sx-row"><span className="sx-number">{used}</span><span className="sx-small">/ {p.cap} limit</span></span>
      </div>
      {(used > p.cap || (used === p.cap && !!p.cap)) && (
        <p className="sx-alert" role="status">End hard work for today. You can still record what happened.</p>
      )}
      {!p.cap && !used && <p className="sx-small">No hard efforts planned. Keep it easy and log any extra work.</p>}
      {current && <div className="sx-row sx-between sx-alert">
        <span>Editing attempt {v.attempts.indexOf(current) + 1}. Pick the outcome to save.</span>
        <button className="sx-btn sx-ghost" onClick={() => edit()}>Cancel</button>
      </div>}
      {projects.length > 0 && (
        <label className="sx-label">Recent problems
          <select aria-label="Recent problems" value={existing?.problemId ?? ""} onChange={e => {
            const match = catalog.get(e.target.value);
            setTarget(match ? { name: match.name, grade: match.grade, angle: match.angle } : { ...target, name: "" });
            setHold(match?.hold ?? "");
          }}>
            <option value="">New or unnamed problem</option>
            {projects.map(a => <option value={a.problemId} key={a.problemId}>{a.grade} · {a.name} · {a.angle}</option>)}
          </select>
        </label>
      )}
      <div className="sx-target">
        <label className="sx-label">Problem name
          <input placeholder="e.g. Purple arete" value={target.name} maxLength={100}
            onChange={e => setTarget({ ...target, name: e.target.value })} />
        </label>
        <label className="sx-label">Grade
          <select aria-label="Grade" value={target.grade} onChange={e => setTarget({ ...target, grade: e.target.value })}>
            {Array.from({ length: 18 }, (_, i) => <option key={i}>V{i}</option>)}
          </select>
        </label>
        <label className="sx-label">Wall angle
          <select aria-label="Wall angle" value={target.angle} onChange={e => setTarget({ ...target, angle: e.target.value })}>
            {angles.map(angle => <option key={angle}>{angle}</option>)}
          </select>
        </label>
      </div>
      <p className="sx-small">{!target.name.trim()
        ? "Give the problem a unique name to track it across sessions. Leave blank for an unassigned attempt."
        : existing ? "Linked to an existing problem. Use a new name if the wall was reset." : "This will start a new problem."}</p>
      <div className="sx-grid">
        <select aria-label="Hold type" value={hold} onChange={e => setHold(e.target.value)}>
          <option value="">Hold type</option>
          {holds.map(type => <option key={type}>{type}</option>)}
        </select>
        <label className="sx-row">
          <input type="checkbox" checked={hard} onChange={e => setHard(e.target.checked)} /> Hard effort (8+)
        </label>
      </div>
      {assign && <p className="sx-small">This assigns one of the {v.extraHard} hard tries already in your total.</p>}
      <div className="sx-outcome">
        <button className="sx-btn" onClick={() => log("fall")}><RotateCcw /> Fall</button>
        <button className="sx-btn" onClick={() => log("isolated")}><Flag /> Isolated</button>
        <button className="sx-btn sx-primary" onClick={() => log("send")}><Check /> Send</button>
      </div>
      {last && (
        <div className="sx-stack sx-tight">
          <div className="sx-row sx-between">
            <h3>Attempt log · {v.attempts.length}</h3>
            <button className="sx-btn sx-ghost" disabled={!!current} onClick={() => patch({
              attempts: v.attempts.slice(0, -1), restUntil: 0, extraHard: v.extraHard + Number(!!last.assigned && !!last.hard),
            })}><Undo2 /> Undo last</button>
          </div>
          <div className="sx-log">
            {v.attempts.slice().reverse().map((a, index) => (
              <div key={a.id}>
                <span className="sx-small">{v.attempts.length - index}</span>
                <div className="sx-fill sx-stack sx-tight">
                  <div className="sx-row sx-between">
                    <span className="sx-fill">{a.grade} · {a.name || "Unassigned"} · {outcomes[a.outcome]}{a.hard ? " · Hard" : ""}</span>
                    <button className="sx-btn sx-ghost" aria-label={"Edit attempt " + (v.attempts.length - index)}
                      onClick={event => {
                        edit(a);
                        event.currentTarget.closest(".sx-attempts")?.scrollIntoView({ block: "start" });
                      }}><Pencil /></button>
                  </div>
                  {a.outcome !== "send" && (
                    <select aria-label={"Reason for attempt " + (v.attempts.length - index)} value={a.reason}
                      onChange={e => patch({ attempts: v.attempts.map(item => item === a ? { ...item, reason: e.target.value } : item) })}>
                      <option value="">What stopped you?</option>
                      {reasons.map(reason => <option key={reason}>{reason}</option>)}
                    </select>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Benchmarks({ visit: v, patch, history }: SectionProps) {
  const previous = history.slice().reverse().find(h => h.day === v.day && (h.cuts !== null || h.clean !== null || h.fall !== null));
  const benchmark = v.benchmark || previous?.benchmark || "A";
  return (
    <div className="sx-stack">
      <label className="sx-label">Benchmark route
        <input value={v.benchmark} placeholder={benchmark} maxLength={100}
          onChange={e => patch({ benchmark: e.target.value })} />
      </label>
      <p className="sx-small">Use the same traverse and overhang each time. Change the route name after a reset.</p>
      <div className="sx-row sx-between">
        <span>Clean placements out of 10</span>
        <Counter label="Clean placements" value={v.clean} max={10} onValue={clean => patch({ clean, benchmark })} />
      </div>
      <div className="sx-row sx-between">
        <span>Unplanned cuts in 6 moves</span>
        <Counter label="Unplanned cuts" value={v.cuts} onValue={cuts => patch({ cuts, fall: null, benchmark })} />
      </div>
      <label className="sx-label">Fell during the six moves?
        <select aria-label="Fell during the six moves?" value={v.fall ?? ""} onChange={e => patch({ fall: e.target.value ? Number(e.target.value) : null, cuts: null, benchmark })}>
          <option value="">No fall recorded</option>
          {[1,2,3,4,5,6].map(move => <option value={move} key={move}>Fell on move {move}</option>)}
        </select>
      </label>
      {v.fall !== null && <p className="sx-small">The cuts score stays blank after a fall. Entering a cuts score clears the fall.</p>}
    </div>
  );
}

function Circuit({ visit: v, prescription: p, patch }: SectionProps) {
  const [moves, setMoves] = useState<number | null>(p.moves);
  const rest = p.steps.find(s => s.kind === "circuit")?.rest ?? 0;
  return (
    <div className="sx-stack">
      <div className="sx-row sx-between">
        <h3>Rounds logged</h3>
        <span className="sx-number">{v.circuits.length} / {p.rounds}</span>
      </div>
      {v.circuits.length > 0 && <div className="sx-stack sx-tight">
        {v.circuits.map((n, i) => (
          <div key={i} className="sx-row sx-between">
            <span>Round {i + 1} · {n} moves</span>
            <button aria-label={"Remove round " + (i + 1)} className="sx-btn sx-ghost"
              onClick={() => patch({ circuits: v.circuits.filter((_, index) => i !== index), restUntil: 0 })}>
              <X /> Remove
            </button>
          </div>
        ))}
      </div>}
      {v.circuits.length >= p.rounds && <p role="status" className="sx-alert">Round limit reached. End the circuits here.</p>}
      <div className="sx-row sx-between">
        <span>Hand moves</span>
        <Counter label="Hand moves" value={moves} onValue={setMoves} />
      </div>
      <button className="sx-btn" disabled={moves === null} onClick={() => {
        if (moves === null) return;
        patch({
          circuits: [...v.circuits, moves],
          restUntil: v.mode === "guided" && rest && v.circuits.length + 1 < p.rounds ? Date.now() + rest * 1000 : 0,
        });
        setMoves(p.moves);
      }}><Plus /> Log round</button>
      <p className="sx-small">Include the actual length of a partial round. Note the effort at move 12 in your recap.</p>
    </div>
  );
}

function Starts({ visit: v, prescription: p, patch }: SectionProps) {
  const rest = p.steps.find(s => s.kind === "sequence")?.rest ?? 0;
  return (
    <div className="sx-stack">
      <div className="sx-row sx-between">
        <h3>Sequence starts · limit {p.starts}</h3>
        <Counter label="Sequence starts" value={v.starts} onValue={n => {
          const starts = n ?? 0;
          patch({
            starts,
            restUntil: v.mode === "guided" && starts > v.starts && starts < p.starts && rest ? Date.now() + rest * 1000 : 0,
          });
        }} />
      </div>
      {v.starts >= p.starts && <p className="sx-alert" role="status">Start limit reached. Move on from the board.</p>}
      <p className="sx-small">Count failed starts and repeats. Log any hard efforts in the recap.</p>
    </div>
  );
}

function LiftEntry({ lift, visit, history, patch, first }: SectionProps & { lift: Lift; first: boolean }) {
  const earlier = history.slice().reverse().find(h => h.sets.some(s => s.exercise === lift.name && s.reps !== null));
  const previous = earlier?.sets.filter(s => s.exercise === lift.name && s.reps !== null).sort((a, b) => a.index - b.index);
  const active = visit.sets.filter(s => s.exercise === lift.name);
  const [maxSets, setMaxSets] = useState(() => Math.max(lift.sets, ...active.map(s => Math.min(s.index, 20))));
  function edit(index: number, field: Partial<WorkSet>) {
    const other = visit.sets.filter(s => !(s.exercise === lift.name && s.index === index));
    const old = active.find(s => s.index === index);
    const item = { exercise: lift.name, index, load: "", reps: null, rir: null, ...old, ...field };
    const sets = item.reps === null && item.rir === null && !item.load ? other : [...other, item];
    patch({ sets: sets.sort((a, b) => a.exercise.localeCompare(b.exercise) || a.index - b.index) });
  }

  return (
    <details className="sx-fold" open={first}>
      <summary>
        <span className="sx-fill">
          {lift.name}
          <span className="sx-small" style={{ display: "block" }}>{lift.sets} × {lift.reps} · {clock(lift.rest)} rest</span>
        </span>
        <span className="sx-small">{active.filter(s => s.reps !== null).length} logged</span><ChevronDown />
      </summary>
      <div className="sx-stack sx-tight">
        <p className="sx-small">{lift.note}</p>
        {previous && <p className="sx-small">Last time · {previous.map(s =>
          [s.reps + " reps", s.load, s.rir !== null ? s.rir + " RIR" : ""].filter(Boolean).join(" ")
        ).join(" / ")}</p>}
        <div className="sx-sets sx-small">
          <span>#</span><span>Load</span><span>Reps</span><span>RIR</span><span></span>
          {Array.from({ length: maxSets }, (_, i) => {
            const index = i + 1;
            const item = active.find(s => s.index === index);
            const label = lift.name + " set " + index;
            return (
              <Fragment key={index}>
                <span>{index}</span>
                <input aria-label={label + " load"} placeholder="kg" maxLength={100} value={item?.load ?? ""}
                  onChange={e => edit(index, { load: e.target.value })} />
                <NumberBox label={label + " reps"} value={item?.reps ?? null} onValue={reps => edit(index, { reps })} />
                <NumberBox label={label + " RIR"} value={item?.rir ?? null} max={20} onValue={rir => edit(index, { rir })} />
                <button className="sx-btn" aria-label={label + " start rest"} disabled={!lift.rest}
                  onClick={() => patch({ restUntil: Date.now() + lift.rest * 1000 })}><Timer /></button>
              </Fragment>
            );
          })}
        </div>
        {maxSets < 20 && <button className="sx-btn sx-ghost" onClick={() => setMaxSets(n => n + 1)}><Plus /> Add set</button>}
      </div>
    </details>
  );
}

function Strength(props: SectionProps) {
  return (
    <div className="sx-stack sx-tight">
      <p className="sx-small">Record kg or setup, such as bodyweight or assisted. RIR means reps left in reserve. Use the timer after each set.</p>
      {props.prescription.lifts.map((lift, i) => <LiftEntry key={i} {...props} lift={lift} first={i === 0} />)}
    </div>
  );
}

function Recap({ sections, onFinish }: { sections: SectionProps; onFinish: Props["onFinish"] }) {
  const { visit: v, prescription: p, climbing, patch } = sections;
  const [warn, setWarn] = useState(false);
  const total = hardTries(v);
  const recorded = total - v.extraHard;
  const confirmed = !!v.hardConfirmed || total > 0 || v.status === "complete";
  const completed = v.completedSteps ?? [];
  const loggedSets = v.sets.filter(s => s.reps !== null).length;
  const elapsed = Math.round((Date.now() - v.startedAt) / 60000);
  const hasSymptoms = v.symptom !== "" && v.symptom !== "None";
  const missing = [
    !v.minutes && "duration",
    !v.rpe && "effort",
    climbing && !confirmed && "hard attempts",
    !v.symptom.trim() && "discomfort check",
  ].filter(Boolean);

  return (
    <div className="sx-stack">
      <h2>Session recap</h2>
      <div className="sx-grid">
        <label className="sx-label">Training date
          <input type="date" value={v.date} min="0001-01-01" max="9999-12-31"
            onChange={e => { if (e.target.validity.valid && e.target.value) patch({ date: e.target.value }); }} />
        </label>
        <label className="sx-label">Duration (min)
          <NumberBox label="Duration (min)" value={v.minutes} min={1} max={1440} hint="e.g. 80" onValue={minutes => patch({ minutes })} />
        </label>
      </div>
      {!v.minutes && elapsed > 0 && elapsed <= 1440 && <button className="sx-btn" onClick={() => patch({ minutes: elapsed })}>Use elapsed time · {elapsed} min</button>}
      <div className="sx-stack sx-tight" role="group" aria-label="Session effort">
        <h3>Overall effort</h3>
        <div className="sx-rpe">
          {Array.from({ length: 10 }, (_, i) => <button key={i} className="sx-btn sx-pick"
            aria-label={"Effort " + (i + 1)} aria-pressed={v.rpe === i + 1}
            onClick={() => patch({ rpe: i + 1 })}>{i + 1}</button>)}
        </div>
        <div className="sx-row sx-between sx-small"><span>Easy</span><span>All-out</span></div>
      </div>
      {climbing && <div className="sx-stack sx-tight sx-rule">
        <div className="sx-row sx-between">
          <h3>Hard attempts</h3>
          <Counter label="Hard attempts" value={confirmed ? total : null} min={recorded}
            onValue={n => patch({ extraHard: (n ?? recorded) - recorded, hardConfirmed: n !== null })} />
        </div>
        {!confirmed && <button className="sx-btn" onClick={() => patch({ hardConfirmed: true })}>No hard attempts · 0</button>}
        <p className="sx-small">
          {recorded} logged + {v.extraHard} unassigned · Limit {p.cap}. Include isolated moves. Undo recorded tries below to lower their count.
        </p>
        {total > p.cap && <p className="sx-alert">Above the planned limit. Keep the actual count and review recovery before the next session.</p>}
      </div>}
      <div className="sx-stack sx-tight sx-rule">
        <h3>Pain or discomfort?</h3>
        <div className="sx-grid">
          <button className="sx-btn sx-pick" aria-pressed={v.symptom === "None"} onClick={() => patch({ symptom: "None" })}>None</button>
          <button className="sx-btn sx-pick" aria-pressed={hasSymptoms} onClick={() => patch({ symptom: hasSymptoms ? v.symptom : "Yes" })}>Yes</button>
        </div>
        {hasSymptoms && <label className="sx-label">What did you feel?
          <input value={v.symptom === "Yes" ? "" : v.symptom} maxLength={5000}
            placeholder="Location and intensity" onChange={e => patch({ symptom: e.target.value || "Yes" })} />
        </label>}
      </div>
      <div className="sx-stack sx-tight sx-rule">
        <h3>Training details</h3>
        <p className="sx-small">Optional. Anything recorded in guided mode is already here.</p>
        {climbing ? <>
          <Fold title={"Problems and attempts · " + v.attempts.length}><Attempts {...sections} /></Fold>
          {p.steps.some(s => s.kind === "benchmark") &&
            <Fold title="Footwork benchmarks"><Benchmarks {...sections} /></Fold>}
          {p.rounds > 0 && <Fold title={"Circuits · " + v.circuits.length + (v.circuits.length === 1 ? " round" : " rounds")}><Circuit {...sections} /></Fold>}
          {p.starts > 0 && <Fold title={"Sequence starts · " + v.starts}><Starts {...sections} /></Fold>}
        </> : (
          <Fold title={"Steps completed · " + completed.length + " / " + p.steps.length}>
            <div className="sx-stack sx-tight">
              {p.steps.map((step, index) => (
                <label className="sx-row" key={index}>
                  <input type="checkbox" checked={completed.includes(index)}
                    onChange={e => patch({ completedSteps: e.target.checked
                      ? [...completed, index] : completed.filter(i => i !== index) })} />
                  <span className="sx-fill">{step.title}</span>
                  <span className="sx-small">{step.duration}</span>
                </label>
              ))}
            </div>
          </Fold>
        )}
        {p.lifts.length > 0 && <Fold title={"Strength · " + loggedSets + (loggedSets === 1 ? " set" : " sets")}><Strength {...sections} /></Fold>}
      </div>
      <label className="sx-label">Notes and cue for next time
        <textarea rows={3} placeholder="What helped? Any changes to the plan?" value={v.notes} maxLength={5000}
          onChange={e => patch({ notes: e.target.value })} />
      </label>
      {warn && missing.length > 0 && <p className="sx-alert" role="alert">Please complete {missing.join(", ")}.</p>}
      <button className="sx-btn sx-primary" onClick={() => {
        if (missing.length) return setWarn(true);
        onFinish({ ...v, hardConfirmed: climbing || v.hardConfirmed, status: "complete", restUntil: 0, mode: "recap" });
      }}>
        <CircleCheck /> {v.status === "complete" ? "Save changes" : "Finish session"}
      </button>
    </div>
  );
}

const toolsByKind = {
  project: Attempts,
  benchmark: Benchmarks,
  sequence: Starts,
  strength: Strength,
  circuit: Circuit,
  drill: null,
  exercise: null,
  warmup: null,
};

export default function Session({ prescription: p, sport, visit, history, onChange, onFinish, onClose }: Props) {
  // Changes to a completed visit only replace its existing results after confirmation.
  const [edit, setEdit] = useState<Visit | null>(null);
  const v = edit?.id === visit.id ? edit : visit;
  const guided = v.mode === "guided";
  const step = p.steps[v.step];
  const stepCount = p.steps.length;
  const last = v.step === stepCount - 1;
  const completed = v.completedSteps ?? [];
  const climbing = sport !== "general";
  const Tool = climbing || step.kind === "strength" ? toolsByKind[step.kind] : null;
  const sessionFacts = [
    p.minutes,
    p.effort && ("Effort " + p.effort + (/^[\d\s–.\-]+$/.test(p.effort) ? " / 10" : "")),
    climbing && (p.cap + " hard tries max"),
  ].filter(Boolean).join("  ·  ");

  function patch(updates: Partial<Visit>) {
    const next = { ...v, ...updates };
    if (visit.status === "complete") setEdit(next);
    else onChange(next);
  }
  function move(index: number, done = false) {
    const completedSteps = done && !completed.includes(v.step) ? [...completed, v.step] : completed;
    const recap = index === stepCount;
    patch({
      mode: recap ? "recap" : "guided", completedSteps,
      step: recap ? v.step : index,
      restUntil: index !== v.step ? 0 : v.restUntil,
    });
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  const sections = { prescription: p, visit: v, history, patch, climbing };
  return (
    <section className="session">
      <div className="sx-head">
        <button className="sx-btn sx-ghost" onClick={() => {
          if (!edit || window.confirm("Discard your unsaved edits?")) onClose();
        }}><ArrowLeft /> {visit.status === "complete" ? "Back to history" : "Save and close"}</button>
        <div className="sx-mode">
          <button aria-pressed={guided} onClick={() => move(v.step)}>Guided</button>
          <button aria-pressed={!guided} onClick={() => patch({ mode: "recap" })}>Recap</button>
        </div>
      </div>
      <div className="sx-stack">
        <div className="sx-stack sx-tight">
          <p className="sx-kicker">Week {v.week} &nbsp; / &nbsp; {p.day}</p>
          <h1>{p.title}</h1>
          {sessionFacts && <p className="sx-small">{sessionFacts}</p>}
        </div>
        {guided && <div className="sx-mobile">
          <select aria-label="Jump to step" value={v.step} onChange={e => move(Number(e.target.value))}>
            {p.steps.map((s, index) => <option key={index} value={index}>
              {completed.includes(index) ? "✓ " : ""}{index + 1} / {stepCount} · {s.title}
            </option>)}
          </select>
        </div>}
        <div className="sx-layout">
          <aside className="sx-panel sx-steps" aria-label="Session steps">
            <p className="sx-kicker">Session steps</p>
            {p.steps.map((s, index) => (
              <button key={index} aria-current={guided && v.step === index ? "step" : undefined} onClick={() => move(index)}>
                <span className={"sx-dot" + (completed.includes(index) ? " sx-done" : "")}>
                  {completed.includes(index) ? <Check aria-label="Completed" /> : index + 1}
                </span>
                <span>{s.title}<span className="sx-small">{s.duration}</span></span>
                {guided && v.step === index && <ChevronRight />}
              </button>
            ))}
            <button aria-current={!guided ? "step" : undefined} onClick={() => patch({ mode: "recap" })}>
              <span className="sx-dot"><Flag /></span>Session recap
            </button>
          </aside>
          <div className="sx-stack">
            {v.restUntil > 0 && <RestClock key={v.restUntil} until={v.restUntil} onSet={restUntil => patch({ restUntil })} />}
            <div className="sx-panel">
              {guided ? (
                <div className="sx-stack">
                  <div className="sx-meter" aria-hidden="true">
                    {p.steps.map((_, i) => <span key={i} className={i === v.step || completed.includes(i) ? "sx-active" : ""} />)}
                  </div>
                  <div className="sx-row sx-between">
                    <span className="sx-kicker">Step {v.step + 1} / {stepCount}</span>
                    <span className="sx-small">{step.duration}</span>
                  </div>
                  <h2>{step.title}</h2>
                  <p className="sx-muted">{step.detail}</p>
                  {step.rest > 0 && !v.restUntil &&
                    <button className="sx-btn" onClick={() => patch({ restUntil: Date.now() + step.rest * 1000 })}>
                      <Timer /> Start rest · {clock(step.rest)}
                    </button>}
                  {Tool && <div className="sx-rule"><Tool {...sections} /></div>}
                  <div className="sx-row sx-between sx-rule">
                    {v.step > 0 && <button className="sx-btn sx-ghost" onClick={() => move(v.step - 1)}>
                      <ArrowLeft /> Back
                    </button>}
                    <button className="sx-btn sx-primary sx-fill" onClick={() => move(v.step + 1, true)}>
                      {last ? "Review session" : "Complete step"} <ArrowRight />
                    </button>
                  </div>
                  <button className="sx-btn sx-ghost" onClick={() => move(v.step + 1)}>Skip this step</button>
                </div>
              ) : <Recap onFinish={onFinish} sections={sections} />}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

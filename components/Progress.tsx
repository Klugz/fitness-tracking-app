"use client";
import { useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Download } from "lucide-react";
import { summarize } from "../lib/metrics";
import { dateLabel, visits } from "../lib/schedule";
import { type Block, type Slot, hardTries } from "../lib/model";

function Table({ head, rows }: { head: string[]; rows: (string | number | null)[][] }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((v, j) => (
                <td key={j}>{v ?? "—"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
const unique = (ss: string[]) => Array.from(new Set(ss.filter(Boolean)));
export default function Progress({
  block,
  open,
  exportData,
}: {
  block: Block;
  open: (s: Slot) => void;
  exportData: () => void;
}) {
  const summary = summarize(block),
    vs = visits(block),
    six = summary.v6;
  const [view, pick] = useState("Overview");
  const [measure, change] = useState("hard");
  const [test, chooseTest] = useState("");
  const [lift, chooseLift] = useState("");
  const [equipment, setEquipment] = useState("");
  const [group, by] = useState<"grade" | "angle" | "hold">("grade");
  const benches = unique(vs.map((v) => v.benchmark)),
    tests = vs.filter(
      (v) =>
        v.benchmark === (test || benches.at(-1) || "") &&
        (v.clean != null || v.cuts != null || v.fall != null),
    );
  const lifts = unique(vs.flatMap((v) => v.sets.map((s) => s.exercise)));
  const exercise = lift || lifts[0];
  const work = vs.flatMap((v) =>
    v.sets
      .filter((s) => s.exercise === exercise && s.reps !== null)
      .map((s) => ({ ...s, date: dateLabel(v.date), week: v.week })),
  );
  const loads = unique(work.map((s) => s.load || "Unspecified"));
  const attempts = vs.flatMap((v) => v.attempts);
  const sent = summary.problems.filter((p) => p.sent);
  const flash = sent.filter((p) => p.tries === 1);
  const best = (rows: typeof sent) =>
    rows
      .filter((p) => /^V[0-9]+$/i.test(p.grade))
      .sort((a, b) => Number(b.grade.slice(1)) - Number(a.grade.slice(1)))[0]?.grade ?? "—";
  const conditioning = block.conditioning ?? [];
  const weekly = summary.weeks.map((w) => ({
    ...w,
    minutes: w.completed ? w.minutes : null,
    load: w.completed
      ? vs.filter((v) => v.week === w.week).reduce((n, v) => n + (v.minutes || 0) * (v.rpe || 0), 0)
      : null,
  }));
  const title = (
    { hard: "Hard attempts", minutes: "Minutes", rpe: "Average effort", load: "Training load" } as Record<
      string,
      string
    >
  )[measure];
  return (
    <div className="stack">
      <div className="stats">
        {[
          ["Sessions", summary.completed + " / " + block.slots.length],
          ["Training time", Math.floor(summary.minutes / 60) + "h " + (summary.minutes % 60) + "m"],
          ["Named sends", summary.sends],
          ["V6 in ≤5 tries", six.quick + " / 3"],
        ].map(([k, v]) => (
          <div key={k} className="card">
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="view-tabs">
        {["Overview", "Climbing", "Technique", "Strength", "Recovery"].map((t) => (
          <button key={t} aria-pressed={view === t} onClick={() => pick(t)}>
            {t}
          </button>
        ))}
      </div>
      {view === "Overview" && (
        <>
          <section className="card padded stack">
            <div className="split">
              <h2>Weekly training</h2>
              <select
                className="control"
                aria-label="Chart metric"
                value={measure}
                onChange={(e) => change(e.target.value)}
              >
                <option value="hard">Hard attempts</option>
                <option value="minutes">Duration</option>
                <option value="rpe">Session RPE</option>
                <option value="load">Training load</option>
              </select>
            </div>
            <div className="legend">
              <i />
              {title}{" "}
              {measure === "hard" && (
                <>
                  <i className="dashed" />
                  Planned maximum
                </>
              )}
            </div>
            <div style={{ height: 220, width: "100%", minWidth: 0 }}>
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <ComposedChart data={weekly} margin={{ top: 12, right: 12, left: -30, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#303632" strokeDasharray="3 5" />
                  <XAxis
                    dataKey="week"
                    stroke="#acb5af"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                  />
                  <YAxis
                    stroke="#acb5af"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    domain={[0, (max: number) => Math.max(1, max)]}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#242b26",
                      border: "1px solid #39453c",
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                    cursor={{ fill: "#ffffff08" }}
                    labelFormatter={(x) => "Week " + x}
                  />
                  <Bar
                    dataKey={measure}
                    name={title}
                    fill="#c3f66f"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={36}
                    isAnimationActive={false}
                  />
                  {measure === "hard" && (
                    <Line
                      dataKey="cap"
                      name="Planned maximum"
                      stroke="#85b8fe"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={{ r: 3 }}
                      isAnimationActive={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="muted">
              {!vs.length ? "Log a session to see actuals. " : ""}
              {measure === "hard"
                ? "The limit is a ceiling. Weeks with no logs stay blank."
                : measure === "load"
                  ? "Sum of session minutes × whole-session effort. Compare similar weeks."
                  : "Completed visits only, grouped by scheduled week."}
            </p>
            <details>
              <summary>Weekly numbers</summary>
              <Table
                head={["Week", "Visits", "Minutes", "Effort", "Hard", "Cap", "Off Tuesday"]}
                rows={weekly.map((w) => [
                  w.week,
                  w.completed + "/" + w.scheduled,
                  w.minutes,
                  w.rpe,
                  w.hard,
                  w.cap,
                  w.completed ? w.outside : null,
                ])}
              />
            </details>
          </section>
          {!!conditioning.length && (
            <section className="card padded stack">
              <h2>Optional conditioning</h2>
              <p className="muted">
                {conditioning.reduce((n, c) => n + c.minutes, 0)} minutes outside climbing sessions.
              </p>
              <Table
                head={["Date", "Week", "Activity", "Minutes", "Effort"]}
                rows={conditioning.map((c) => [dateLabel(c.date), c.week, c.kind, c.minutes, c.rpe])}
              />
            </section>
          )}
          <section className="card padded stack">
            <div className="split">
              <h2>V6 consistency</h2>
              <button className="textlink" onClick={() => pick("Climbing")}>
                Breakdown <ArrowUpRight />
              </button>
            </div>
            <p className="muted">
              Send three different V6s in five attempts or fewer across at least two angles. So far,{" "}
              {six.quick} sends across {six.angles} angles.
            </p>
            <Table
              head={["First tried", "Tried", "In ≤5", "Pending"]}
              rows={summary.cohorts.map((c) => ["Wk " + c.period, c.tried, c.quick, c.pending])}
            />
          </section>
        </>
      )}
      {view === "Climbing" && (
        <>
          <div className="stats">
            {[
              ["Highest send", best(sent)],
              ["Best first try", best(flash)],
              ["First-try sends", flash.length],
              [
                "Tries per send",
                sent.length ? (sent.reduce((n, s) => n + s.tries, 0) / sent.length).toFixed(1) : "—",
              ],
            ].map(([k, v]) => (
              <div className="card" key={k}>
                <small>{k}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
          <section className="card padded stack">
            <div className="split">
              <h2>All recorded attempts</h2>
              <select
                aria-label="Group attempts"
                className="control"
                value={group}
                onChange={(e) => by(e.target.value as typeof group)}
              >
                <option value="grade">Grade</option>
                <option value="angle">Angle</option>
                <option value="hold">Hold type</option>
              </select>
            </div>
            {attempts.length ? (
              <Table
                head={["Group", "Tries", "Send attempts", "Hard"]}
                rows={unique(attempts.map((a) => a[group] || "Unspecified")).map((n) => {
                  const g = attempts.filter((a) => (a[group] || "Unspecified") === n);
                  return [
                    n,
                    g.length,
                    g.filter((a) => a.outcome === "send").length,
                    g.filter((a) => a.hard).length,
                  ];
                })}
              />
            ) : (
              <p className="muted">Log attempts to compare wall angles, holds and grades.</p>
            )}
            <h3>Reasons for falling</h3>
            {Object.keys(summary.failures).length ? (
              Object.entries(summary.failures)
                .sort((a, b) => b[1] - a[1])
                .map(([k, n]) => (
                  <div className="split" key={k}>
                    {k} <strong>{n}</strong>
                  </div>
                ))
            ) : (
              <p className="muted">Add reasons to individual attempts to spot patterns.</p>
            )}
          </section>
          <section className="card padded stack">
            <h2>Named projects</h2>
            <p className="muted">
              Use distinct names after a reset. Attempts count through the first send, including isolated
              moves. Unsent V6s with fewer than five tries are pending.
            </p>
            {summary.problems.length > 0 && (
              <Table
                head={["Problem", "Grade", "Angle", "Tries", "Sent"]}
                rows={summary.problems.map((p) => [
                  p.name,
                  p.grade,
                  p.angle,
                  p.tries,
                  p.sent ? "Week " + p.sendWeek : "Open",
                ])}
              />
            )}
          </section>
        </>
      )}
      {view === "Technique" && (
        <section className="card padded stack">
          <div className="split">
            <h2>Footwork tests</h2>
            {!!benches.length && (
              <select
                className="control"
                value={test || benches.at(-1)}
                aria-label="Benchmark"
                onChange={(e) => chooseTest(e.target.value)}
              >
                {benches.map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            )}
          </div>
          <p className="muted">
            Compare the same 10 placements and six-move overhang. Change the benchmark label after a reset.
          </p>
          {tests.length > 1 && (
            <div style={{ width: "100%", height: 200, marginBottom: 22 }}>
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <ComposedChart
                  data={tests.map((v) => ({ ...v, date: dateLabel(v.date) }))}
                  margin={{ top: 10, right: 20, left: -30, bottom: 5 }}
                >
                  <CartesianGrid vertical={false} stroke="#303632" strokeDasharray="3 5" />
                  <XAxis
                    dataKey="date"
                    stroke="#acb5af"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                  />
                  <YAxis
                    stroke="#acb5af"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    domain={[0, 10]}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#242b26",
                      border: "1px solid #39453c",
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Line
                    dataKey="clean"
                    strokeWidth={2}
                    stroke="#c3f66f"
                    name="Clean placements"
                    isAnimationActive={false}
                  />
                  <Line
                    dataKey="cuts"
                    strokeWidth={2}
                    stroke="#85b8fe"
                    name="Cuts"
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
              <div className="legend">
                <i />
                Clean placements
                <i className="dashed" />
                Cuts
              </div>
            </div>
          )}
          {tests.length > 0 && (
            <Table
              head={["Date", "Clean / 10", "Cuts", "Fall at"]}
              rows={tests.map((v) => [dateLabel(v.date), v.clean, v.fall ? null : v.cuts, v.fall])}
            />
          )}
          <h3>Repeatable circuits</h3>
          {vs.some((v) => v.circuits.length) ? (
            <Table
              head={["Week", "Moves per round", "Session effort"]}
              rows={vs.filter((v) => v.circuits.length).map((v) => [v.week, v.circuits.join(" · "), v.rpe])}
            />
          ) : (
            <p className="muted">Record Thursday’s rounds to compare endurance.</p>
          )}
        </section>
      )}
      {view === "Strength" && (
        <section className="card padded stack">
          <h2>Strength log</h2>
          <p className="muted">
            Compare reps at the same load and similar reps in reserve (RIR). Log work sets after climbing to
            start a comparison.
          </p>
          {lifts.length > 0 && (
            <>
              <div className="actions">
                <select
                  className="control"
                  aria-label="Exercise"
                  value={exercise}
                  onChange={(e) => {
                    chooseLift(e.target.value);
                    setEquipment("");
                  }}
                >
                  {lifts.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
                <select
                  className="control"
                  value={equipment}
                  aria-label="Load or setup"
                  onChange={(e) => setEquipment(e.target.value)}
                >
                  <option value="">All setups</option>
                  {loads.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </div>
              <Table
                head={["Date", "Set", "Load / setup", "Reps", "RIR"]}
                rows={work
                  .filter((s) => !equipment || equipment === (s.load || "Unspecified"))
                  .map((s) => [s.date, s.index, s.load || "—", s.reps, s.rir])}
              />
            </>
          )}
        </section>
      )}
      {view === "Recovery" && (
        <section className="card padded stack">
          <h2>Recovery log</h2>
          <p className="muted">
            Review symptoms and morning check-ins alongside workload. Add missing check-ins in History.
          </p>
          {vs
            .slice()
            .reverse()
            .map((v) => (
              <button
                className="logrow"
                key={v.id}
                onClick={() => open(block.slots.find((s) => s.id === v.id)!)}
              >
                <strong>
                  {dateLabel(v.date, true)} · RPE {v.rpe} · {hardTries(v)} hard tries
                </strong>
                <span>During · {v.symptom || "—"}</span>
                <span>Next morning · {v.morning || "Pending"}</span>
              </button>
            ))}
        </section>
      )}
      <button className="btn" onClick={exportData}>
        <Download />
        Export and backup options
      </button>
    </div>
  );
}

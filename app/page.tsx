"use client";

import { useState, useEffect, useRef, type ReactNode } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Cloud,
  CloudOff,
  Download,
  Footprints,
  Gauge,
  History as HistoryIcon,
  House,
  Info,
  MountainSnow,
  Pause,
  PencilLine,
  Play,
  RotateCcw,
  Route,
  Settings2,
  Smartphone,
  Sun,
  Target,
  TrendingUp,
  X,
  Zap,
} from "lucide-react";
import { useJournal } from "../lib/journal";
import { useOffline } from "../lib/useOffline";
import { hardTries, type Block, type Data, type Slot, type Visit } from "../lib/model";
import {
  dateLabel,
  localDay,
  newVisit,
  nextSlot,
  patchSlot,
  prescription,
  repeatWeek,
  startBlock,
  visits,
} from "../lib/schedule";
import Session from "../components/Session";
import Transfer from "../components/Transfer";
import Account from "../components/Account";
import Ridge from "../components/Ridge";
import Conditioning from "../components/Conditioning";
import Progress from "../components/Progress";

const tabs = [
  ["Today", House],
  ["Plan", CalendarDays],
  ["Progress", ChartNoAxesCombined],
  ["History", HistoryIcon],
  ["Settings", Settings2],
] as const;
type Tab = (typeof tabs)[number][0];
type Journal = ReturnType<typeof useJournal>;
type Intent =
  | { type: "start"; id: string; mode: Visit["mode"] }
  | { type: "detail" | "morning"; id: string }
  | { type: "repeat"; week: number };
const pad = (n: number) => String(n).padStart(2, "0");
const today = () =>
  new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
const icons = { Tuesday: MountainSnow, Thursday: Footprints, Saturday: Zap };

function Modal({ children, close }: { children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="modal"
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="stack padded">
        <button aria-label="Close" className="dismiss" onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  );
}

function ScheduleRow({ block: b, slot: s, open }: { block: Block; slot: Slot; open: () => void }) {
  const p = prescription(b, s),
    Icon = icons[s.day],
    v = s.visit;
  const stat =
    v?.status === "complete"
      ? "Completed"
      : v?.status === "draft"
        ? "In progress"
        : v?.status === "skipped"
          ? "Skipped"
          : nextSlot(b)?.id === s.id
            ? "Up next"
            : null;
  return (
    <button className="dayrow" onClick={open}>
      <span className={"tile " + s.day}>
        <Icon size={21} />
      </span>
      <span className="daytext">
        <strong>{p.title}</strong>
        <span>
          {v && v.status !== "skipped"
            ? dateLabel(v.date, true)
            : s.scheduled
              ? dateLabel(s.scheduled, true)
              : s.day}{" "}
          · {v?.minutes ? v.minutes + " min" : p.minutes}
        </span>
      </span>
      {stat && <span className={"tag " + (v?.status || "ready")}>{stat}</span>}
      <ChevronRight size={17} />
    </button>
  );
}

function Start({ start, hasStart }: { start: (date: string) => void; hasStart: boolean }) {
  const [date, setDate] = useState(localDay()),
    [ready, setReady] = useState(false);
  return (
    <>
      <span className="eyebrow">Training block</span>
      <h2 id="modal-title">{hasStart ? "Resume your plan" : "Start your plan"}</h2>
      <p className="muted">
        Begin after clearance for climbing and possible landings, with pain-free daily movement. Follow any
        limits on leg work. Leave heel hooks out until separately cleared.
      </p>
      {!hasStart && (
        <label className="field">
          First session date
          <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <small>
            Tuesday, Thursday and Saturday are the default routine. Your dates follow the same spacing from
            this start.
          </small>
        </label>
      )}
      <label className="confirm">
        <input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} />
        I’m ready and cleared to start.
      </label>
      <button className="btn primary" disabled={!ready || !date} onClick={() => start(date)}>
        {hasStart ? "Resume plan" : "Confirm start"}
        <ArrowRight />
      </button>
    </>
  );
}
function Morning({ visit: v, save }: { visit: Visit; save: (answer: string) => void }) {
  const [value, set] = useState(v.morning);
  return (
    <>
      <span className="eyebrow">
        Week {v.week} · {dateLabel(v.date, true)}
      </span>
      <h2 id="modal-title">How did you feel the next morning?</h2>
      <div className="actions">
        {["Fresh", "Sore", "Stiff", "Pain"].map((x) => (
          <button key={x} className={"btn " + (value === x ? "primary" : "")} onClick={() => set(x)}>
            {x}
          </button>
        ))}
      </div>
      <label className="field">
        Recovery notes
        <textarea
          value={value}
          placeholder="How did your fingers and legs feel?"
          maxLength={5000}
          rows={3}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button disabled={!value.trim()} className="btn primary" onClick={() => save(value.trim())}>
        Save check-in
      </button>
    </>
  );
}
export default function Page() {
  const journal = useJournal();
  const offline = useOffline();
  if (!journal.data)
    return (
      <main className="loading">
        <MountainSnow size={42} />
        <p>{journal.error || "Opening your training log…"}</p>
        {journal.error && (
          <button className="btn" onClick={() => location.reload()}>
            Reload
          </button>
        )}
      </main>
    );
  return (
    <Dashboard
      key={journal.scope + ":" + journal.data.activeId}
      data={journal.data}
      journal={journal}
      offline={offline}
    />
  );
}

function Dashboard({ data, journal, offline }: { data: Data; journal: Journal; offline: boolean }) {
  const block = data.blocks.find((b) => b.id === data.activeId)!;
  const completed = visits(block),
    upcoming = nextSlot(block);
  const current = upcoming?.week ?? block.plan.weeks.length;
  const [tab, setTab] = useState<Tab>("Today");
  const [active, setActive] = useState("");
  const [intent, modal] = useState<Intent | null>(null);
  const [planWeek, choose] = useState(current);
  const [notice, notify] = useState("");
  const [online, setOnline] = useState(true);
  const [stamp, setStamp] = useState(localDay);
  useEffect(() => {
    function update() {
      setOnline(navigator.onLine);
      setStamp(localDay());
    }
    update();
    const t = setInterval(update, 60000);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => notify(""), 3600);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  const slot = block.slots.find((s) => s.id === active);
  const selected = block.slots.find((s) => intent && "id" in intent && intent.id === s.id);
  const morning = completed.filter((v) => v.date < stamp && !v.morning).at(-1);
  const setBlock = (b: Block) =>
    journal.replace({ ...data, blocks: data.blocks.map((old) => (old.id === b.id ? b : old)) });
  function go(t: Tab) {
    setActive("");
    setTab(t);
    modal(null);
    window.scrollTo(0, 0);
  }
  function show(s: Slot) {
    modal({ type: "detail", id: s.id });
  }
  function begin(s: Slot, mode: Visit["mode"], b = block) {
    if ((b.paused || !b.start) && s.visit?.status !== "complete") {
      modal({ type: "start", id: s.id, mode });
      return;
    }
    const v = s.visit && s.visit.status !== "skipped" ? { ...s.visit, mode } : newVisit(s, mode);
    if (v.status !== "complete") setBlock(patchSlot(b, s.id, { visit: v }));
    setActive(s.id);
    modal(null);
    window.scrollTo(0, 0);
  }
  function activate(date: string) {
    if (intent?.type !== "start") return;
    const b = block.start ? { ...block, paused: false } : startBlock(block, date);
    if (selected) begin(selected, intent.mode, b);
    else setBlock(b);
    modal(null);
  }
  function save(v: Visit) {
    setBlock(patchSlot(block, v.id, { visit: v }));
  }
  const selectedWeek = block.plan.weeks[current - 1];
  const members = block.slots.filter(
    (s) => s.week === current && s.repeat === (upcoming ?? block.slots.at(-1))?.repeat,
  );
  const featured = upcoming ? prescription(block, upcoming) : null;
  const sessionOpen = !!slot?.visit;
  const progress = Math.round((completed.length / block.slots.length) * 100);
  const summaryStatus = online ? journal.status : "Offline";
  const nav = (
    <nav aria-label="Main">
      {tabs.map(([name, Icon]) => (
        <button
          key={name}
          onClick={() => {
            if (name === "Plan") choose(current);
            go(name);
          }}
          aria-current={tab === name ? "page" : undefined}
        >
          <Icon size={18} />
          {name}
        </button>
      ))}
    </nav>
  );
  const header = (
    <header className="topbar">
      <div className="wrap navbar">
        <button
          className="brand"
          onClick={() => {
            if (slot?.visit?.status !== "complete" || window.confirm("Leave without saving your edits?"))
              go("Today");
          }}
          aria-label="Crux home"
        >
          <img alt="" src="/icon.svg" width={40} height={40} />
          CRUX
        </button>
        {!sessionOpen && nav}
        <button
          className="sync"
          disabled={sessionOpen}
          onClick={() => go("Settings")}
          title="Storage settings"
        >
          {!online ? (
            <CloudOff />
          ) : journal.scope === "guest" || summaryStatus.toLowerCase().includes("device") ? (
            <Smartphone />
          ) : (
            <Cloud />
          )}
          {summaryStatus}
        </button>
      </div>
    </header>
  );
  return (
    <>
      {header}
      <main className={"wrap content" + (sessionOpen ? " workout" : "")}>
        {journal.error && (
          <div className="error" role="alert">
            {journal.error}{" "}
            <button className="textlink" onClick={() => go("Settings")}>
              Manage data
            </button>
          </div>
        )}
        {slot?.visit ? (
          <Session
            key={slot.id}
            prescription={prescription(block, slot)}
            visit={slot.visit}
            history={completed.filter((v) => v.id !== slot.id)}
            onChange={save}
            onClose={() => go(tab)}
            onFinish={(v) => {
              save({ ...v, status: "complete", mode: "recap", restUntil: 0 });
              go("Today");
              notify("Session saved. Your progress is up to date.");
            }}
          />
        ) : (
          <>
            <div className="split titlebar">
              <h1>{tab === "Plan" ? "Training plan" : tab === "Settings" ? "Settings & data" : tab}</h1>
              {tab === "Today" ? (
                <span className="date">
                  <CalendarDays />
                  {today()}
                </span>
              ) : (
                <span className="date">{block.plan.title}</span>
              )}
            </div>
            {tab === "Today" && (
              <>
                {morning && (
                  <button className="checkin" onClick={() => modal({ type: "morning", id: morning.id })}>
                    <Sun />{" "}
                    <span>
                      Morning check-in <small>After {dateLabel(morning.date, true)}</small>
                    </span>
                    <ChevronRight />
                  </button>
                )}
                <section className="hero">
                  <Ridge />
                  {upcoming && featured ? (
                    <div className="hero-inner">
                      <div className="eyebrow">
                        <span className="dot" />
                        {upcoming.visit ? "In progress" : "Up next"} <span className="divider" />{" "}
                        {upcoming.visit
                          ? dateLabel(upcoming.visit.date, true)
                          : upcoming.scheduled
                            ? dateLabel(upcoming.scheduled, true)
                            : upcoming.day}
                      </div>
                      <h2>{featured.title}</h2>
                      <p>{featured.subtitle}</p>
                      <div className="facts">
                        <span>
                          <Clock3 />
                          {featured.minutes}
                        </span>
                        <span>
                          <Gauge />
                          Effort {featured.effort}/10
                        </span>
                        <span>
                          <Route />
                          {featured.steps.length} steps
                        </span>
                      </div>
                      <div className="actions">
                        <button
                          className="btn primary"
                          onClick={() => begin(upcoming, upcoming.visit?.mode || "guided")}
                        >
                          <Play fill="currentColor" />
                          {upcoming.visit ? "Resume session" : "Start session"}
                        </button>
                        <button className="btn" onClick={() => begin(upcoming, "recap")}>
                          <PencilLine />
                          Log results
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="hero-inner">
                      <span className="eyebrow">Block complete</span>
                      <h2>Time to review</h2>
                      <p>
                        {completed.length} sessions logged. Review your progress and prepare your next block.
                      </p>
                      <div className="actions">
                        <button className="btn primary" onClick={() => go("Settings")}>
                          <Download />
                          Export for coaching
                        </button>
                      </div>
                    </div>
                  )}
                </section>
                <div className="columns">
                  <section className="card calendar">
                    <div className="split">
                      <h2>{upcoming ? "This week" : "Last week"}</h2>
                      <button
                        className="textlink"
                        onClick={() => {
                          choose(current);
                          go("Plan");
                        }}
                      >
                        View plan <ArrowRight />
                      </button>
                    </div>
                    {members.map((s) => (
                      <ScheduleRow key={s.id} block={block} slot={s} open={() => show(s)} />
                    ))}
                  </section>
                  <section className="card padded overview">
                    <div className="split">
                      <h2>Block progress</h2>
                      <button className="iconbtn" aria-label="Open progress" onClick={() => go("Progress")}>
                        <TrendingUp />
                      </button>
                    </div>
                    <div className="overview-main">
                      <div
                        className="ring"
                        style={{ background: "conic-gradient(var(--accent) " + progress + "%, #353d38 0)" }}
                      >
                        <strong>{progress}%</strong>
                      </div>
                      <div>
                        <span className="eyebrow">
                          Week {pad(current)} / {pad(block.plan.weeks.length)}
                        </span>
                        <h3>{selectedWeek.phase}</h3>
                        <p className="muted">
                          {completed.length} of {block.slots.length} sessions
                        </p>
                      </div>
                    </div>
                    <div className="focus">
                      <Target />
                      <div>
                        <strong>Weekly focus</strong>
                        <p>{selectedWeek.focus}</p>
                      </div>
                    </div>
                  </section>
                </div>
                {block.paused && (
                  <div className="inline-note">
                    <Info />{" "}
                    {block.start
                      ? "Plan paused. Resume when ready."
                      : "Plan paused until you choose a start date and confirm readiness."}
                  </div>
                )}
              </>
            )}
            {tab === "Plan" && (
              <section className="stack">
                <div className="card padded stack">
                  <div className="split">
                    <div>
                      <span className="eyebrow">
                        {block.start ? (block.paused ? "Paused" : "Active block") : "Ready to preview"}
                      </span>
                      <h2>{block.plan.title}</h2>
                    </div>
                    {block.paused ? (
                      <button
                        className="btn"
                        onClick={() => modal({ type: "start", id: "", mode: "guided" })}
                      >
                        <Play />
                        {block.start ? "Resume plan" : "Set start date"}
                      </button>
                    ) : (
                      <button className="btn" onClick={() => setBlock({ ...block, paused: true })}>
                        <Pause />
                        Pause plan
                      </button>
                    )}
                  </div>
                  <div className="weeks">
                    {block.plan.weeks.map((w) => (
                      <button
                        key={w.number}
                        onClick={() => choose(w.number)}
                        aria-pressed={planWeek === w.number}
                        className={w.light ? "light" : ""}
                      >
                        <small>Wk</small>
                        {pad(w.number)}
                      </button>
                    ))}
                  </div>
                  <div className="legend">
                    <i />
                    Light week <span>·</span> All attempt limits are ceilings.
                  </div>
                </div>
                <div className="card calendar">
                  <div className="split">
                    <h2>
                      Week {planWeek} · {block.plan.weeks[planWeek - 1].phase}
                    </h2>
                    {block.start && (
                      <button className="textlink" onClick={() => modal({ type: "repeat", week: planWeek })}>
                        <RotateCcw /> Repeat week
                      </button>
                    )}
                  </div>
                  <p className="muted">{block.plan.weeks[planWeek - 1].focus}</p>
                  {block.slots
                    .filter((s) => s.week === planWeek)
                    .map((s) => (
                      <div key={s.id}>
                        {s.repeat > 0 && s.day === block.plan.weeks[s.week - 1].sessions[0].day && (
                          <div className="eyebrow">Repeat {s.repeat}</div>
                        )}
                        <ScheduleRow block={block} slot={s} open={() => show(s)} />
                      </div>
                    ))}
                </div>
                <Conditioning block={block} week={planWeek} save={setBlock} />
                <details className="card padded">
                  <summary>Rest days and training adjustments</summary>
                  <p className="muted">
                    Keep rest days between sessions. Optional Sunday conditioning can start at 15–20 minutes
                    at conversational pace once cleared. Skip it if recovery suffers. If two warm-ups feel
                    unusually hard, reduce climbing volume by half for 5–7 days, skip hard attempts and keep
                    lifts light. Stop painful activities and get recurring symptoms assessed.
                  </p>
                </details>
              </section>
            )}
            {tab === "Progress" && <Progress block={block} open={show} exportData={() => go("Settings")} />}
            {tab === "History" && (
              <History
                block={block}
                show={show}
                check={(id) => modal({ type: "morning", id })}
                go={() => go("Today")}
              />
            )}
            {tab === "Settings" && (
              <div className="stack settings">
                <div className="card padded stack">
                  <label className="field">
                    Active training block
                    <select
                      value={block.id}
                      onChange={(e) => journal.replace({ ...data, activeId: e.target.value })}
                    >
                      {data.blocks.map((b, i) => (
                        <option key={b.id} value={b.id}>
                          {i + 1} · {b.plan.title}
                          {b.start ? " · " + b.start : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="muted">
                    {offline
                      ? "Offline access ready on this browser."
                      : "Open the production app online once to prepare offline access."}{" "}
                    Training dates use local time. Save a weekly backup before changing device or clearing
                    site data.
                  </div>
                </div>
                <Account journal={journal} />
                <Transfer data={data} onReplace={journal.replace} />
              </div>
            )}
          </>
        )}
      </main>
      {intent && (
        <Modal close={() => modal(null)}>
          {intent.type === "start" && <Start start={activate} hasStart={!!block.start} />}
          {intent.type === "repeat" && (
            <>
              <h2 id="modal-title">Repeat week {intent.week}?</h2>
              <p className="muted">
                Add another set of visits and move later unstarted visits back seven days. Completed results
                stay unchanged.
              </p>
              <button
                className="btn primary"
                onClick={() => {
                  setBlock(repeatWeek(block, intent.week));
                  modal(null);
                }}
              >
                Add repeat
              </button>
            </>
          )}
          {intent.type === "morning" && selected?.visit && (
            <Morning
              visit={selected.visit}
              save={(answer) => {
                save({ ...selected.visit!, morning: answer });
                modal(null);
                notify("Recovery check-in saved.");
              }}
            />
          )}
          {intent.type === "detail" && selected && (
            <SessionInfo
              b={block}
              s={selected}
              begin={(mode) => begin(selected, mode)}
              update={(patch) => setBlock(patchSlot(block, selected.id, patch))}
              close={() => modal(null)}
            />
          )}
        </Modal>
      )}
      {notice && (
        <div role="status" className="toast">
          <Check />
          {notice}
        </div>
      )}
    </>
  );
}

function SessionInfo({
  b,
  s,
  begin,
  update,
  close,
}: {
  b: Block;
  s: Slot;
  begin: (m: Visit["mode"]) => void;
  update: (p: Partial<Slot>) => void;
  close: () => void;
}) {
  const p = prescription(b, s),
    v = s.visit;
  return (
    <>
      <div className="eyebrow">
        Week {s.week} · {s.day}
      </div>
      <h2 id="modal-title">{p.title}</h2>
      <p className="muted">
        {p.minutes} · Effort {p.effort}/10 · {p.cap} hard tries max
      </p>
      {v?.status === "complete" ? (
        <>
          <div className="callout">
            <strong>
              {dateLabel(v.date, true)} · {v.minutes} min · RPE {v.rpe}
            </strong>
            <p>
              {hardTries(v)} hard tries · {v.attempts.length} attempts logged
            </p>
            {v.notes && <p>{v.notes}</p>}
            <p>Symptoms · {v.symptom || "—"}</p>
            <p>Next morning · {v.morning || "Pending"}</p>
          </div>
          <button className="btn primary" onClick={() => begin("recap")}>
            View results & edit
          </button>
        </>
      ) : (
        <>
          <div className="actions">
            <button className="btn primary" onClick={() => begin("guided")}>
              <Play />
              {v?.status === "draft" ? "Resume" : "Start session"}
            </button>
            <button className="btn" onClick={() => begin("recap")}>
              <PencilLine />
              Log results
            </button>
          </div>
          {b.start && !v && (
            <div className="actions">
              <label className="field">
                Scheduled date
                <input
                  type="date"
                  value={s.scheduled || ""}
                  onChange={(e) => update({ scheduled: e.target.value || null })}
                />
              </label>
              <button
                className="btn"
                onClick={() => {
                  update({ visit: { ...newVisit(s, "recap"), status: "skipped" } });
                  close();
                }}
              >
                Skip session
              </button>
            </div>
          )}
          {v?.status === "skipped" && (
            <button className="textlink" onClick={() => update({ visit: null })}>
              Undo skip
            </button>
          )}
        </>
      )}
      {v?.status === "draft" && (
        <button
          className="textlink"
          onClick={() => {
            if (
              window.confirm(
                "Discard this draft and all entries in it? The planned session will stay on your schedule.",
              )
            ) {
              update({ visit: null });
              close();
            }
          }}
        >
          Discard draft
        </button>
      )}
      <div>
        {p.steps.map((step, i) => (
          <details key={i} className="step-detail">
            <summary>
              <span>{pad(i + 1)}</span> {step.title}
              <ChevronDown />
            </summary>
            <p>{step.detail}</p>
            <small>
              {step.duration} {step.rest > 0 ? " · Rest " + step.rest + "s" : ""}
            </small>
            {step.kind === "strength" &&
              p.lifts.map((l) => (
                <p key={l.name}>
                  <strong>
                    {l.name} · {l.sets} × {l.reps}
                  </strong>
                  <br />
                  {l.note}
                </p>
              ))}
          </details>
        ))}
      </div>
    </>
  );
}

function History({
  block,
  show,
  check,
  go,
}: {
  block: Block;
  show: (s: Slot) => void;
  check: (id: string) => void;
  go: () => void;
}) {
  const [q, set] = useState("");
  const all = block.slots
    .filter((s) => s.visit)
    .sort((a, b) => b.visit!.date.localeCompare(a.visit!.date) || b.visit!.startedAt - a.visit!.startedAt);
  if (!all.length)
    return (
      <section className="card padded empty">
        <HistoryIcon />
        <h2>Your journal is ready</h2>
        <p className="muted">Find past sessions, drafts and morning check-ins here.</p>
        <button className="btn primary" onClick={go}>
          Go to Today
        </button>
      </section>
    );
  const items = all.filter((s) =>
    [
      s.day,
      s.visit?.status,
      prescription(block, s).title,
      s.visit?.notes,
      ...s.visit!.attempts.flatMap((a) => [a.name, a.grade, a.angle]),
      ...s.visit!.sets.map((a) => a.exercise),
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <section className="stack">
      <input
        className="search"
        type="search"
        aria-label="Search history"
        placeholder="Find a problem, exercise or session…"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      {!items.length && <p className="muted">No matching sessions.</p>}
      {items.map((s) => (
        <div className="card padded" key={s.id}>
          <div className="split">
            <div className="eyebrow">
              Week {s.week} · {dateLabel(s.visit!.date, true)}
            </div>
            <span className="tag">{s.visit!.status}</span>
          </div>
          <ScheduleRow slot={s} block={block} open={() => show(s)} />
          {s.visit!.status === "complete" && (
            <div className="split muted">
              <span>
                Effort {s.visit!.rpe}/10 · {hardTries(s.visit!)} hard tries
              </span>
              <button className="textlink" onClick={() => check(s.id)}>
                <Sun />
                {s.visit!.morning ? "Edit morning check-in" : "Morning check-in"}
              </button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

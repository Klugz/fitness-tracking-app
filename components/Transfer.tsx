"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import { Download, FileJson, Upload } from "lucide-react";
import type { Data, Plan } from "../lib/model";
import { maxSyncBytes } from "../lib/cloud-protocol";
import { localDay } from "../lib/schedule";
import {
  applyImport,
  backup,
  coachingReport,
  csvTables,
  markdownReport,
  previewImport,
  type Preview,
} from "../lib/transfer";
import "./transfer.css";

type Props = { data: Data; onReplace: (data: Data) => void };

function planDetails(plan: Plan) {
  const count = plan.weeks.reduce((n, w) => n + w.sessions.length, 0);
  const n = plan.weeks.length;
  const type = plan.sport === "general" ? "General training" : "Climbing";
  const cadence =
    plan.duration === "open" ? `Open-ended · ${n}-week cycle` : `${n} ${n === 1 ? "week" : "weeks"}`;
  return `${type} · ${cadence} · ${count} ${count === 1 ? "session" : "sessions"}${plan.duration === "open" ? " per cycle" : ""}`;
}

function download(file: string, body: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: type + ";charset=utf-8" }));
  a.download = file;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

function saveJson(file: string, payload: unknown) {
  download(file + ".json", JSON.stringify(payload, null, 2), "application/json");
}

function Coaching({ data, onReplace }: Props) {
  const block = data.blocks.find((b) => b.id === data.activeId)!;
  const [notes, setNotes] = useState(false);
  const [symptoms, setSymptoms] = useState(false);
  const [spreadsheetOpen, setSpreadsheetOpen] = useState(false);
  const report = useMemo(() => coachingReport(block, { notes, symptoms }), [block, notes, symptoms]);
  const { summary, sessions } = report;
  const drafts = sessions.filter((s) => s.visit?.status === "draft").length;
  const missing = sessions.filter((s) => s.visit?.status === "complete" && !s.visit.morning).length;
  const tables = useMemo(
    () => (spreadsheetOpen ? Object.entries(csvTables(report)) : []),
    [spreadsheetOpen, report],
  );
  return (
    <section className="card padded crux-transfer">
      <div>
        <h2>Export for coaching</h2>
        <p className="muted">
          {block.plan.title} · {summary.completed}{" "}
          {report.duration === "fixed" ? "of " + sessions.length + " " : ""}sessions completed
        </p>
      </div>
      {report.duration === "open" && (
        <p className="muted">
          Open-ended · {block.plan.weeks.length}-week cycle · Report through week {summary.weeks.length}
        </p>
      )}
      <p className="muted">
        {report.sport === "general"
          ? `${summary.sets} sets · ${summary.reps} reps`
          : `${summary.attempts} logged attempts`}{" "}
        · {drafts} drafts · {missing} morning check-ins missing
      </p>
      <label className="ct-field">
        {report.duration === "open" ? "Training reflection" : "Block reflection"}
        <textarea
          rows={3}
          maxLength={5000}
          value={block.reflection}
          placeholder="What changed? What would you like to work on next?"
          onChange={(e) => {
            const reflection = e.currentTarget.value;
            onReplace({
              ...data,
              blocks: data.blocks.map((b) => (b.id === block.id ? { ...b, reflection } : b)),
            });
          }}
        />
      </label>
      <div>
        <label className="ct-check">
          <input type="checkbox" checked={notes} onChange={(e) => setNotes(e.target.checked)} />
          Include notes, reflection, {report.sport === "climbing" ? "problem names and " : ""}setup labels
        </label>
        <label className="ct-check">
          <input type="checkbox" checked={symptoms} onChange={(e) => setSymptoms(e.target.checked)} />
          Include symptoms and morning check-ins
        </label>
      </div>
      <p className="muted">
        The JSON includes this device’s copy of the active plan, dates and results. Review custom plan text
        before sharing. Upload the file in your coaching chat when ready.
      </p>
      <div className="ct-actions">
        <button className="btn primary" onClick={() => saveJson("training-report", report)}>
          <FileJson /> Coaching JSON
        </button>
        <button
          className="btn"
          onClick={() => download("performance-summary.md", markdownReport(report), "text/markdown")}
        >
          <Download /> Markdown summary
        </button>
      </div>
      <details onToggle={(e) => setSpreadsheetOpen(e.currentTarget.open)}>
        <summary>Spreadsheet downloads</summary>
        <div className="ct-actions">
          {tables.map(([file, body]) => (
            <button className="btn" key={file} onClick={() => download(file + ".csv", body, "text/csv")}>
              {file}.csv
            </button>
          ))}
        </div>
        {!symptoms && <p className="muted">Select symptoms and morning check-ins to export recovery.csv.</p>}
      </details>
    </section>
  );
}

function ImportFile({ kind, data, onReplace }: Props & { kind: Preview["kind"] }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [replace, setReplace] = useState(false);
  const [reading, setReading] = useState(false);
  const isPlan = kind === "plan";
  const active = data.blocks.find((b) => b.id === data.activeId)!;
  const label = isPlan ? "Import plan" : "Restore backup";
  const candidate = useMemo(() => (preview ? applyImport(data, preview) : null), [preview, data]);
  const large = useMemo(
    () => candidate && new Blob([JSON.stringify(candidate)]).size + 100 > maxSyncBytes,
    [candidate],
  );

  async function read(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = "";
    if (!file) return;
    setError("");
    setReplace(false);
    setPreview(null);
    setReading(true);
    try {
      setPreview(previewImport(await file.text(), kind));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read this file.");
    } finally {
      setReading(false);
    }
  }

  return (
    <section className="card padded crux-transfer">
      <div>
        <h2>{isPlan ? "Next training block" : "Full backup"}</h2>
        <p className="muted">
          {isPlan
            ? "Download the active plan as a JSON template. Import a fixed plan or a repeating cycle. Past results stay in their original block."
            : "Keep this file private. It includes every block, session, note and symptom, regardless of the coaching options above."}
        </p>
      </div>
      <div className="ct-actions">
        {isPlan ? (
          <button className="btn" onClick={() => saveJson("plan-template", active.plan)}>
            <Download /> Plan template
          </button>
        ) : (
          <button className="btn" onClick={() => saveJson("crux-backup-" + localDay(), backup(data))}>
            <Download /> Download backup
          </button>
        )}
        <label className="btn ct-picker">
          <Upload /> {reading ? "Reading…" : label}
          <input
            type="file"
            accept="application/json,.json"
            aria-label={label}
            disabled={reading}
            onChange={read}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {preview && (
        <div className="ct-preview" aria-live="polite">
          <span className="eyebrow">Review before importing</span>
          {preview.kind === "plan" ? (
            <>
              <strong>
                {preview.plan.title} · {preview.plan.version}
              </strong>
              <p>{planDetails(preview.plan)}. This becomes your active block and starts paused.</p>
              {data.blocks.some(
                (b) => b.plan.title === preview.plan.title && b.plan.version === preview.plan.version,
              ) && (
                <p className="muted">
                  This title and version already exist. Continuing creates a separate block.
                </p>
              )}
            </>
          ) : (
            <>
              <strong>
                {preview.data.blocks.length} blocks ·{" "}
                {
                  preview.data.blocks.flatMap((b) => b.slots).filter((s) => s.visit?.status === "complete")
                    .length
                }{" "}
                completed visits
              </strong>
              <p>
                Active plan after restore ·{" "}
                {preview.data.blocks.find((b) => b.id === preview.data.activeId)?.plan.title}
              </p>
              <label className="ct-check">
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                Replace all {data.blocks.length} existing blocks, including any changes that sync to my
                account.
              </label>
            </>
          )}
          {large && (
            <p role="alert">
              This notebook may exceed the 3.5 MB cloud sync limit. You can still keep a local copy. Download
              a full backup before continuing.
            </p>
          )}
          <div className="ct-actions">
            <button className="btn" onClick={() => setPreview(null)}>
              Cancel
            </button>
            <button
              className="btn primary"
              disabled={!isPlan && !replace}
              onClick={() => {
                if (candidate) onReplace(candidate);
                setPreview(null);
              }}
            >
              {isPlan ? "Create block" : "Confirm restore"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default function Transfer(props: Props) {
  return (
    <div key={props.data.activeId} className="crux-transfers">
      <Coaching {...props} />
      <ImportFile kind="plan" {...props} />
      <ImportFile kind="backup" {...props} />
    </div>
  );
}

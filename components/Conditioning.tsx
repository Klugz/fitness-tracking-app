"use client";

import { useState, type FormEvent } from "react";
import { PencilLine, Plus, Trash2 } from "lucide-react";
import type { Block } from "../lib/model";
import { dateLabel, localDay } from "../lib/schedule";

type Props = { block: Block; week: number; save: (b: Block) => void };

export default function Conditioning(props: Props) {
  return <WeekLog key={props.block.id + "/" + props.week} {...props} />;
}

function WeekLog({ block, week, save }: Props) {
  const entries = block.conditioning ?? [];
  const current = entries.filter((entry) => entry.week === week).sort((a, b) => a.date.localeCompare(b.date));
  const [editing, edit] = useState<string | null>(null);
  const [deleting, remove] = useState<string | null>(null);
  const selected = current.find((entry) => entry.id === editing);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const entry = {
      id: selected?.id ?? crypto.randomUUID(),
      week,
      date: String(fields.get("date")),
      kind: String(fields.get("kind")),
      minutes: Number(fields.get("minutes")),
      rpe: Number(fields.get("rpe")),
      notes: String(fields.get("notes")).trim(),
    };
    const conditioning = selected
      ? entries.map((e) => (e.id === selected.id ? entry : e))
      : [...entries, entry];
    save({ ...block, conditioning });
    edit(null);
  }

  return (
    <details className="card padded">
      <summary>
        Optional conditioning · Week {week}
        {current.length > 0 && " · " + current.reduce((n, e) => n + e.minutes, 0) + " min"}
      </summary>
      <div className="stack">
        <p className="muted">
          {block.plan.sport !== "general" &&
            "Once cleared, walk or cycle at conversational pace for 15–20 minutes. Add 5 minutes after a comfortable week, up to 35. "}
          These activities are tracked separately from scheduled sessions.
        </p>
        {current.map((entry) => (
          <div className="split flex-wrap" key={entry.id}>
            <div>
              <strong>
                {entry.kind} · {dateLabel(entry.date, true)}
              </strong>
              <div className="muted">
                {entry.minutes} min · Effort {entry.rpe}/10
              </div>
              {entry.notes && <p>{entry.notes}</p>}
            </div>
            {editing === null &&
              (deleting === entry.id ? (
                <div className="actions">
                  <button className="btn" onClick={() => remove(null)}>
                    Cancel
                  </button>
                  <button
                    className="btn"
                    onClick={() => {
                      save({ ...block, conditioning: entries.filter((e) => e.id !== entry.id) });
                      remove(null);
                    }}
                  >
                    Confirm delete
                  </button>
                </div>
              ) : (
                <div className="actions">
                  <button
                    className="btn"
                    onClick={() => {
                      remove(null);
                      edit(entry.id);
                    }}
                  >
                    <PencilLine />
                    Edit
                  </button>
                  <button className="btn" onClick={() => remove(entry.id)}>
                    <Trash2 />
                    Delete
                  </button>
                </div>
              ))}
          </div>
        ))}
        {editing === null ? (
          <div className="actions">
            <button
              className="btn"
              disabled={block.paused || !block.start}
              onClick={() => {
                remove(null);
                edit("");
              }}
            >
              <Plus /> Log conditioning
            </button>
            {(block.paused || !block.start) && (
              <small className="muted">Start or resume your plan to log conditioning.</small>
            )}
          </div>
        ) : (
          <form className="stack" onSubmit={submit}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="field">
                Activity
                <select name="kind" defaultValue={selected?.kind ?? "Walking"}>
                  {Array.from(new Set(["Walking", "Cycling", "Hiking", "Other", selected?.kind])).map(
                    (kind) => kind && <option key={kind}>{kind}</option>,
                  )}
                </select>
              </label>
              <label className="field">
                Date
                <input
                  name="date"
                  type="date"
                  required
                  max={localDay()}
                  defaultValue={selected?.date ?? localDay()}
                />
              </label>
              <label className="field">
                Minutes
                <input
                  name="minutes"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={1440}
                  defaultValue={selected?.minutes}
                />
              </label>
              <label className="field">
                Effort (1–10)
                <input
                  name="rpe"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={10}
                  defaultValue={selected?.rpe}
                />
              </label>
            </div>
            <label className="field">
              Notes (optional)
              <textarea name="notes" rows={2} maxLength={5000} defaultValue={selected?.notes} />
            </label>
            <div className="actions">
              <button type="submit" className="btn primary">
                Save conditioning
              </button>
              <button type="button" className="btn" onClick={() => edit(null)}>
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </details>
  );
}

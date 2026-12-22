import { useState, type ReactNode } from "react";
import { Check, Dumbbell, ListCollapse, ListPlus, Timer } from "lucide-react";
import type { Prescription, Visit } from "../lib/model";
import styles from "./WorkoutDetails.module.css";

function Rest({ seconds }: { seconds: number }) {
  if (!seconds) return null;
  return (
    <span className={styles.rest}>
      <Timer aria-hidden="true" /> Rest {seconds % 60 === 0 ? seconds / 60 + " min" : seconds + "s"}
    </span>
  );
}

type Props = {
  session: Prescription;
  visit: Visit | null;
  climbing: boolean;
  children?: ReactNode;
};

/** Shared read-only prescription for Today and the expanded Plan row. */
export function WorkoutDetails({ session, visit, climbing, children }: Props) {
  const [compact, setCompact] = useState(false);
  const { steps, lifts, cap, rounds, moves, starts } = session;
  const targets = climbing
    ? [
        cap ? "Up to " + cap + (cap === 1 ? " hard try" : " hard tries") : "No hard attempts",
        rounds > 0 && rounds + (rounds === 1 ? " round" : " rounds") + " × " + moves + " moves",
        starts > 0 && "Up to " + starts + (starts === 1 ? " start" : " starts"),
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const withAside = !!lifts.length || !!children;
  return (
    <div className={withAside ? "columns " + styles.layout : styles.layout}>
      <section className="card padded" aria-label="Session details">
        <div className="split">
          <h2>Session details</h2>
          <button type="button" className="textlink" onClick={() => setCompact(!compact)}>
            {compact ? <ListPlus /> : <ListCollapse />}
            {compact ? "Show cues" : "Hide cues"}
          </button>
        </div>
        {targets && <p className={styles.targets}>{targets}</p>}
        <ol className={styles.steps}>
          {steps.map((step, i) => {
            const done = visit?.completedSteps?.includes(i);
            const current = visit?.status === "draft" && visit.step === i && !done;
            return (
              <li key={i} aria-current={current ? "step" : undefined}>
                <span className={styles.marker}>
                  {done ? <Check aria-label="Completed" /> : String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <div className={styles.line}>
                    <strong>{step.title}</strong>
                    {current && <span className="tag draft">Current step</span>}
                  </div>
                  {(step.duration || step.rest > 0) && (
                    <div className={styles.meta}>
                      {step.duration && <span>{step.duration}</span>}
                      <Rest seconds={step.rest} />
                    </div>
                  )}
                  {!compact && step.detail && <p>{step.detail}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
      {withAside && (
        <div className={"stack " + styles.aside}>
          {lifts.length > 0 && (
            <section className={"card padded " + styles.lifts} aria-label="Strength work">
              <div className="split">
                <h2>Strength work</h2>
                <Dumbbell aria-hidden="true" />
              </div>
              <ul>
                {lifts.map((lift, i) => (
                  <li key={i}>
                    <strong>{lift.name}</strong>
                    <div className={styles.meta}>
                      <span>
                        {lift.sets} × {lift.reps}
                      </span>
                      <Rest seconds={lift.rest} />
                    </div>
                    {!compact && lift.note && <p>{lift.note}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {children}
        </div>
      )}
    </div>
  );
}

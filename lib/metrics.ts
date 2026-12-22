import { hardTries, type Visit, type Block } from "./model";
import { visits, prescription, displayWeeks } from "./schedule";

export function projects(vs: Visit[]) {
  const map = new Map<
    string,
    {
      name: string;
      grade: string;
      angle: string;
      firstWeek: number;
      tries: number;
      sent: boolean;
      sendWeek: number | null;
    }
  >();
  for (const v of vs)
    for (const a of v.attempts) {
      if (!a.problemId || !a.name.trim()) continue;
      const item = map.get(a.problemId) ?? {
        name: a.name,
        grade: a.grade,
        angle: a.angle,
        firstWeek: v.week,
        tries: 0,
        sent: false,
        sendWeek: null,
      };
      if (item.sent) continue;
      item.tries++;
      if (a.outcome === "send") {
        item.sent = true;
        item.sendWeek = v.week;
      }
      map.set(a.problemId, item);
    }
  return Array.from(map.values());
}
export function summarize(block: Block) {
  const vs = visits(block),
    problems = projects(vs);
  const climbing = block.plan.sport !== "general";
  const sixes = problems.filter((p) => p.grade.toUpperCase() === "V6");
  const quick = sixes.filter((p) => p.sent && p.tries <= 5);
  // A repeat in a fixed block shares its week number. Open-ended blocks
  // advance the week even when reusing the same prescription.
  const slotsByWeek = new Map<number, Block["slots"]>();
  for (const slot of block.slots) {
    const week = slotsByWeek.get(slot.week) ?? [];
    week.push(slot);
    slotsByWeek.set(slot.week, week);
  }
  function averageRpe(logs: Visit[]) {
    const rated = logs.flatMap((v) => (v.rpe === null ? [] : [v.rpe]));
    return rated.length ? +(rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(1) : null;
  }
  const weeks = displayWeeks(block).map((w) => {
    const sessions = slotsByWeek.get(w.number) ?? [];
    const logs = sessions.flatMap((s) => (s.visit?.status === "complete" ? [s.visit] : []));
    const scored = logs.filter((v) => v.minutes !== null && v.rpe !== null);
    const loggedReps = logs.flatMap((v) => v.sets.flatMap((s) => (s.reps === null ? [] : [s.reps])));
    let cap = 0;
    let outside = 0;
    if (climbing) {
      for (const s of sessions) {
        const limit = prescription(block, s).cap;
        cap += limit;
        if (limit === 0 && s.visit?.status === "complete") outside += hardTries(s.visit);
      }
    }
    return {
      week: w.number,
      light: w.light,
      completed: logs.length,
      scheduled: sessions.length,
      hard: climbing && logs.length ? logs.reduce((n, v) => n + hardTries(v), 0) : null,
      cap,
      minutes: logs.reduce((n, v) => n + (v.minutes ?? 0), 0),
      rpe: averageRpe(logs),
      load: scored.length ? scored.reduce((n, v) => n + v.minutes! * v.rpe!, 0) : null,
      sets: loggedReps.length,
      reps: loggedReps.reduce((sum, n) => sum + n, 0),
      outside,
    };
  });
  const failures: Record<string, number> = {};
  vs.forEach((v) =>
    v.attempts
      .filter((a) => a.reason && a.outcome !== "send")
      .forEach((a) => {
        const k = a.reason.trim();
        if (k) failures[k] = (Object.hasOwn(failures, k) ? failures[k] : 0) + 1;
      }),
  );
  return {
    weeks,
    problems,
    failures,
    completed: vs.length,
    minutes: weeks.reduce((n, w) => n + w.minutes, 0),
    sets: weeks.reduce((n, w) => n + w.sets, 0),
    reps: weeks.reduce((n, w) => n + w.reps, 0),
    averageRpe: averageRpe(vs),
    attempts: vs.reduce((n, v) => n + v.attempts.length, 0),
    sends: problems.filter((p) => p.sent).length,
    v6: {
      tried: sixes.length,
      quick: quick.length,
      pending: sixes.filter((p) => !p.sent && p.tries < 5).length,
      angles: new Set(quick.map((p) => p.angle).filter(Boolean)).size,
    },
    cohorts: weeks
      .filter((w) => (w.week - 1) % 4 === 0)
      .map((w) => {
        const all = sixes.filter((p) => p.firstWeek >= w.week && p.firstWeek < w.week + 4);
        return {
          period: w.week + "–" + Math.min(w.week + 3, weeks.length),
          tried: all.length,
          quick: all.filter((p) => p.sent && p.tries <= 5).length,
          pending: all.filter((p) => !p.sent && p.tries < 5).length,
        };
      }),
  };
}

import { hardTries, type Visit, type Block } from "./model";
import { visits, prescription } from "./schedule";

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
  const sixes = problems.filter((p) => p.grade.toUpperCase() === "V6");
  const quick = sixes.filter((p) => p.sent && p.tries <= 5);
  const weeks = block.plan.weeks.map((w) => {
    const logs = vs.filter((v) => v.week === w.number);
    const sessions = block.slots.filter((s) => s.week === w.number);
    const rated = logs.filter((v) => v.rpe !== null);
    return {
      week: w.number,
      light: w.light,
      completed: logs.length,
      scheduled: sessions.length,
      hard: logs.length ? logs.reduce((n, v) => n + hardTries(v), 0) : null,
      cap: sessions.reduce((n, s) => n + prescription(block, s).cap, 0),
      minutes: logs.reduce((n, v) => n + (v.minutes ?? 0), 0),
      rpe: rated.length ? +(rated.reduce((n, v) => n + v.rpe!, 0) / rated.length).toFixed(1) : null,
      outside: logs.filter((v) => v.day !== "Tuesday").reduce((n, v) => n + hardTries(v), 0),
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

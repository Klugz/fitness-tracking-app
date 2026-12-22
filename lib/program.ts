import type { Lift, Plan, Prescription, Step, Week } from "./model";

// Expand the seed once. A block stores the complete plan, including these
// week-specific changes, so a future template update cannot rewrite history.
type Dose = {
  cap: number;
  rounds: number;
  moves: number;
  starts: number;
  focus: string;
};

const doses: Dose[] = [
  { cap: 0, rounds: 2, moves: 12, starts: 4, focus: "Reset. Record foot placements and cuts." },
  { cap: 4, rounds: 2, moves: 14, starts: 5, focus: "Load the foot before you reach." },
  { cap: 5, rounds: 3, moves: 12, starts: 6, focus: "Preview a less familiar style." },
  { cap: 0, rounds: 1, moves: 12, starts: 3, focus: "Deload. Review the first three weeks." },
  { cap: 5, rounds: 3, moves: 12, starts: 5, focus: "Link moves on a technical V6." },
  { cap: 6, rounds: 3, moves: 14, starts: 6, focus: "Hold toe pressure through the catch." },
  { cap: 6, rounds: 3, moves: 16, starts: 6, focus: "Switch V6 styles at the same effort." },
  { cap: 0, rounds: 1, moves: 14, starts: 3, focus: "Deload. Compare videos and symptoms." },
  { cap: 5, rounds: 3, moves: 12, starts: 5, focus: "Try a fresh V6 with a full preview." },
  { cap: 6, rounds: 3, moves: 14, starts: 5, focus: "Use a second style or a V7 section." },
  { cap: 5, rounds: 2, moves: 12, starts: 4, focus: "Return to a project. Link the crux." },
  { cap: 4, rounds: 1, moves: 12, starts: 3, focus: "Taper. Try a V6 and repeat your tests." },
];

function warmup(): Step[] {
  return [
    {
      kind: "warmup", title: "Get moving", duration: "5 min", rest: 0,
      detail: "Walk for 2 minutes. Add arm circles, wrist movements and 6 incline push-ups. Do 5 supported squats only if cleared. Stay pain-free and leave heel hooks out until separately cleared.",
    },
    {
      kind: "warmup", title: "Build gradually", duration: "10–13 min", rest: 60,
      detail: "Climb 4–6 easy problems on big holds. Start around V0 and approach V3 only if smooth. Rest 45–90 seconds between climbs. Finish with two easy versions of today’s moves.",
    },
    {
      kind: "warmup", title: "Check readiness", duration: "3–4 min", rest: 180,
      detail: "Try a familiar climb and rest. If it feels 2 points harder than usual or feet keep slipping, skip hard work, board and lifts. Stay for 20–30 minutes of easy technique only if movement improves. Stop any painful activity.",
    },
  ];
}

const lateralRaise: Lift = {
  name: "Dumbbell lateral raise", sets: 2, reps: "12–20", rest: 75,
  note: "Raise without swinging or shrugging. Pause briefly and lower under control. Rest 60–90 seconds.",
};

const lifts: Record<"A" | "B", (Lift & { optional?: boolean })[]> = {
  A: [
    { name: "Ring dip", sets: 3, reps: "4–7", rest: 150, note: "Use foot assistance if cleared, or flat dumbbell presses for 6–10 reps. Rest 2–3 minutes." },
    { name: "Split squat", sets: 2, reps: "6–10 / leg", rest: 120, note: "Only if cleared for leg loading. Use support and keep both feet on the floor. Add dumbbells when steady." },
    lateralRaise,
    { name: "Kneeling ring rollout", sets: 2, reps: "6–10", rest: 90, note: "Stop before the back arches. Shorten the reach or use a dead bug." },
    { name: "Standing calf raise", sets: 2, reps: "10–15", rest: 60, note: "Only if cleared. Use support and pause at the top." },
  ],
  B: [
    { name: "Flat dumbbell press", sets: 3, reps: "6–10", rest: 150, note: "Control the depth. Ring push-ups for 8–12 reps are an alternative. Rest 2–3 minutes." },
    { name: "Low step-up", sets: 2, reps: "8–10 / leg", rest: 120, note: "Only if cleared for leg loading. Use a stable step. A light single-leg Romanian deadlift is an alternative once cleared to hinge." },
    { name: "Seated dumbbell press", sets: 2, reps: "6–10", rest: 120, note: "Keep the ribs down and use a backrest." },
    lateralRaise,
    { name: "Reverse crunch", sets: 2, reps: "8–15", rest: 75, note: "Curl the pelvis toward the ribs without swinging. Rest 60–90 seconds." },
    { name: "Optional hammer curl", sets: 2, reps: "8–12", rest: 90, optional: true, note: "Skip if the fingers or elbows feel tired." },
  ],
};

function strength(day: "A" | "B", light: boolean): { step: Step; lifts: Lift[] } {
  const dose = light
    ? "One set per lift. Leave 3–4 reps in reserve and skip optional work."
    : "Leave 2–3 reps in reserve. After reaching the top of the rep range for every set twice, take the smallest load increase.";
  return {
    step: {
      kind: "strength", title: `Strength ${day}`, rest: 300,
      duration: light ? "15–20 min" : day === "A" ? "25–35 min" : "30–40 min",
      detail: `Rest 5 minutes. Rehearse the first press and any cleared leg lift with 1–2 easy sets. ${dose} Stop if pain appears.`,
    },
    lifts: lifts[day]
      .filter((lift) => !light || !lift.optional)
      .map(({ name, sets, reps, rest, note }) => ({ name, sets: light ? 1 : sets, reps, rest, note })),
  };
}

function projects(number: number, cap: number): Step {
  if (!cap) {
    return {
      kind: "drill", title: "Three easy starts", duration: "6–10 min", rest: 120,
      detail: "Rehearse one short sequence at effort 5–6. Rest 2 minutes between starts. Keep the feet loaded through the catch. No hard attempts today.",
    };
  }
  const aim = number < 5 ? "Choose a technical V5 or V6."
    : number < 9 ? "Link 2–4 moves on a technical V6."
    : number < 12 ? "Try a whole V6. If controlled, replace up to two tries with a V7 section."
    : "Try a V6 and finish fresh.";
  return {
    kind: "project", title: "Project attempts", duration: "20–35 min", rest: 240,
    detail: `${aim} Preview feet, hips and crux for 45–60 seconds. Pick at most two climbs. Count every effort of 8+ including isolated moves. Limit ${cap} tries. Rest 3–5 minutes. Stop after two worsening tries.`,
  };
}

function tuesday(number: number, cap: number, light: boolean, reduced: boolean): Prescription {
  const lift = strength("A", light);
  return {
    day: "Tuesday",
    title: cap ? "Projecting + Strength A" : "Technique + Strength A",
    subtitle: cap ? "Test one change per attempt." : "Load your feet before reaching.",
    minutes: light ? "55–85 min" : "80–115 min",
    effort: cap ? "8–9" : "5–6",
    cap, rounds: 0, moves: 0, starts: 0,
    steps: [
      ...warmup(),
      {
        kind: "drill", title: "Rehearse low on the wall", duration: reduced ? "5–8 min" : "10–15 min", rest: 90,
        detail: `Climb two V2–V4s ${reduced ? "once" : "twice"} each at effort 6 or below. Watch the shoe as you load it. Shift over it, relax one hand slightly and reach. Rest 90 seconds.`,
      },
      projects(number, cap),
      {
        kind: "drill", title: "Review the move", duration: "3–5 min", rest: 0,
        detail: "If filming is allowed, stay outside the landing zone. Check the instant before the slip. Did the foot move, hips swing or fingers open first? Record the best link and one cue. Only lift if fresh.",
      },
      lift.step,
    ],
    lifts: lift.lifts,
  };
}

function thursday(number: number, { rounds, moves }: Dose, reduced: boolean): Prescription {
  const crux = number >= 5 && number <= 7 ? "Add a controlled 3–4 move crux only if you can finish cleanly."
    : number === 9 ? "Make the crux slightly harder only if Week 7 was clean."
    : "Keep the grip relaxed and feet precise.";
  return {
    day: "Thursday", title: "Footwork + Endurance", subtitle: "Trust a smaller foothold.",
    minutes: reduced ? "40–55 min" : "55–75 min",
    effort: number === 1 ? "4–6" : "5–7",
    cap: 0, rounds, moves, starts: 0, lifts: [],
    steps: [
      ...warmup(),
      {
        kind: "benchmark", title: "Foot precision and cuts", duration: "8–10 min", rest: 120,
        detail: "On a low traverse, score 10 placements. Count first contacts that take weight without a slip or adjustment. Rest 2 minutes. On a fixed six-move overhang, count unplanned losses of both feet. If you fall, record the move and leave cuts blank. Reset the baseline when holds change.",
      },
      {
        kind: "drill", title: "Aim at a precise spot", duration: reduced ? "1 climb" : "2 climbs", rest: 75,
        detail: "On easy slab or vertical terrain at effort 4–6, find a coin-sized spot. Watch the toe until it takes weight. Pause 1 second, then look up. Rest 60–90 seconds. Use smaller practice feet only after scoring 8/10 twice in a row.",
      },
      {
        kind: "drill", title: "Load one foot", duration: reduced ? "1–2 per side" : "3 per side", rest: 45,
        detail: "Hold jugs low on the wall. Shift the hips over one shoe. Lighten the other foot for 2 seconds and reverse slowly. Rest 30–60 seconds between sides.",
      },
      {
        kind: "drill", title: "Plan three moves", duration: reduced ? "2 starts" : "4 starts", rest: 90,
        detail: `Try two problems ${reduced ? "once" : "twice"} each. From a low step, hover your hand, touch the target, then catch it. Bring it closer if hesitant. Reach farther only after two calm catches. Rest 90 seconds.`,
      },
      {
        kind: "circuit", title: "Repeatable circuits", duration: reduced ? "1 round" : "8–20 min", rest: 180,
        detail: `Up to ${rounds} × ${moves} hand moves on a low traverse or linked V0–V2s. ${crux} ${rounds > 1 ? "Rest 3 minutes between rounds. " : ""}Stop the round if feet scrape or you lunge. Ease off after a fall or effort above ${number === 1 ? 6 : 7}. Do not restart missed moves.`,
      },
    ],
  };
}

const grips = [
  "On rounded slopers, change the direction of pull.",
  "Use wide, comfortable pinches with the thumb opposing the fingers.",
  "Use positive edges supporting all four fingers.",
];

function saturday(number: number, starts: number, light: boolean, reduced: boolean): Prescription {
  const lift = strength("B", light);
  const cue = number < 5 ? "Push through toes, flag for balance and pause 1 second after the catch."
    : number < 9 ? "Pause on a bent elbow for 1 second. Flag unless cleared and pain-free for a low toe hook."
    : "Preview the feet. On repeats change only foot order or timing.";
  return {
    day: "Saturday", title: "Power + Strength B", subtitle: "Keep tension through the catch.",
    minutes: light ? "55–85 min" : "80–115 min",
    effort: number === 1 ? "5–6" : "6–7",
    cap: 0, rounds: 0, moves: 0, starts,
    steps: [
      ...warmup(),
      {
        kind: "drill", title: "Drive with your legs", duration: reduced ? "4–5 min" : "8–10 min", rest: 40,
        detail: `Low on a vertical wall, do ${reduced ? "1 set" : "2 sets"} of 2 ${number === 1 ? "slow" : "quick"} reaches per side. Push with the feet. Catch a nearby jug with the other hand still on. Rest 30–45 seconds per reach${reduced ? "" : " and 2 minutes between sets"}. Stop if speed or accuracy drops.`,
      },
      {
        kind: "sequence", title: "Short sequences", duration: reduced ? "8–12 min" : "15–25 min", rest: 150,
        detail: `Pick 2–3 climbs of 4–6 moves with good holds on a slight overhang or Kilter at 10–20°. ${cue} Limit ${starts} starts including repeats and misses. Rest 2–3 minutes. Move to easier terrain if needed.`,
      },
      {
        kind: "drill", title: "Grip practice", duration: reduced ? "1 traverse" : "2 traverses", rest: 120,
        detail: `Use big feet for 5–8 hand moves at effort 5. ${grips[(number - 1) % grips.length]} ${reduced ? "" : "Rest 2 minutes. "}Avoid forced crimps and tiny edges. Step down before a pump or if a grip hurts.`,
      },
      lift.step,
    ],
    lifts: lift.lifts,
  };
}

function week(dose: Dose, index: number): Week {
  const number = index + 1;
  const reduced = number % 4 === 0;
  const light = number === 1 || reduced;
  const phase = number === 12 ? "Taper" : reduced ? "Deload" : number < 4 ? "Foundation" : number < 8 ? "Development" : "Performance";
  return {
    number, phase, focus: dose.focus, light,
    sessions: [
      tuesday(number, dose.cap, light, reduced),
      thursday(number, dose, reduced),
      saturday(number, dose.starts, light, reduced),
    ],
  };
}

export const program: Plan = {
  title: "Stronger on your feet",
  version: "1.0.0",
  duration: "fixed",
  sport: "climbing",
  weeks: doses.map(week),
};

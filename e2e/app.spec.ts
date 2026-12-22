import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Plan } from "../lib/model";
import type { Report } from "../lib/transfer";

// Each example uses a fresh guest browser. No remote accounts or cloud fixtures.
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function confirmStart(page: Page) {
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Confirm start" });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole("checkbox").check();
  await confirm.click();
  await expect(dialog).toHaveCount(0);
}

async function reloadDraft(page: Page) {
  // Wait for the local transaction so this exercises persistence, not a race.
  await expect(button(page, "On this device")).toBeVisible();
  await page.reload();
  await button(page, "Resume session").click();
}

async function download(page: Page, label: string) {
  const pending = page.waitForEvent("download");
  await button(page, label).click();
  const file = await pending;
  return readFile(await file.path(), "utf8");
}

async function report(page: Page): Promise<Report> {
  await button(page, "Settings").click();
  return JSON.parse(await download(page, "Coaching JSON"));
}

async function quickFinish(page: Page, minutes: number, effort: number) {
  await field(page, "Duration (min)").fill(String(minutes));
  await button(page, "Effort " + effort).click();
  await button(page, "None").click();
  await button(page, "Finish session").click();
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-22T15:00:00Z"));
  await page.goto("/");
  await expect(button(page, "Start session")).toBeVisible();
});

test("a saved draft, explicit zero, morning check-in and edit all belong to one visit", async ({ page }) => {
  await button(page, "Start session").click();
  await confirmStart(page);
  await button(page, "Complete step").click();
  await reloadDraft(page);
  await expect(page.getByRole("heading", { name: "Build gradually" })).toBeVisible();
  await button(page, "Recap").click();
  await button(page, "Finish session").click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("hard attempts");
  await field(page, "Training date").fill("2025-01-07");
  await button(page, "No hard attempts · 0").click();
  await quickFinish(page, 55, 5);
  await expect(page.getByText("1 of 36 sessions", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Morning check-in/ }).click();
  await button(page, "Fresh").click();
  await button(page, "Save check-in").click();
  await button(page, "History").click();
  await page.getByRole("button", { name: /Technique \+ Strength A/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Next morning · Fresh");
  await button(page, "View results & edit").click();
  await field(page, "Duration (min)").fill("63");
  await button(page, "Save changes").click();
  await expect(page.getByText("1 of 36 sessions", { exact: true })).toBeVisible();
  const result = await report(page);
  expect(result.summary.completed).toBe(1);
  expect(result.summary.minutes).toBe(63);
  expect(result.sessions[0].hard).toBe(0);
  expect(result.sessions[1].hard).toBeNull();
  expect(result.sessions[0].visit?.morning).toBe("");
});

test.describe("Phone logging", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("week six project resumes its timer and links a recap try without double counting", async ({
    page,
  }) => {
    await button(page, "Plan").click();
    await page.getByRole("button", { name: /^Wk\s*06$/i }).click();
    await page.getByRole("button", { name: /Projecting \+ Strength A/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Start session" }).click();
    await confirmStart(page);
    await field(page, "Jump to step").selectOption("4");
    await field(page, "Problem name").fill("Purple arete");
    await field(page, "Grade").selectOption("V6");
    await field(page, "Wall angle").selectOption("Vertical");
    await field(page, "Hold type").selectOption("Crimp");
    await button(page, "Fall").click();
    await field(page, "Reason for attempt 1").selectOption("Foot slipped");
    await reloadDraft(page);
    await expect(page.getByRole("timer")).toContainText(/\d+:\d+/);
    await expect(field(page, "Problem name")).toHaveValue("Purple arete");
    await button(page, "Isolated").click();
    await button(page, "Undo last").click();
    await button(page, "Send").click();
    await field(page, "Jump to step").selectOption("6");
    await field(page, "Ring dip set 1 load").fill("BW");
    await field(page, "Ring dip set 1 reps").fill("7");
    await field(page, "Ring dip set 1 RIR").fill("3");
    await button(page, "Review session").click();
    await expect(field(page, "Hard attempts")).toHaveValue("2");
    await field(page, "Hard attempts").fill("3");
    await page.getByText("Problems and attempts · 2", { exact: true }).click();
    await button(page, "Isolated").click();
    await expect(field(page, "Hard attempts")).toHaveValue("3");
    await button(page, "Undo last").click();
    await expect(field(page, "Hard attempts")).toHaveValue("3");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await quickFinish(page, 98, 8);
    const result = await report(page);
    const log = result.sessions.find((s) => s.week === 6 && s.day === "Tuesday")!;
    expect(log).toMatchObject({ hard: 3, cap: 6, visit: { extraHard: 1 } });
    expect(log.visit?.sets).toMatchObject([{ exercise: "Ring dip", reps: 7, rir: 3 }]);
    expect(log.visit?.attempts).toHaveLength(2);
    expect(log.visit?.attempts?.[0].problemId).toBe(log.visit?.attempts?.[1].problemId);
    expect(result.summary.v6).toMatchObject({ tried: 1, quick: 1, angles: 1 });
    expect(JSON.stringify(result)).not.toContain("Purple arete");
  });

  test("a Thursday fall clears cuts while partial rounds keep their actual move count", async ({ page }) => {
    await page.getByRole("button", { name: /Footwork \+ Endurance/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Start session" }).click();
    await confirmStart(page);
    await field(page, "Jump to step").selectOption("3");
    await field(page, "Clean placements").fill("9");
    await field(page, "Unplanned cuts").fill("2");
    await field(page, "Fell during the six moves?").selectOption("5");
    await expect(field(page, "Unplanned cuts")).toHaveValue("");
    await field(page, "Jump to step").selectOption("7");
    await button(page, "Log round").click();
    await button(page, "Decrease Hand moves").click();
    await button(page, "Log round").click();
    await button(page, "Recap").click();
    await button(page, "No hard attempts · 0").click();
    await quickFinish(page, 60, 6);
    const result = await report(page);
    expect(result.sessions[1].visit).toMatchObject({ clean: 9, cuts: null, fall: 5, circuits: [12, 11] });
  });
});

test("plan import preserves history and full restore requires an explicit confirmation", async ({ page }) => {
  await button(page, "Log results").click();
  await confirmStart(page);
  await button(page, "No hard attempts · 0").click();
  await field(page, "Notes and cue for next time").fill("Unique private cue");
  await quickFinish(page, 60, 5);
  const result = await report(page);
  expect(JSON.stringify(result)).not.toContain("Unique private cue");
  const backup = await download(page, "Download backup");
  expect(backup).toContain("Unique private cue");
  const plan: Plan = JSON.parse(await download(page, "Plan template"));
  plan.title = "Second training block";
  await field(page, "Import plan").setInputFiles({
    name: "plan.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(plan)),
  });
  await button(page, "Create block").click();
  await expect(page.getByText("0 of 36 sessions", { exact: true })).toBeVisible();
  await button(page, "Settings").click();
  await expect(page.getByLabel(/Active training block/).locator("option")).toHaveCount(2);
  await field(page, "Restore backup").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(backup),
  });
  await expect(button(page, "Confirm restore")).toBeDisabled();
  await page.getByRole("checkbox", { name: /Replace all 2 existing blocks/ }).check();
  await button(page, "Confirm restore").click();
  await expect(page.getByText("1 of 36 sessions", { exact: true })).toBeVisible();
});

test("a saved visit survives offline reload and the API stays private", async ({ page, context }) => {
  await button(page, "Settings").click();
  await expect(page.getByText(/Offline access ready/)).toBeVisible();
  await button(page, "Today").click();
  await button(page, "Log results").click();
  await confirmStart(page);
  await button(page, "No hard attempts · 0").click();
  await quickFinish(page, 60, 5);
  await expect(button(page, "On this device")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("1 of 36 sessions", { exact: true })).toBeVisible();
  await expect(button(page, "Offline")).toBeVisible();
  await button(page, "Progress").click();
  await page.getByText("Weekly numbers").click();
  await expect(page.getByRole("cell", { name: "60", exact: true })).toBeVisible();
  expect(
    await page.evaluate(async () => {
      try {
        await fetch("/api/sync");
        return false;
      } catch {
        return true;
      }
    }),
  ).toBe(true);
  await context.setOffline(false);
  await button(page, "Plan").click();
  await button(page, "Repeat week").click();
  await button(page, "Add repeat").click();
  await button(page, "Today").click();
  await expect(page.getByText("1 of 39 sessions", { exact: true })).toBeVisible();
});

test("rescheduling clears Today and optional exercise stays outside the 36 visits", async ({ page }) => {
  await button(page, "Plan").click();
  await button(page, "Set start date").click();
  await page.getByRole("dialog").locator("input[type=date]").fill("2026-12-22");
  await confirmStart(page);
  await page.getByRole("button", { name: /Technique \+ Strength A/ }).click();
  await field(page, "Scheduled date").fill("2026-12-25");
  await button(page, "Close").click();
  await page.getByText(/Optional conditioning · Week 1/).click();
  await button(page, "Log conditioning").click();
  await field(page, "Minutes").fill("15");
  await field(page, "Effort (1–10)").fill("3");
  await button(page, "Save conditioning").click();
  await button(page, "Today").click();
  await expect(page.getByRole("heading", { name: "Rest day" })).toBeVisible();
  await expect(button(page, "Start session")).toHaveCount(0);
  await expect(page.getByText("0 of 36 sessions", { exact: true })).toBeVisible();
  const output = await report(page);
  expect(output.conditioning?.length).toBe(1);
  expect(output.summary.minutes).toBe(0);
});

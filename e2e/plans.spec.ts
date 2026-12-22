import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { Report } from "../lib/transfer";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true });
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true });

async function onDate(page: Page, date: string) {
  await page.clock.setFixedTime(new Date(date + "T15:00:00Z"));
  await page.goto("/");
  await expect(button(page, "On this device")).toBeVisible();
}
async function expectRestDay(page: Page) {
  await expect(heading(page, "Rest day")).toBeVisible();
  await expect(heading(page, "Session details")).toHaveCount(0);
  await expect(button(page, "Start session")).toHaveCount(0);
  await expect(button(page, "Log results")).toHaveCount(0);
  await expect(page.getByText(/Up next|Next session|Week 1 preview|This week|Weekly focus/i)).toHaveCount(0);
  await expect(
    page.getByText(/Technique \+ Strength A|Footwork \+ Endurance|Power \+ Strength B/),
  ).toHaveCount(0);
}
async function confirmGeneral(page: Page) {
  await expect(page.getByRole("dialog").getByRole("checkbox")).toHaveCount(0);
  await button(page, "Confirm start").click();
}
async function save(page: Page) {
  await expect(field(page, "Hard attempts")).toHaveCount(0);
  await field(page, "Duration (min)").fill("43");
  await button(page, "Effort 6").click();
  await button(page, "None").click();
  await button(page, "Finish session").click();
  await expect(heading(page, "Session complete")).toBeVisible();
  await expect(button(page, "On this device")).toBeVisible();
}
test("Monday stays a rest day before and after activation, across a reload, and after missing a Tuesday", async ({
  page,
}) => {
  await onDate(page, "2026-12-21");
  await expectRestDay(page);
  await button(page, "Set start date").click();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await button(page, "Confirm start").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectRestDay(page);
  await expect(page.getByText(/Tue, Dec 22/)).toHaveCount(0);
  await expect(button(page, "On this device")).toBeVisible();
  await page.reload();
  await expectRestDay(page);
  await onDate(page, "2026-12-22");
  await expect(heading(page, "Technique + Strength A")).toBeVisible();
  await expect(heading(page, "Session details")).toBeVisible();
  await expect(page.getByText(/Three easy starts/)).toBeVisible();
  await onDate(page, "2026-12-23");
  await expectRestDay(page);
  await onDate(page, "2026-12-24");
  await expect(heading(page, "Footwork + Endurance")).toBeVisible();
  await expect(heading(page, "Session details")).toBeVisible();
  await expect(page.getByText(/Repeatable circuits/)).toBeVisible();
  await expect(
    page.getByText(/Ring dip|Three easy starts|Technique \+ Strength A|Power \+ Strength B/),
  ).toHaveCount(0);
});

test("an open Monday plan logs guided steps and lifts on mobile, repeats, exports and preserves the old block", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await onDate(page, "2026-12-21");
  await button(page, "Plan").click();
  await button(page, "New plan").click();
  await field(page, "Plan title").fill("Full body strength");
  await button(page, "Open-ended").click();
  await expect(field(page, "Number of weeks")).toHaveCount(0);
  await button(page, "Monday").click();
  await field(page, "Monday session name").fill("Push workout");
  await button(page, "Add step").click();
  await field(page, "Step 1 title").fill("Easy push-ups");
  await field(page, "Step 1 instructions").fill("Warm up with ten reps");
  await button(page, "Add lift").click();
  await field(page, "Lift 1 name").fill("Bench press");
  expect(await page.getByRole("dialog").evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
  await button(page, "Create plan").click();
  await expect(heading(page, "Push workout")).toBeVisible();
  await expect(heading(page, "Session details")).toBeVisible();
  const details = page.getByRole("region", { name: "Session details" });
  await expect(details.getByText("Easy push-ups")).toBeVisible();
  await expect(details.getByText("Warm up with ten reps")).toBeVisible();
  await expect(page.getByRole("region", { name: "Strength work" }).getByText("Bench press")).toBeVisible();
  await expect(page.getByRole("button", { name: /Push workout/ })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button(page, "Start session").click();
  await confirmGeneral(page);
  await expect(heading(page, "Easy push-ups")).toBeVisible();
  await button(page, "Complete step").click();
  await field(page, "Bench press set 1 reps").fill("8");
  await button(page, "Review session").click();
  await save(page);
  await expect(page.getByText("1 of 1 sessions")).toBeVisible();
  await onDate(page, "2026-12-22");
  await expectRestDay(page);
  await expect(page.getByText(/Push workout|Easy push-ups|Bench press/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await onDate(page, "2027-01-11");
  await expect(heading(page, "Push workout")).toBeVisible();
  await expect(page.getByText(/Week 04 · Open-ended/i)).toBeVisible();
  await button(page, "Log results").click();
  await save(page);
  await button(page, "Progress").click();
  await expect(page.getByText(/V6/)).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button(page, "Settings").click();
  const pending = page.waitForEvent("download");
  await button(page, "Coaching JSON").click();
  const json: Report = JSON.parse(await readFile(await (await pending).path(), "utf8"));
  expect(json.summary.completed).toBe(2);
  expect(json.summary.reps).toBe(8);
  expect(json.sessions.filter((s) => s.visit).map((s) => s.week)).toEqual([1, 4]);
  expect(json.plan.weeks).toHaveLength(1);
  expect(json.duration).toBe("open");
  await page.getByLabel(/Active training block/).selectOption({ index: 0 });
  await expect(page.getByText("0 of 36 sessions")).toBeVisible();
  await button(page, "Settings").click();
  await page.getByLabel(/Active training block/).selectOption({ index: 1 });
  await expect(heading(page, "Session complete")).toBeVisible();
});

test("fixed plans respect the selected week count, including a future start and a definite end", async ({
  page,
}) => {
  await onDate(page, "2026-12-21");
  await button(page, "Plan").click();
  await button(page, "New plan").click();
  await field(page, "Plan title").fill("Yoga");
  await field(page, "Number of weeks").fill("2");
  await button(page, "Friday").click();
  await button(page, "Create plan").click();
  await expect(page.getByText("0 of 2 sessions")).toBeVisible();
  await button(page, "Set start date").click();
  await page.getByRole("dialog").locator('input[type="date"]').fill("2026-12-28");
  await confirmGeneral(page);
  await expect(heading(page, "Starts Mon, Dec 28")).toBeVisible();
  await expect(heading(page, "Session details")).toHaveCount(0);
  await expect(page.getByText(/Friday training/)).toHaveCount(0);
  await expect(button(page, "On this device")).toBeVisible();
  await onDate(page, "2027-01-01");
  await expect(heading(page, "Friday training")).toBeVisible();
  await onDate(page, "2027-01-08");
  await expect(heading(page, "Friday training")).toBeVisible();
  await expect(page.getByText(/Week 02 \/ 02/i)).toBeVisible();
  await onDate(page, "2027-01-15");
  await expect(heading(page, "Time to review")).toBeVisible();
  await expect(button(page, "Start session")).toHaveCount(0);
  await expect(heading(page, "Final week")).toHaveCount(0);
  await expect(page.getByText(/Friday training/)).toHaveCount(0);
});

test("the starter plan can be reused as a repeating multiweek cycle", async ({ page }) => {
  await onDate(page, "2026-12-21");
  await button(page, "Plan").click();
  await button(page, "New plan").click();
  await button(page, "Use current plan").click();
  await button(page, "Open-ended").click();
  await button(page, "Create plan").click();
  await expect(heading(page, "Weekly progress")).toBeVisible();
  await button(page, "Set start date").click();
  await page.getByRole("dialog").getByRole("checkbox").check();
  await button(page, "Confirm start").click();
  await expect(button(page, "On this device")).toBeVisible();
  await onDate(page, "2027-03-16");
  await expect(page.getByText(/Week 13 · Open-ended/i)).toBeVisible();
  await expect(heading(page, "Technique + Strength A")).toBeVisible();
  await button(page, "Plan").click();
  await expect(page.getByRole("button", { name: /^Wk\s*13$/i })).toHaveAttribute("aria-pressed", "true");
  await button(page, "← Previous").click();
  await expect(page.getByRole("button", { name: /^Wk\s*12$/i })).toHaveAttribute("aria-pressed", "true");
});

test("an editable two-week cycle keeps week one intact when the copy becomes a rest week", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await onDate(page, "2026-12-21");
  await button(page, "Plan").click();
  await button(page, "New plan").click();
  await field(page, "Plan title").fill("Alternate Mondays");
  await button(page, "Open-ended").click();
  await button(page, "Monday").click();
  await field(page, "Monday session name").fill("Conditioning");
  await button(page, "Duplicate week").click();
  await expect(field(page, "Pattern week")).toHaveValue("2");
  await button(page, "Monday").click();
  expect(await page.getByRole("dialog").evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
  await button(page, "Create plan").click();
  await expect(heading(page, "Conditioning")).toBeVisible();
  await button(page, "Plan").click();
  await button(page, "Set start date").click();
  await confirmGeneral(page);
  await expect(button(page, "On this device")).toBeVisible();
  await onDate(page, "2026-12-28");
  await expectRestDay(page);
  await expect(page.getByText("Rest week", { exact: true })).toBeVisible();
  await expect(page.getByText("Conditioning", { exact: true })).toHaveCount(0);
  await onDate(page, "2027-01-04");
  await expect(heading(page, "Conditioning")).toBeVisible();
  await expect(page.getByText(/Week 03 · Open-ended/i)).toBeVisible();
});

test("Today changes at local midnight even when the tab remains open", async ({ page }) => {
  // UTC is Tuesday throughout. São Paulo changes from Monday to Tuesday.
  await page.clock.install({ time: new Date("2026-12-22T02:59:15Z") });
  await page.goto("/");
  await expectRestDay(page);
  await page.clock.fastForward(65000);
  await expect(heading(page, "Technique + Strength A")).toBeVisible();
  await expect(heading(page, "Session details")).toBeVisible();
  await expect(page.getByText("Tuesday, December 22")).toBeVisible();
});

test("the builder returns to a hidden unfinished week and protects fixed pattern length", async ({
  page,
}) => {
  await onDate(page, "2026-12-21");
  await button(page, "Plan").click();
  await button(page, "New plan").click();
  await field(page, "Plan title").fill("Strength and mobility");
  await button(page, "Sunday").click();
  await button(page, "Duplicate week").click();
  await field(page, "Number of weeks").fill("1");
  await expect(button(page, "Create plan")).toBeDisabled();
  await field(page, "Number of weeks").fill("3");
  await button(page, "Add lift").click();
  await field(page, "Pattern week").selectOption("1");
  await button(page, "Create plan").click();
  await expect(field(page, "Pattern week")).toHaveValue("2");
  await field(page, "Lift 1 name").fill("Dumbbell rows");
  await button(page, "Create plan").click();
  await expect(page.getByText("0 of 3 sessions")).toBeVisible();
});
